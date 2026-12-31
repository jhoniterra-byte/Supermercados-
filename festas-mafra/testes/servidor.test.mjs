import { after, afterEach, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'node-html-parser';
import { ligarArquivo, ligarEmail, ligarSumUp } from './duplos.mjs';
import { lerEmenta, regras } from '../servidor/ementa.mjs';
import { arrumar } from '../servidor/pagamento.mjs';
import { apagar, guardarNova, ler, listar } from '../servidor/arquivo.mjs';
import pagar from '../netlify/functions/pagar.mjs';
import sumup from '../netlify/functions/sumup.mjs';
import encomenda from '../netlify/functions/encomenda.mjs';
import encomendas from '../netlify/functions/encomendas.mjs';

const SITE = 'https://hafesta.example';
const { env } = process;
const DIA = 864e5;
let falsa, correio, arquivo;

before(async () => {
  [falsa, correio, arquivo] = await Promise.all([ligarSumUp(), ligarEmail(), ligarArquivo()]);
});
after(() => { falsa.fechar(); correio.fechar(); arquivo.fechar(); });
beforeEach(() => {
  Object.assign(env, {
    SUMUP_API_URL: falsa.url, SUMUP_API_KEY: 'chave-de-teste', SUMUP_MERCHANT_CODE: 'MTESTE',
    RESEND_API_URL: correio.url, RESEND_API_KEY: 'email-de-teste', EMAIL_ENCOMENDAS: 'loja@example.com', PALAVRA_PASSE: 'coxinha com catupiry',
  });
  falsa.avariada = false;
  falsa.pedidos.length = 0;
  correio.emails.length = 0;
});
afterEach(async () => { for (const e of await listar()) await apagar(e.id); });

const calar = async (fazer) => {
  const antes = console.error;
  const ditos = [];
  console.error = (m) => ditos.push(m);
  try { return [await fazer(), ditos]; } finally { console.error = antes; }
};

const ementa = lerEmenta();
const doGrupo = (grupo) => ementa.produtos.filter((p) => p.grupo === grupo);
const [produto] = doGrupo('salgados');
const [caixa, outraCaixa] = doGrupo('caixas');
const [molho, outroMolho] = doGrupo('molhos');
const [sabor, outroSabor] = ementa.sabores ?? [{}, {}];
const dia = regras.primeiroDia(ementa, Date.now() + 5 * DIA);
// uma caixa só com o primeiro salgado e o primeiro molho
const cheia = (p = caixa, mudar = {}) => ({ tipo: p.id, qtd: 1, salgados: { [sabor.id]: p.salgados }, molhos: { [molho.id]: p.molhos }, ...mudar });
const somar = ({ itens, caixas, bolo, modo }) => {
  const preco = (id) => ementa.produtos.find((p) => p.id === id)?.preco ?? 0;
  const soma = Object.entries(Object(itens)).reduce((s, [id, n]) => s + preco(id) * n, 0) + [caixas].flat().reduce((s, c) => s + preco(c?.tipo) * (c?.qtd ?? 0), 0) + (bolo?.kg ?? 0) * (ementa.bolo?.preco ?? 0);
  return soma + (modo === 'entrega' && soma < ementa.regras.gratis ? ementa.regras.entrega : 0);
};
const pedido = (mudar = {}) => {
  const p = { nome: 'Maria Silva', telefone: '912 345 678', dia, hora: '15:00', modo: 'entrega', localidade: ementa.localidades.at(-1), morada: 'Rua das Flores, 12', notas: 'Sem amendoim', itens: { [produto.id]: 2 }, caixas: [], ...mudar };
  return { total: somar(p), ...p };
};
const enviar = (funcao, caminho, corpo, cabecalhos = {}) => funcao(new Request(SITE + caminho, {
  method: 'POST', headers: { 'content-type': 'application/json', ...cabecalhos }, body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo),
}));
const encomendar = async (mudar) => {
  const r = await enviar(pagar, '/api/pagar', pedido(mudar));
  return { estado: r.status, ...await r.json() };
};
const aviso = (id) => enviar(sumup, `/api/sumup?e=${id}`, { event_type: 'CHECKOUT_STATUS_CHANGED', id: 'qualquer' });
const ver = async (id) => (await encomenda(new Request(`${SITE}/api/encomenda?e=${id}`))).json();
const pagarNaSumUp = async (id) => falsa.pagar((await ler(id)).encomenda.pagamento);

describe('abrir o pagamento', () => {
  test('cobra o preço da página e leva o nome e o telefone', async () => {
    const r = await encomendar();
    assert.equal(r.estado, 200);
    assert.match(r.ir, /^http.*\/pagar\//);
    const { corpo } = falsa.pedidos[0];
    assert.equal(corpo.amount * 100, produto.preco * 2 + ementa.regras.entrega);
    assert.equal(corpo.currency, 'EUR');
    assert.equal(corpo.merchant_code, 'MTESTE');
    assert.match(corpo.description, /^HF-\w{4}: Maria Silva, 912 345 678, para .* às 15h$/);
    assert.equal(corpo.redirect_url, `${SITE}/obrigado.html?e=${r.id}`);
    assert.equal(corpo.return_url, `${SITE}/api/sumup?e=${r.id}`);
    const { encomenda: e } = await ler(r.id);
    assert.equal(e.estado, 'por-pagar');
    assert.equal(e.telefone, '+351912345678');
    assert.equal(e.nome, 'Maria Silva');
    assert.deepEqual(e.linhas, [{ id: produto.id, nome: produto.nome, qtd: produto.lote * 2, total: produto.preco * 2 }]);
  });

  test('recusa o que falta ou está errado, sem falar com a SumUp', async () => {
    const casos = {
      nome: { nome: '  ' }, telefone: { telefone: '12345' }, dia: { dia: '2020-01-01' }, hora: { hora: '03:00' },
      localidade: { localidade: 'Lisboa' }, morada: { morada: '' }, notas: { notas: 'a'.repeat(401) }, minimo: { itens: {} }, itens: { itens: { [produto.id]: 1.5 } },
    };
    for (const [campo, mudar] of Object.entries(casos)) {
      const r = await encomendar(mudar);
      assert.equal(r.estado, 422, campo);
      assert.ok(r.erros[campo], `${campo}: ${JSON.stringify(r.erros)}`);
    }
    for (const itens of [{ [produto.id]: -3 }, { [produto.id]: 1e9 }, { [produto.id]: '2' }, [], 'x', null]) assert.equal((await encomendar({ itens })).estado, 422);
    assert.equal(falsa.pedidos.length, 0);
  });

  test('não cobra um total diferente do que a página mostrou', async () => {
    const r = await encomendar({ total: 100 });
    assert.equal(r.estado, 409);
    assert.equal(r.motivo, 'precos');
    assert.equal(falsa.pedidos.length, 0);
  });

  test('cada caixa segue com os salgados e os molhos que o cliente lá pôs, pelo preço da caixa', async () => {
    const mista = { [outroSabor.id]: caixa.passo, [sabor.id]: caixa.salgados - caixa.passo };
    const r = await encomendar({ itens: {}, caixas: [cheia(caixa, { qtd: 2, salgados: mista }), cheia(caixa), cheia(outraCaixa, { molhos: { [outroMolho.id]: outraCaixa.molhos } })] });
    assert.equal(r.estado, 200);
    const soma = caixa.preco * 3 + outraCaixa.preco;
    assert.equal(Math.round(falsa.pedidos[0].corpo.amount * 100), soma + (soma < ementa.regras.gratis ? ementa.regras.entrega : 0));
    const { encomenda: e } = await ler(r.id);
    assert.deepEqual(e.linhas, [
      { id: caixa.id, nome: caixa.nome, qtd: 2, total: caixa.preco * 2, salgados: [{ nome: sabor.nome, qtd: caixa.salgados - caixa.passo }, { nome: outroSabor.nome, qtd: caixa.passo }], molhos: [{ nome: molho.nome, qtd: caixa.molhos }] },
      { id: caixa.id, nome: caixa.nome, qtd: 1, total: caixa.preco, salgados: [{ nome: sabor.nome, qtd: caixa.salgados }], molhos: [{ nome: molho.nome, qtd: caixa.molhos }] },
      { id: outraCaixa.id, nome: outraCaixa.nome, qtd: 1, total: outraCaixa.preco, salgados: [{ nome: sabor.nome, qtd: outraCaixa.salgados }], molhos: [{ nome: outroMolho.nome, qtd: outraCaixa.molhos }] },
    ]);
  });

  test('os molhos pedidos à parte pagam-se, mesmo com caixas na encomenda', async () => {
    const r = await encomendar({ itens: { [molho.id]: 2 }, caixas: [cheia()] });
    assert.equal(r.estado, 200);
    assert.equal(Math.round(falsa.pedidos[0].corpo.amount * 100), caixa.preco + molho.preco * 2 + ementa.regras.entrega);
  });

  test('recusa caixas que não estão certas, sem falar com a SumUp', async () => {
    const { passo, salgados: n, molhos: m } = caixa;
    const casos = {
      'salgados a menos': [cheia(caixa, { salgados: { [sabor.id]: n - passo } })],
      'salgados a mais': [cheia(caixa, { salgados: { [sabor.id]: n + passo } })],
      'sem salgados': [cheia(caixa, { salgados: {} })],
      'salgado que não existe': [cheia(caixa, { salgados: { inventado: n } })],
      'fora do passo': [cheia(caixa, { salgados: { [sabor.id]: n - 1, [outroSabor.id]: 1 } })],
      'quantidade negativa': [cheia(caixa, { salgados: { [sabor.id]: n + passo, [outroSabor.id]: -passo } })],
      'quantidade em texto': [cheia(caixa, { salgados: { [sabor.id]: String(n) } })],
      'molhos a menos': [cheia(caixa, { molhos: { [molho.id]: m - 1 } })],
      'molhos a mais': [cheia(caixa, { molhos: { [molho.id]: m + 1 } })],
      'molho que não existe': [cheia(caixa, { molhos: { [produto.id]: m } })],
      'caixa que não existe': [cheia(caixa, { tipo: 'inventada' })],
      'produto que não é caixa': [cheia(caixa, { tipo: produto.id })],
      'zero caixas': [cheia(caixa, { qtd: 0 })],
      'meia caixa': [cheia(caixa, { qtd: 1.5 })],
      'caixas demais': [cheia(caixa, { qtd: 1e9 })],
      'uma certa e outra errada': [cheia(), cheia(caixa, { salgados: null })],
      'listas sem fim': Array(41).fill(cheia()),
      'nada dentro': [null],
      'não é uma lista': cheia(),
    };
    for (const [caso, caixas] of Object.entries(casos)) {
      const r = await encomendar({ caixas });
      assert.equal(r.estado, 422, caso);
      assert.ok(r.erros.itens, caso);
    }
    // sem dizer o que leva dentro, uma caixa não se vende
    assert.ok((await encomendar({ itens: { [caixa.id]: 1 } })).erros?.itens);
    assert.equal(falsa.pedidos.length, 0);
  });

  test('uma caixa chega para encomendar, mesmo que custe menos do que o mínimo', async () => {
    const pequena = doGrupo('caixas').reduce((a, b) => (b.preco < a.preco ? b : a));
    assert.ok(pequena.preco < ementa.regras.minimo);
    assert.equal((await encomendar({ itens: {}, caixas: [cheia(pequena)] })).estado, 200);
  });

  test('a maior encomenda que a página deixa fazer cabe no pedido', async () => {
    const [maior] = doGrupo('caixas').sort((a, b) => b.salgados - a.salgados);
    const variada = regras.completar({ tipo: maior.id, qtd: 200 }, ementa);
    const r = await encomendar({ nome: 'ã'.repeat(80), morada: 'é'.repeat(160), notas: 'ç"'.repeat(200), itens: Object.fromEntries(ementa.produtos.filter((p) => p.grupo !== 'caixas').map((p) => [p.id, 200])), caixas: Array(40).fill(variada) });
    assert.equal(r.estado, 200);
  });

  test('o bolo paga-se ao quilo e leva o sabor e o tema', async () => {
    const r = await encomendar({ itens: {}, bolo: { kg: 2.5, sabor: ' Chocolate  com\nbrigadeiro ', tema: 'Futebol, “Parabéns, Inês”' } });
    assert.equal(r.estado, 200);
    assert.equal(Math.round(falsa.pedidos[0].corpo.amount * 100), ementa.bolo.preco * 2.5 + ementa.regras.entrega);
    const { encomenda: e } = await ler(r.id);
    assert.deepEqual(e.linhas, [{ id: 'bolo', nome: 'Bolo de 2,5\u00a0kg', qtd: 1, total: ementa.bolo.preco * 2.5, sabor: 'Chocolate com brigadeiro', tema: 'Futebol, “Parabéns, Inês”' }]);
  });

  test('recusa um bolo sem sabor ou com um peso que não existe, sem falar com a SumUp', async () => {
    const { min, max, passo } = ementa.bolo;
    const bolo = { kg: min, sabor: 'Morango', tema: '' };
    const errados = [{ ...bolo, sabor: '' }, { ...bolo, sabor: '  ' }, { ...bolo, sabor: 'a'.repeat(101) }, { ...bolo, tema: 'a'.repeat(201) },
      ...[0, -1, min - passo, min + passo / 2, max + passo, NaN, null, String(min), [min]].map((kg) => ({ ...bolo, kg })), {}, [], 'bolo', 3, true];
    for (const b of errados) {
      const r = await encomendar({ bolo: b, total: 1 });
      assert.equal(r.estado, 422, JSON.stringify(b));
      assert.ok(r.erros.bolo || r.erros.itens, JSON.stringify(b));
    }
    assert.equal(falsa.pedidos.length, 0);
    for (const nenhum of [null, undefined]) assert.equal((await encomendar({ bolo: nenhum })).estado, 200);
  });

  test('levantar na loja não pede morada nem cobra entrega', async () => {
    const r = await encomendar({ modo: 'levantamento', localidade: '', morada: '' });
    assert.equal(r.estado, 200);
    assert.equal(falsa.pedidos[0].corpo.amount * 100, produto.preco * 2);
  });

  test('sem conta SumUp ou com a SumUp avariada diz que não está disponível e não guarda nada', async () => {
    delete env.SUMUP_API_KEY;
    assert.equal((await encomendar()).estado, 503);
    env.SUMUP_API_KEY = 'chave-de-teste';
    falsa.avariada = true;
    const [r, ditos] = await calar(() => encomendar());
    assert.equal(r.estado, 502);
    assert.deepEqual(Object.keys(r), ['estado', 'motivo']);
    assert.match(ditos[0], /SumUp respondeu 500/);
    assert.equal((await listar()).length, 0);
  });

  test('recusa pedidos que não são JSON', async () => {
    for (const [corpo, tipo] of [['{', 'application/json'], ['null', 'application/json'], ['a=1', 'application/x-www-form-urlencoded'], [`"${'a'.repeat(20_000)}"`, 'application/json']]) {
      assert.equal((await enviar(pagar, '/api/pagar', corpo, { 'content-type': tipo })).status, 400);
    }
  });
});

describe('confirmar o pagamento', () => {
  test('o aviso da SumUp só conta se a SumUp confirmar, e o email segue uma vez', async () => {
    const { id } = await encomendar();
    assert.equal((await aviso(id)).status, 204);
    assert.equal((await ver(id)).paga, false);
    await pagarNaSumUp(id);
    await Promise.all([aviso(id), aviso(id), ver(id)]);
    const v = await ver(id);
    assert.equal(v.paga, true);
    assert.equal(v.telefone, '+351912345678');
    assert.equal(v.recibo, undefined);
    assert.equal(correio.emails.length, 1);
    const [email] = correio.emails;
    assert.deepEqual(email.to, ['loja@example.com']);
    assert.match(email.subject, /^Encomenda paga: Maria Silva, .* às 15h$/);
    for (const parte of ['Maria Silva, 912 345 678', 'Rua das Flores, 12', 'Sem amendoim', `${produto.lote * 2} × ${produto.nome}`, 'TEENSK4W2K']) assert.ok(email.text.includes(parte), parte);
  });

  test('o email diz o que vai dentro de cada caixa', async () => {
    const { id } = await encomendar({ caixas: [cheia(caixa, { salgados: { [sabor.id]: caixa.passo, [outroSabor.id]: caixa.salgados - caixa.passo } })] });
    await pagarNaSumUp(id);
    await aviso(id);
    const { text } = correio.emails[0];
    const minusculas = (nome) => nome[0].toLowerCase() + nome.slice(1);
    assert.ok(text.includes(`1 × ${caixa.nome}\n   ${caixa.passo} ${minusculas(sabor.nome)} e ${caixa.salgados - caixa.passo} ${minusculas(outroSabor.nome)}\n   Molhos: ${caixa.molhos} ${molho.nome}\n`), text);
  });

  test('o email diz o peso, o sabor e o tema do bolo', async () => {
    const { id } = await encomendar({ itens: {}, bolo: { kg: 3, sabor: 'Morango', tema: 'Unicórnio' } });
    await pagarNaSumUp(id);
    await aviso(id);
    assert.match(correio.emails[0].text, /1 × Bolo de 3 kg\n {3}Sabor: Morango\n {3}Tema e pedidos: Unicórnio\n/);
  });

  test('sem aviso, a página de confirmação pergunta à SumUp', async () => {
    const { id } = await encomendar();
    await pagarNaSumUp(id);
    assert.equal((await ver(id)).paga, true);
  });

  test('um pagamento de outro valor não paga a encomenda', async () => {
    const { id } = await encomendar();
    const { pagamento } = (await ler(id)).encomenda;
    falsa.pagar(pagamento).amount = 1;
    const [r] = await calar(() => aviso(id));
    assert.equal(r.status, 502);
    const [v] = await calar(() => ver(id));
    assert.equal(v.paga, false);
  });

  test('se o email falhar, a encomenda fica paga na mesma', async () => {
    env.RESEND_API_URL = 'http://localhost:1';
    const { id } = await encomendar();
    await pagarNaSumUp(id);
    const [r, ditos] = await calar(() => aviso(id));
    assert.equal(r.status, 204);
    assert.equal((await ver(id)).paga, true);
    assert.doesNotMatch(ditos.join(), /Maria|912/);
  });

  test('endereços inventados não dão nada', async () => {
    for (const id of ['', 'x', '../../etc', 'a'.repeat(24)]) {
      assert.equal((await encomenda(new Request(`${SITE}/api/encomenda?e=${encodeURIComponent(id)}`))).status, 404);
      assert.equal((await aviso(encodeURIComponent(id))).status, 404);
    }
  });

  test('voltar atrás e pagar outra vez não deixa dois pagamentos abertos', async () => {
    const a = await encomendar();
    const { pagamento } = (await ler(a.id)).encomenda;
    const b = await encomendar({ anterior: a.id });
    assert.notEqual(a.id, b.id);
    assert.equal(falsa.pagamentos.get(pagamento).status, 'EXPIRED');
    assert.equal(await ler(a.id), null);
  });

  test('se a tentativa anterior afinal foi paga, não cobra segunda vez', async () => {
    const a = await encomendar();
    await pagarNaSumUp(a.id);
    const antes = falsa.pagamentos.size;
    const b = await encomendar({ anterior: a.id });
    assert.equal(b.ir, `${SITE}/obrigado.html?e=${a.id}`);
    assert.equal(falsa.pagamentos.size, antes);
  });
});

describe('dois pagamentos ao mesmo tempo', () => {
  test('se a antiga for paga no instante em que a fechamos, não cobra segunda vez', async () => {
    const a = await encomendar();
    const { pagamento } = (await ler(a.id)).encomenda;
    falsa.aoAnular = () => falsa.pagar(pagamento);
    const antes = falsa.pagamentos.size;
    const [b] = await calar(() => encomendar({ anterior: a.id }));
    delete falsa.aoAnular;
    assert.equal(b.ir, `${SITE}/obrigado.html?e=${a.id}`);
    assert.equal(falsa.pagamentos.size, antes);
    assert.equal((await ler(a.id)).encomenda.estado, 'paga');
  });
});

describe('arrumar', () => {
  test('apanha pagamentos cujo aviso se perdeu', async () => {
    const { id } = await encomendar();
    await pagarNaSumUp(id);
    const pagas = await arrumar(Date.now() + 2 * 60e3);
    assert.deepEqual(pagas.map((e) => e.id), [id]);
    assert.equal(correio.emails.length, 1);
  });

  test('apaga as que ficaram por pagar, mas nunca sem a SumUp responder', async () => {
    const { id } = await encomendar();
    falsa.avariada = true;
    await calar(() => arrumar(Date.now() + 3 * DIA));
    assert.ok(await ler(id));
    falsa.avariada = false;
    await arrumar(Date.now() + DIA);
    assert.ok(await ler(id));
    await arrumar(Date.now() + 3 * DIA);
    assert.equal(await ler(id), null);
  });

  test('apaga os dados 90 dias depois da festa', async () => {
    const { id } = await encomendar();
    await pagarNaSumUp(id);
    await aviso(id);
    await arrumar(Date.parse(dia) + 89 * DIA);
    assert.ok(await ler(id));
    await arrumar(Date.parse(dia) + 91 * DIA);
    assert.equal(await ler(id), null);
  });
});

describe('página das encomendas', () => {
  const pedir = (cookie) => encomendas(new Request(`${SITE}/api/encomendas`, { headers: cookie ? { cookie } : {} }));
  const fazer = (corpo, cookie) => enviar(encomendas, '/api/encomendas', corpo, cookie ? { cookie } : {});
  const entrar = async () => (await fazer({ acao: 'entrar', palavra: 'coxinha com catupiry' })).headers.get('set-cookie').split(';')[0];

  test('só abre com a palavra-passe certa', async () => {
    assert.equal((await pedir()).status, 401);
    for (const palavra of ['', 'errada', null, { a: 1 }, 'coxinha com catupiry ']) assert.equal((await fazer({ acao: 'entrar', palavra })).status, 401);
    const cookie = await entrar();
    assert.equal((await pedir(cookie)).status, 200);
    assert.equal((await pedir(cookie.slice(0, -2) + 'xx')).status, 401);
    const [validade, assinatura] = cookie.split('=')[1].split('.');
    assert.equal((await pedir(`encomendas=${Number(validade) + 1}.${assinatura}`)).status, 401);
    env.PALAVRA_PASSE = 'outra palavra-passe';
    assert.equal((await pedir(cookie)).status, 401);
  });

  test('sem palavra-passe definida, ou curta, não abre a ninguém', async () => {
    const cookie = await entrar();
    for (const p of [undefined, '', '123456789']) {
      if (p === undefined) delete env.PALAVRA_PASSE; else env.PALAVRA_PASSE = p;
      assert.equal((await pedir(cookie)).status, 503);
      assert.equal((await fazer({ acao: 'entrar', palavra: p ?? 'undefined' })).status, 503);
    }
  });

  test('mostra só as pagas e muda-lhes o estado', async () => {
    const cookie = await entrar();
    const { id } = await encomendar();
    await encomendar({ nome: 'Não pagou' });
    await pagarNaSumUp(id);
    await aviso(id);
    const lista = async () => (await (await pedir(cookie)).json()).encomendas;
    assert.deepEqual((await lista()).map((e) => [e.nome, e.telefone, e.estado]), [['Maria Silva', '+351912345678', 'paga']]);
    assert.equal((await fazer({ acao: 'concluir', id })).status, 401);
    assert.equal((await fazer({ acao: 'apagar', id }, cookie)).status, 409);
    assert.equal((await fazer({ acao: 'concluir', id }, cookie)).status, 200);
    assert.equal((await fazer({ acao: 'concluir', id }, cookie)).status, 409);
    assert.equal((await lista())[0].estado, 'concluida');
    assert.equal((await fazer({ acao: 'repor', id }, cookie)).status, 200);
    assert.equal((await fazer({ acao: 'concluir', id }, cookie)).status, 200);
    assert.equal((await fazer({ acao: 'apagar', id }, cookie)).status, 200);
    assert.equal((await lista()).length, 0);
    assert.equal((await fazer({ acao: 'constructor', id: 'a'.repeat(24) }, cookie)).status, 404);
  });
});

describe('regras', () => {
  const agora = Date.parse('2026-12-31T18:10:00Z');
  test('a antecedência conta-se à hora e os dias fechados não entram', () => {
    const e = { ...ementa, regras: { ...ementa.regras, horas: 48, abre: 600, fecha: 1140, dias: [0, 2, 3, 4, 5, 6] } };
    assert.equal(regras.primeiroDia(e, agora), '2027-01-02');
    assert.deepEqual(regras.horasDoDia('2027-01-02', e, agora), ['18:30', '19:00']);
    assert.deepEqual(regras.horasDoDia('2027-01-04', e, agora), []); // segunda-feira
    assert.deepEqual(regras.horasDoDia('2027-02-31', e, agora), []);
  });
  test('telefones', () => {
    for (const t of ['912345678', '+351 912 345 678', '00351912345678', '351 912-345-678']) assert.equal(regras.telefone(t), '+351912345678');
    assert.equal(regras.telefone('+55 (11) 98765-4321'), '+5511987654321');
    for (const t of ['812345678', '91234567', '+351812345678', 'abc', '']) assert.equal(regras.telefone(t), null);
  });
  const pagina = (nome) => readFileSync(new URL(`../site/${nome}.html`, import.meta.url), 'utf8');

  test('as condições de venda têm os contactos, a morada e o NIF da página inicial', () => {
    const { whatsapp, loja } = lerEmenta();
    const inicial = parse(pagina('index'));
    const condicoes = parse(pagina('condicoes'));
    const email = inicial.querySelector('footer a[href^="mailto:"]')?.getAttribute('href') ?? 'sem email';
    const nif = inicial.querySelector('#nif')?.text ?? 'sem NIF';
    for (const ligacao of [whatsapp.replace('https://wa.me/', 'tel:+'), email]) assert.ok(condicoes.querySelector(`a[href="${ligacao}"]`), ligacao);
    for (const escrito of [loja, nif]) assert.ok(condicoes.text.includes(escrito), escrito);
    const [controlo, ...resto] = nif.replace(/\D/g, '').split('').map(Number).reverse(); // o último algarismo confirma os outros
    const sobra = resto.reduce((s, n, i) => s + n * (i + 2), 0) % 11;
    assert.equal(resto.length, 8);
    assert.equal(controlo, sobra < 2 ? 0 : 11 - sobra);
  });

  test('se a página não disser a partir de quanto é grátis, a entrega paga-se sempre', () => {
    const html = pagina('index').replace(/<span data-regra="gratis">.*?<\/span>/g, '');
    const entrega = (h) => { const e = regras.lerPagina(parse(h)); return [regras.contas({ itens: { [produto.id]: 100 }, caixas: [] }, 'entrega', e).entrega, e.regras.entrega]; };
    const [paga, taxa] = entrega(html);
    assert.ok(taxa > 0);
    assert.equal(paga, taxa);
    assert.equal(entrega(html.replace('</body>', '<span data-regra="gratis">40 €</span></body>'))[0], 0);
  });

  test('cada produto de comer está uma vez na lista de alergénios', () => {
    const lista = parse(pagina('index')).querySelectorAll('[data-alergenios]').flatMap((el) => el.getAttribute('data-alergenios').split(' '));
    const comida = [...ementa.produtos.filter((p) => !['caixas', 'bebidas'].includes(p.grupo)), ...ementa.sabores, { id: 'bolo' }].map((p) => p.id);
    assert.deepEqual(lista.sort(), comida.sort());
  });

  test('o site não abre com dados por preencher ou por confirmar', () => {
    const paginas = ['index', 'condicoes', 'obrigado', 'encomendas'].map(pagina);
    const falta = paginas.flatMap((p) => p.match(/por preencher|por confirmar|em preparação/gi) ?? []);
    assert.ok(paginas[0].includes('class="faixa"') || !falta.length, `falta: ${falta.join(', ')}`);
  });

  test('o aviso de site em teste está em todo o lado ou em lado nenhum', () => {
    const ler = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    const avisa = (pagina) => ler(`site/${pagina}.html`).includes('<aside class="faixa" aria-label="Aviso">Site em teste');
    const escondido = /for = "\/\*"[^[]*\[headers\.values\][^[]*X-Robots-Tag = "noindex"/.test(ler('netlify.toml'));
    assert.deepEqual([avisa('obrigado'), avisa('encomendas'), escondido], Array(3).fill(avisa('index')));
  });

  // a Netlify abre as páginas também sem ".html", e cada endereço só tem as regras escritas para ele
  test('as páginas com dados pessoais têm as mesmas regras com e sem .html', () => {
    const blocos = readFileSync(new URL('../netlify.toml', import.meta.url), 'utf8').split('[[headers]]');
    const regrasDe = (caminho) => blocos.find((b) => b.includes(`for = "${caminho}"\n`))?.split('[headers.values]')[1].match(/^ {4}\S.*$/gm).sort();
    for (const pagina of ['/obrigado', '/encomendas']) {
      const completas = regrasDe(`${pagina}.html`);
      assert.ok(['no-store', 'no-referrer', "default-src 'self'", 'noindex'].every((r) => completas.some((linha) => linha.includes(r))));
      assert.deepEqual(regrasDe(pagina), completas);
    }
  });

  // no plano gratuito, a Netlify corre as funções nos Estados Unidos; num plano pago, junta-se `region: 'fra'` a cada uma
  test('a página de privacidade diz a verdade sobre onde andam os dados', async () => {
    const texto = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    const funcoes = await Promise.all(['pagar', 'sumup', 'encomenda', 'encomendas', 'arrumar'].map((f) => import(`../netlify/functions/${f}.mjs`)));
    const passamPelosEUA = !funcoes.every((f) => ['fra', 'dub'].includes(f.config.region));
    assert.match(texto('servidor/arquivo.mjs'), /region: 'eu-central-1'/);
    assert.match(texto('site/condicoes.html'), /guardadas em servidores na União Europeia/);
    assert.equal(texto('site/condicoes.html').includes('Estados Unidos'), passamPelosEUA);
  });

  test('cada salgado das caixas tem as imagens que a caixa mostra ao encher-se, e está na frase da página', () => {
    const ler = (f) => readFileSync(new URL(`../site/${f}`, import.meta.url));
    const medidas = (webp) => [webp.readUIntLE(24, 3) + 1, webp.readUIntLE(27, 3) + 1]; // largura e altura, no cabeçalho VP8X
    const frase = ler('index.html').toString().match(/id="caixas-sabores">([^<]*)</)[1];
    for (const { id, nome } of ementa.sabores) {
      assert.deepEqual(medidas(ler(`img/mini-${id}.webp`)), [1240, 248], nome);
      assert.deepEqual(medidas(ler(`img/mini-${id}-g.webp`)), [800, 400], nome);
    }
    assert.equal(frase, regras.seguidos(ementa.sabores.map((s) => regras.minuscula(s.nome))));
  });

  test('cada bolo à escolha tem as suas imagens e sabe montar-se', () => {
    const opcoes = parse(pagina('index')).querySelectorAll('.bolo-opcao');
    const cenas = readFileSync(new URL('../site/cenas.js', import.meta.url), 'utf8');
    assert.ok(opcoes.length > 5);
    assert.equal(new Set(opcoes.map((o) => o.text.trim())).size, opcoes.length);
    for (const o of opcoes) {
      const id = o.getAttribute('data-bolo');
      assert.ok(o.getAttribute('data-alt').length > 20, id);
      for (const f of ['mini', '720', '1300', 'pecas']) assert.ok(readFileSync(new URL(`../site/img/${id}-${f}.webp`, import.meta.url)).length > 1000, `${id}-${f}`);
      assert.ok(cenas.includes(`"${id}":{"pecas":[["massa"`), id);
    }
  });

  test('as caixas podem levar kibes e risoles', () => {
    const nomes = Object.fromEntries(ementa.sabores.map((s) => [s.id, s.nome]));
    assert.equal(nomes.kibe, 'Kibes');
    assert.equal(nomes.risole, 'Risoles de carne');
  });

  test('os preços da página leem-se todos', () => {
    assert.ok(ementa.produtos.length > 0);
    assert.ok(ementa.produtos.every((p) => Number.isInteger(p.preco) && p.preco > 0));
    assert.equal(new Set(ementa.produtos.map((p) => p.id)).size, ementa.produtos.length);
    assert.ok(doGrupo('caixas').every((p) => p.salgados > 0 && p.molhos > 0 && p.passo > 1 && p.salgados % p.passo === 0));
    assert.ok(doGrupo('molhos').length > 0);
    assert.ok(ementa.sabores.length > 1 && ementa.sabores.every((s) => s.id && s.nome));
    assert.ok(ementa.localidades.length > 0);
    assert.ok(ementa.bolo.preco > 0 && ementa.bolo.min > 0 && ementa.bolo.max > ementa.bolo.min && [ementa.bolo.min, ementa.bolo.max].every((kg) => kg % ementa.bolo.passo === 0));
  });
});

describe('caixas à escolha', () => {
  const molhos = ['Garlic Crunch', 'Cheddar Melt', 'Smoked BBQ', 'Sweet & Spicy'].map((nome, i) => ({ id: `m${i + 1}`, nome, grupo: 'molhos', lote: 1, preco: 90 }));
  const daCaixa = (id, salgados, quantosMolhos, passo) => ({ id, nome: id, grupo: 'caixas', lote: 1, preco: 1000, salgados, molhos: quantosMolhos, passo });
  const pequena = {
    sabores: ['Coxinhas de frango', 'Almofadas de carne', 'Bolinhas de queijo', 'Croquetes', 'Kibes', 'Risoles'].map((nome, i) => ({ id: `s${i + 1}`, nome })),
    produtos: [daCaixa('c50', 50, 4, 5), daCaixa('c25', 25, 3, 5), daCaixa('c8', 8, 1, 2), ...molhos],
    regras: { minimo: 1500, entrega: 300, gratis: 4000 },
  };
  const encher = (tipo, salgados, dips) => { const c = regras.completar({ tipo, qtd: 1, salgados, molhos: dips }, pequena); return [c.salgados, c.molhos]; };

  test('uma caixa vazia enche-se com um pouco de tudo', () => {
    assert.deepEqual(encher('c25'), [{ s1: 5, s2: 5, s3: 5, s4: 5, s5: 5 }, { m1: 1, m2: 1, m3: 1 }]);
    assert.deepEqual(encher('c50'), [{ s1: 10, s2: 10, s3: 10, s4: 10, s5: 5, s6: 5 }, { m1: 1, m2: 1, m3: 1, m4: 1 }]);
    assert.deepEqual(encher('c8'), [{ s1: 2, s2: 2, s3: 2, s4: 2 }, { m1: 1 }]);
  });
  test('o que já lá está fica, e só entra o que falta', () => {
    assert.deepEqual(encher('c25', { s1: 15 }, { m2: 2 }), [{ s1: 15, s2: 5, s3: 5 }, { m2: 2, m1: 1 }]);
    assert.deepEqual(encher('c25', { s6: 25 }, { m4: 3 }), [{ s6: 25 }, { m4: 3 }]);
  });
  test('uma caixa guardada que já não bate certo com a ementa é acertada', () => {
    assert.deepEqual(encher('c25', { acabou: 10, s2: 7, s3: 400 }, { acabou: 1, m1: 9 }), [{ s2: 5, s3: 20 }, { m1: 3 }]);
    assert.deepEqual(encher('c25', { s1: '10', s2: -5, s3: 'x' }, null), [{ s1: 10, s2: 5, s3: 5, s4: 5 }, { m1: 1, m2: 1, m3: 1 }]);
  });

  const linha = (qtd, salgados, dips) => regras.contas({ itens: {}, caixas: [{ tipo: 'c25', qtd, salgados, molhos: dips }] }, 'levantamento', pequena).linhas[0];
  test('o conteúdo lê-se como uma frase', () => {
    assert.deepEqual(regras.conteudo(linha(1, { s3: 10, s1: 10, s4: 5 }, { m1: 1, m2: 1, m3: 1 })), ['10\u00a0coxinhas de frango, 10\u00a0bolinhas de queijo e 5\u00a0croquetes', 'Molhos: Garlic Crunch, Cheddar Melt e Smoked BBQ']);
    assert.deepEqual(regras.conteudo(linha(1, { s1: 25 }, { m1: 2, m4: 1 })), ['25\u00a0coxinhas de frango', 'Molhos: 2\u00a0Garlic Crunch e 1\u00a0Sweet & Spicy']);
    assert.deepEqual(regras.conteudo(linha(3, { s1: 25 }, { m1: 3 })), ['Cada uma: 25\u00a0coxinhas de frango', 'Molhos de cada uma: 3\u00a0Garlic Crunch']);
    const so = regras.contas({ itens: {}, caixas: [{ tipo: 'c8', qtd: 1, salgados: { s5: 8 }, molhos: { m2: 1 } }] }, 'entrega', pequena);
    assert.deepEqual(regras.conteudo(so.linhas[0]), ['8\u00a0kibes', 'Molho: Cheddar Melt']);
    assert.deepEqual([so.produtos, so.entrega, so.total], [1000, 300, 1300]);
  });
  test('o bolo diz o sabor e, se houver, o tema', () => {
    const [so] = regras.contas({ itens: {}, caixas: [], bolo: { kg: 1, sabor: 'Ananás', tema: '' } }, 'levantamento', { ...pequena, bolo: { preco: 2000 } }).linhas;
    assert.deepEqual([so.nome, so.total, regras.conteudo(so)], ['Bolo de 1\u00a0kg', 2000, ['Sabor: Ananás']]);
    assert.deepEqual(regras.conteudo({ ...so, tema: 'Dinossauros' }), ['Sabor: Ananás', 'Tema e pedidos: Dinossauros']);
  });
  test('um produto normal não tem conteúdo para dizer', () => {
    assert.deepEqual(regras.conteudo({ nome: 'Coca-Cola', qtd: 2, total: 360 }), []);
  });
});
