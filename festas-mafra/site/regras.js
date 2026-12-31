/* Há Festa: as regras da encomenda.
   A página e o servidor que cobra usam este mesmo ficheiro, para o preço e as verificações nunca serem diferentes.
   Os valores do negócio leem-se do index.html. Dinheiro sempre em cêntimos. */
(() => {
  'use strict';

  const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const MAX_LOTES = 200;
  const MAX_CAIXAS = 40; // caixas diferentes numa encomenda
  const MAX_NOTAS = 400;

  /* ---------- Ler o index.html ---------- */
  const texto = (el) => (el ? el.textContent : '').replace(/\s+/g, ' ').trim();
  const inteiro = (t) => parseInt(/\d+/.exec(t)?.[0], 10);

  // "14,00 €", "14.00 €", "14 €" e "1.250,00 €" dão cêntimos, "grátis" dá 0 e o resto dá NaN
  function centimos(t) {
    if (/^gr[áa]tis/i.test(t)) return 0;
    const m = /^\D*?(\d{1,3}(?:[. ]\d{3})+|\d+)(?:[.,](\d{1,2}))?(?!\d)\D*$/.exec(t);
    return m ? Number(m[1].replace(/\D/g, '')) * 100 + Number((m[2] || '').padEnd(2, '0')) : NaN;
  }

  // "10h", "10h30" e "10:30" dão minutos desde a meia-noite
  function minutos(t) {
    const m = /^(\d{1,2})\s*[h:]\s*(\d{2})?$/i.exec(t);
    return m ? Number(m[1]) * 60 + Number(m[2] || 0) : NaN;
  }

  // "Terça a domingo", "Segunda, quarta e sexta" e "Todos os dias" dão os números dos dias (0 é domingo)
  function diasAbertos(t) {
    if (/todos os dias/i.test(t)) return [0, 1, 2, 3, 4, 5, 6];
    const dia = `(${DIAS.join('|')})(?:-feira)?`;
    const abertos = new Set();
    for (const [, de, ate] of t.toLowerCase().matchAll(new RegExp(`${dia}(?:\\s+a\\s+${dia})?`, 'g'))) {
      let d = DIAS.indexOf(de);
      const fim = ate ? DIAS.indexOf(ate) : d;
      abertos.add(d);
      while (d !== fim) { d = (d + 1) % 7; abertos.add(d); }
    }
    return [...abertos];
  }

  // o bolo vende-se ao quilo, com um peso mínimo e um máximo; null se a página não tiver bolo
  function lerBolo(el) {
    if (!el) return null;
    const numero = (nome) => Number(el.getAttribute(`data-${nome}`));
    return { preco: centimos(texto(el.querySelector('[data-regra="bolo"]'))), min: numero('min'), max: numero('max'), passo: numero('passo') };
  }

  function lerPagina(raiz) {
    const escrito = (nome) => texto(raiz.querySelector(`[data-regra="${nome}"]`));
    const produtos = [];
    raiz.querySelectorAll('[data-id]').forEach((el) => {
      const p = {
        id: el.getAttribute('data-id'),
        nome: texto(el.querySelector('h3')),
        grupo: el.getAttribute('data-grupo'),
        lote: Number(el.getAttribute('data-lote')),
        preco: centimos(texto(el.querySelector('.preco strong'))),
        salgados: inteiro(texto(el.querySelector('[data-salgados]'))) || 0, // quantos leva a caixa
        molhos: inteiro(texto(el.querySelector('[data-molhos]'))) || 0,
        passo: Number(el.getAttribute('data-passo')) || 1, // de quantos em quantos se escolhem os salgados
      };
      if (p.salgados % p.passo) p.passo = 1;
      if (p.id && p.nome && p.lote > 0 && p.preco > 0) produtos.push(p);
      else console.warn(`Há Festa: preço por ler em "${p.nome || p.id}".`);
    });
    const regras = {
      minimo: centimos(escrito('minimo')),
      entrega: centimos(escrito('entrega')),
      gratis: escrito('gratis') ? centimos(escrito('gratis')) : Infinity, // opcional: sem ele, a entrega paga-se sempre
      horas: inteiro(escrito('horas')),
      abre: minutos(escrito('abre')),
      fecha: minutos(escrito('fecha')),
    };
    const dias = diasAbertos(escrito('dias'));
    const porLer = Object.keys(regras).filter((r) => Number.isNaN(regras[r]));
    if (!dias.length) porLer.push('dias');
    const bolo = lerBolo(raiz.querySelector('#bolo'));
    if (bolo && !(bolo.preco > 0 && bolo.passo > 0 && bolo.max > bolo.min)) porLer.push('bolo');
    if (porLer.length) throw new Error(`Há Festa: não consigo ler no index.html: ${porLer.join(', ')}.`);
    const localidades = texto(raiz.querySelector('#localidades')).replace(/\.$/, '').split(/,\s*|\s+e\s+(?=[^,]*$)/).filter(Boolean);
    return {
      produtos,
      sabores: [...raiz.querySelectorAll('[data-sabor]')].map((el) => ({ id: el.getAttribute('data-sabor'), nome: texto(el) })), // o que se pode pôr nas caixas
      bolo,
      regras: { ...regras, dias },
      localidades,
      whatsapp: raiz.querySelector('a[href^="https://wa.me/"]').getAttribute('href').split('?')[0],
      loja: texto(raiz.querySelector('#loja')),
    };
  }

  /* ---------- Contas ----------
     Uma encomenda tem itens ({ produto: quantos lotes }) e caixas montadas pelo cliente
     ([{ tipo, qtd, salgados: { sabor: quantos }, molhos: { molho: quantos } }], por caixa). O preço da caixa não depende do que leva.
     Pode ter também um bolo ({ kg, sabor, tema }), que se paga pelo peso. */
  const osMolhos = (produtos) => produtos.filter((p) => p.grupo === 'molhos');

  function contas({ itens, caixas, bolo }, modo, { produtos, sabores, regras, bolo: aoQuilo }) {
    const dentro = (lista, quantos) => lista.filter(({ id }) => quantos[id]).map(({ id, nome }) => ({ nome, qtd: quantos[id] }));
    const linhas = caixas.map((c) => {
      const p = produtos.find(({ id }) => id === c.tipo);
      return { id: p.id, nome: p.nome, qtd: c.qtd, total: c.qtd * p.preco, salgados: dentro(sabores, c.salgados), molhos: dentro(osMolhos(produtos), c.molhos) };
    });
    produtos.forEach((p) => {
      if (itens[p.id] > 0) linhas.push({ id: p.id, nome: p.nome, qtd: itens[p.id] * p.lote, total: itens[p.id] * p.preco });
    });
    if (bolo) linhas.push({ id: 'bolo', nome: `Bolo de ${peso(bolo.kg)}`, qtd: 1, total: Math.round(bolo.kg * aoQuilo.preco), sabor: bolo.sabor, tema: bolo.tema });
    const soma = linhas.reduce((s, l) => s + l.total, 0);
    const entrega = modo === 'entrega' && soma > 0 && soma < regras.gratis ? regras.entrega : 0;
    return { linhas, produtos: soma, entrega, total: soma + entrega };
  }

  // enche o que falta da caixa com um pouco de tudo; o que já lá está e continua a existir na ementa, fica
  function completar(caixa, { produtos, sabores }) {
    const p = produtos.find(({ id }) => id === caixa.tipo);
    const encher = (lista, havia, cabem, passo) => {
      const dentro = {};
      let livres = cabem;
      const juntar = (id, n) => { dentro[id] = (dentro[id] || 0) + n; livres -= n; };
      lista.forEach(({ id }) => {
        const n = Math.min(livres, Math.floor((Number(havia?.[id]) || 0) / passo) * passo);
        if (n > 0) juntar(id, n);
      });
      while (livres > 0) juntar(lista.reduce((a, b) => ((dentro[b.id] || 0) < (dentro[a.id] || 0) ? b : a)).id, passo);
      return dentro;
    };
    return { ...caixa, salgados: encher(sabores, caixa.salgados, p.salgados, p.passo), molhos: encher(osMolhos(produtos), caixa.molhos, p.molhos, 1) };
  }

  // a caixa tem de levar exatamente os salgados e os molhos que diz levar, e só dos que existem
  function caixaCerta(c, { produtos, sabores }) {
    const p = produtos.find(({ id, grupo }) => grupo === 'caixas' && id === c?.tipo);
    const certo = (quantos, lista, cabem, passo) => {
      const escolhas = Object.entries(Object(quantos));
      return escolhas.every(([id, n]) => lista.some((x) => x.id === id) && Number.isInteger(n) && n > 0 && n % passo === 0)
        && escolhas.reduce((s, [, n]) => s + n, 0) === cabem;
    };
    return Boolean(p) && Number.isInteger(c.qtd) && c.qtd > 0 && c.qtd <= MAX_LOTES
      && certo(c.salgados, sabores, p.salgados, p.passo) && certo(c.molhos, osMolhos(produtos), p.molhos, 1);
  }

  const pesoCerto = (kg, bolo) => typeof kg === 'number' && kg >= bolo.min && kg <= bolo.max && Number.isInteger(kg / bolo.passo);

  /* ---------- Dias e horas ---------- */
  // hora de Lisboa como texto que se pode comparar: "2027-01-10T15:00"
  const lisboa = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Lisbon', dateStyle: 'short', timeStyle: 'short' });
  const emLisboa = (ms) => lisboa.format(ms).replace(' ', 'T');
  const meioDia = (dia) => new Date(`${dia}T12:00:00Z`);
  const existe = (dia) => /^\d{4}-\d{2}-\d{2}$/.test(dia) && !Number.isNaN(+meioDia(dia)) && meioDia(dia).toISOString().startsWith(dia);
  const aberto = (dia, regras) => regras.dias.includes(meioDia(dia).getUTCDay());

  function horasDoDia(dia, { regras }, agora = Date.now()) {
    if (!existe(dia) || !aberto(dia, regras)) return [];
    const maisCedo = emLisboa(agora + regras.horas * 3600e3);
    const horas = [];
    for (let m = regras.abre; m <= regras.fecha; m += 30) {
      const h = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
      if (`${dia}T${h}` >= maisCedo) horas.push(h);
    }
    return horas;
  }

  function primeiroDia(ementa, agora = Date.now()) {
    const d = meioDia(emLisboa(agora + ementa.regras.horas * 3600e3).slice(0, 10));
    while (!horasDoDia(d.toISOString().slice(0, 10), ementa, agora).length) d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString().slice(0, 10);
  }

  const ultimoDia = (agora = Date.now()) => emLisboa(agora + 365 * 864e5).slice(0, 10);

  /* ---------- Escrever ---------- */
  const moeda = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' });
  const euro = (c) => moeda.format(c / 100);
  const porExtenso = new Intl.DateTimeFormat('pt-PT', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' });
  const textoDia = (dia) => porExtenso.format(meioDia(dia));
  const textoHora = (h) => h.replace(/^0/, '').replace(':00', 'h').replace(':', 'h');

  const peso = (kg) => `${String(kg).replace('.', ',')}\u00a0kg`;
  const minuscula = (nome) => nome[0].toLowerCase() + nome.slice(1);
  const seguidos = (partes) => partes.join(', ').replace(/, ([^,]*)$/, ' e $1'); // "a, b e c"

  // o que leva uma caixa, em duas frases (os salgados e os molhos), ou como se quer o bolo. Os outros produtos não dizem nada.
  // o espaço entre o número e o nome é dos que não deixam mudar de linha
  function conteudo({ qtd, salgados, molhos, sabor, tema }) {
    if (sabor) return [`Sabor: ${sabor}`, ...(tema ? [`Tema e pedidos: ${tema}`] : [])];
    if (!salgados) return [];
    const repetidos = molhos.some((m) => m.qtd > 1);
    return [
      (qtd > 1 ? 'Cada uma: ' : '') + seguidos(salgados.map((s) => `${s.qtd}\u00a0${minuscula(s.nome)}`)),
      `${molhos.length === 1 && !repetidos ? 'Molho' : 'Molhos'}${qtd > 1 ? ' de cada uma' : ''}: ${seguidos(molhos.map((m) => (repetidos ? `${m.qtd}\u00a0` : '') + m.nome))}`,
    ];
  }

  // devolve o número com indicativo (+351912345678), ou null se não for um telefone
  function telefone(t) {
    let n = t.replace(/[\s().\-–/]/g, '').replace(/^00/, '+');
    if (/^351[239]\d{8}$/.test(n)) n = `+${n}`;
    if (/^[239]\d{8}$/.test(n)) n = `+351${n}`;
    return (n.startsWith('+351') ? /^\+351[239]\d{8}$/ : /^\+[1-9]\d{7,14}$/).test(n) ? n : null;
  }
  const textoTelefone = (n) => n.replace(/^\+351(\d{3})(\d{3})(\d{3})$/, '$1 $2 $3');

  /* ---------- Verificar ---------- */
  // sem caracteres de controlo nem quebras de linha
  const limpo = (v) => (typeof v === 'string' ? v : '').normalize('NFC').replace(/[\p{Cc}\u202A-\u202E\u2066-\u2069]+/gu, ' ').replace(/\s+/g, ' ').trim();

  function validar(dados, ementa, agora = Date.now()) {
    const { regras, localidades, produtos } = ementa;
    const erros = {};
    const p = {
      nome: limpo(dados.nome),
      telefone: telefone(limpo(dados.telefone)),
      dia: limpo(dados.dia),
      hora: limpo(dados.hora),
      modo: dados.modo === 'levantamento' ? 'levantamento' : 'entrega',
      localidade: '',
      morada: '',
      notas: limpo(dados.notas),
    };

    if (!/\p{L}/u.test(p.nome)) erros.nome = 'Escreva o seu nome.';
    else if (p.nome.length > 80) erros.nome = 'Escreva um nome mais curto.';

    if (!limpo(dados.telefone)) erros.telefone = 'Escreva o seu telefone.';
    else if (!p.telefone) erros.telefone = 'Confirme o número: 9 algarismos ou, se for de outro país, com o indicativo.';

    const primeiro = primeiroDia(ementa, agora);
    if (!p.dia) erros.dia = 'Escolha o dia.';
    else if (!existe(p.dia) || p.dia > ultimoDia(agora)) erros.dia = 'Escolha um dia até daqui a um ano.';
    else if (p.dia < primeiro) erros.dia = `Escolha a partir de ${textoDia(primeiro)}.`;
    else if (!aberto(p.dia, regras)) erros.dia = `Nesse dia (${textoDia(p.dia).split(',')[0]}) estamos fechados. Escolha outro.`;
    if (!p.hora) erros.hora = 'Escolha a hora.';
    else if (!erros.dia && !horasDoDia(p.dia, ementa, agora).includes(p.hora)) erros.hora = 'A essa hora já não dá. Escolha outra.';

    if (p.modo === 'entrega') {
      p.localidade = limpo(dados.localidade);
      p.morada = limpo(dados.morada);
      if (!localidades.includes(p.localidade)) erros.localidade = 'Escolha a localidade.';
      if (p.morada.length < 5) erros.morada = 'Escreva a rua e o número.';
      else if (p.morada.length > 160) erros.morada = 'Escreva uma morada mais curta.';
    }
    if (p.notas.length > MAX_NOTAS) erros.notas = `Encurte as notas para ${MAX_NOTAS} letras.`;

    const itens = {};
    produtos.forEach(({ id, grupo }) => {
      const lotes = Object(dados.itens)[id] ?? 0;
      const maximo = grupo === 'caixas' ? 0 : MAX_LOTES; // as caixas vêm à parte, com o que levam dentro
      if (Number.isInteger(lotes) && lotes >= 0 && lotes <= maximo) itens[id] = lotes;
      else erros.itens = 'Confirme as quantidades.';
    });
    let caixas = dados.caixas ?? [];
    if (!Array.isArray(caixas) || caixas.length > MAX_CAIXAS || !caixas.every((c) => caixaCerta(c, ementa))) {
      erros.itens = 'Confirme o que vai dentro das caixas.';
      caixas = [];
    }
    let bolo = null;
    if (dados.bolo !== null && dados.bolo !== undefined) {
      bolo = { kg: dados.bolo.kg, sabor: limpo(dados.bolo.sabor), tema: limpo(dados.bolo.tema) };
      if (!ementa.bolo || !pesoCerto(bolo.kg, ementa.bolo)) {
        erros.itens = 'Confirme o peso do bolo.';
        bolo = null;
      } else if (!/\p{L}/u.test(bolo.sabor)) erros.bolo = 'Diga-nos o sabor do bolo.';
      else if (bolo.sabor.length > 100 || bolo.tema.length > 200) erros.bolo = 'Escreva menos no sabor e nos pedidos do bolo.';
    }
    const { linhas, produtos: soma, entrega, total } = contas({ itens, caixas, bolo }, p.modo, ementa);
    // uma caixa chega para encomendar; o mínimo é para o resto
    if (soma < regras.minimo && !caixas.length) erros.minimo = `Faltam ${euro(regras.minimo - soma)} para o mínimo de ${euro(regras.minimo)}.`;

    return { erros, pedido: { ...p, linhas, entrega, total } };
  }

  globalThis.HaFesta = {
    MAX_LOTES, MAX_CAIXAS, MAX_NOTAS, lerPagina, contas, completar, conteudo, validar, horasDoDia, primeiroDia, ultimoDia, euro, peso, minuscula, seguidos, textoDia, textoHora, telefone, textoTelefone,
  };
})();
