/* Há Festa: as regras da encomenda.
   A página e o servidor que cobra usam este mesmo ficheiro, para o preço e as verificações nunca serem diferentes.
   Os valores do negócio leem-se do index.html. Dinheiro sempre em cêntimos. */
(() => {
  'use strict';

  const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const MAX_LOTES = 200;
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
        salgados: inteiro(texto(el.querySelector('[data-salgados]'))) || 0, // quantos traz a caixa
        molhos: inteiro(texto(el.querySelector('[data-molhos]'))) || 0, // quantos estão incluídos na caixa
      };
      if (p.id && p.nome && p.lote > 0 && p.preco > 0) produtos.push(p);
      else console.warn(`Há Festa: preço por ler em "${p.nome || p.id}".`);
    });
    const regras = {
      minimo: centimos(escrito('minimo')),
      entrega: centimos(escrito('entrega')),
      gratis: centimos(escrito('gratis')),
      horas: inteiro(escrito('horas')),
      abre: minutos(escrito('abre')),
      fecha: minutos(escrito('fecha')),
    };
    const dias = diasAbertos(escrito('dias'));
    const porLer = Object.keys(regras).filter((r) => Number.isNaN(regras[r]));
    if (!dias.length) porLer.push('dias');
    if (porLer.length) throw new Error(`Há Festa: não consigo ler no index.html: ${porLer.join(', ')}.`);
    const localidades = texto(raiz.querySelector('#localidades')).replace(/\.$/, '').split(/,\s*|\s+e\s+(?=[^,]*$)/).filter(Boolean);
    return {
      produtos,
      regras: { ...regras, dias },
      localidades,
      whatsapp: raiz.querySelector('a[href^="https://wa.me/"]').getAttribute('href').split('?')[0],
      loja: texto(raiz.querySelector('#loja')),
    };
  }

  /* ---------- Contas ---------- */
  function contas(itens, modo, { produtos, regras }) {
    const pedidos = produtos.filter((p) => itens[p.id] > 0);
    // as caixas trazem molhos: só se pagam os que passarem desse número
    const incluidos = pedidos.reduce((s, p) => s + itens[p.id] * p.molhos, 0);
    let porEscolher = incluidos;
    const linhas = pedidos.map((p) => {
      const oferecidos = p.grupo === 'molhos' ? Math.min(itens[p.id], porEscolher) : 0;
      porEscolher -= oferecidos;
      return { id: p.id, nome: p.nome, qtd: itens[p.id] * p.lote, total: (itens[p.id] - oferecidos) * p.preco };
    });
    if (porEscolher) linhas.push({ id: 'surpresa', nome: 'Molho à nossa escolha', qtd: porEscolher, total: 0 });
    const soma = linhas.reduce((s, l) => s + l.total, 0);
    const entrega = modo === 'entrega' && soma > 0 && soma < regras.gratis ? regras.entrega : 0;
    return { linhas, incluidos, porEscolher, produtos: soma, entrega, total: soma + entrega };
  }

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
    produtos.forEach(({ id }) => {
      const lotes = Object(dados.itens)[id] ?? 0;
      if (Number.isInteger(lotes) && lotes >= 0 && lotes <= MAX_LOTES) itens[id] = lotes;
      else erros.itens = 'Confirme as quantidades.';
    });
    const { linhas, produtos: soma, entrega, total } = contas(itens, p.modo, ementa);
    if (soma < regras.minimo) erros.minimo = `Faltam ${euro(regras.minimo - soma)} para o mínimo de ${euro(regras.minimo)}.`;

    return { erros, pedido: { ...p, linhas, entrega, total } };
  }

  globalThis.HaFesta = {
    MAX_LOTES, MAX_NOTAS, lerPagina, contas, validar, horasDoDia, primeiroDia, ultimoDia, euro, textoDia, textoHora, telefone, textoTelefone,
  };
})();
