import { after, afterEach, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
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
const [caixa] = doGrupo('caixas');
const [molho, outroMolho] = doGrupo('molhos');
const dia = regras.primeiroDia(ementa, Date.now() + 5 * DIA);
const pedido = (mudar = {}) => {
  const p = { nome: 'Maria Silva', telefone: '912 345 678', dia, hora: '15:00', modo: 'entrega', localidade: ementa.localidades[1], morada: 'Rua das Flores, 12', notas: 'Sem amendoim', itens: { [produto.id]: 2 }, ...mudar };
  return { total: regras.contas(Object(p.itens), p.modo, ementa).total, ...p };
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

  test('os molhos incluídos na caixa não se pagam; os que passarem desse número, sim', async () => {
    const itens = { [caixa.id]: 1, [molho.id]: caixa.molhos - 1, [outroMolho.id]: 3 };
    const r = await encomendar({ itens });
    assert.equal(r.estado, 200);
    assert.equal(Math.round(falsa.pedidos[0].corpo.amount * 100), caixa.preco + outroMolho.preco * 2 + ementa.regras.entrega);
    const { encomenda: e } = await ler(r.id);
    assert.deepEqual(e.linhas.map((l) => [l.nome, l.qtd, l.total]), [[caixa.nome, 1, caixa.preco], [molho.nome, caixa.molhos - 1, 0], [outroMolho.nome, 3, outroMolho.preco * 2]]);
  });

  test('os molhos que o cliente não escolheu seguem escritos na encomenda', async () => {
    const r = await encomendar({ itens: { [caixa.id]: 2, [molho.id]: 1 } });
    const { encomenda: e } = await ler(r.id);
    assert.equal(e.total, caixa.preco * 2);
    assert.deepEqual(e.linhas.at(-1), { id: 'surpresa', nome: 'Molho à nossa escolha', qtd: caixa.molhos * 2 - 1, total: 0 });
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
  test('os preços da página leem-se todos', () => {
    assert.ok(ementa.produtos.length > 0);
    assert.ok(ementa.produtos.every((p) => Number.isInteger(p.preco) && p.preco > 0));
    assert.equal(new Set(ementa.produtos.map((p) => p.id)).size, ementa.produtos.length);
    assert.ok(doGrupo('caixas').every((p) => p.salgados > 0 && p.molhos > 0));
    assert.ok(doGrupo('molhos').length > 0);
    assert.ok(ementa.localidades.length > 0);
  });
});
