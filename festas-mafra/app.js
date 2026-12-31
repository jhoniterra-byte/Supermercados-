/* Há Festa: conta da festa, encomenda e mensagem para o WhatsApp.
   Os preços, as regras e os contactos leem-se do index.html; aqui não há valores do negócio. */
(() => {
  'use strict';

  const $ = (s, raiz = document) => raiz.querySelector(s);
  const $$ = (s, raiz = document) => [...raiz.querySelectorAll(s)];
  const numero = (texto) => parseFloat(String(texto).replace(/[^\d,]/g, '').replace(',', '.')) || 0;
  const regra = (nome, falta) => numero($(`[data-regra="${nome}"]`)?.textContent ?? '') || falta;
  const euro = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' });
  const euroCerto = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
  const limitar = (v, min, max) => Math.min(max, Math.max(min, v));
  const calmo = matchMedia('(prefers-reduced-motion: reduce)');

  // os números sobem ou descem até ao valor novo
  const aContar = new WeakMap();
  function contar(el, valor, escrever) {
    const de = aContar.get(el)?.agora ?? aContar.get(el)?.fim ?? valor;
    cancelAnimationFrame(aContar.get(el)?.quadro);
    const estado = { agora: de, fim: valor };
    aContar.set(el, estado);
    if (de === valor || calmo.matches) { estado.agora = valor; el.textContent = escrever(valor); return; }
    const t0 = performance.now();
    const passo = (t) => {
      const u = limitar((t - t0) / 420, 0, 1);
      estado.agora = de + (valor - de) * (1 - (1 - u) ** 3);
      el.textContent = escrever(estado.agora);
      if (u < 1) estado.quadro = requestAnimationFrame(passo);
    };
    passo(t0);
  }

  /* ---------- O que está escrito na página ---------- */
  const PRODUTOS = $$('.prato').map((el) => ({
    id: el.dataset.id,
    nome: $('h3', el).textContent.trim(),
    grupo: el.dataset.grupo,
    lote: Number(el.dataset.lote),
    preco: numero($('.preco strong', el).textContent),
    foto: $('.prato-foto', el).getAttribute('src'),
    el,
  }));
  const PRODUTO = Object.fromEntries(PRODUTOS.map((p) => [p.id, p]));
  const REGRAS = {
    minimo: regra('minimo', 15),
    entrega: regra('entrega', 3),
    gratis: regra('gratis', 40),
    dias: Math.ceil(regra('horas', 48) / 24),
    salgados: { petisco: regra('pp-petisco', 12), refeicao: regra('pp-refeicao', 6) },
    docinhos: regra('pp-doces', 5),
  };
  const WHATSAPP = $('a[href^="https://wa.me/"]').href.split('?')[0];
  const LOCALIDADES = $('#localidades').textContent.replace(/\s+/g, ' ').trim().replace(/\.$/, '').split(/,\s*|\s+e\s+(?=[^,]*$)/).filter(Boolean);

  /* ---------- Estado, guardado só neste aparelho ---------- */
  const CHAVE = 'ha-festa';
  let itens = {};
  const lerGuardado = () => { try { return JSON.parse(localStorage.getItem(CHAVE)) || {}; } catch { return {}; } };
  const guardar = () => {
    try { localStorage.setItem(CHAVE, JSON.stringify({ itens, pessoas: pessoasCalc(), modo: modoCalc() })); } catch { /* sem armazenamento: a encomenda dura até fechar a página */ }
  };

  const linhas = () => PRODUTOS.filter((p) => itens[p.id] > 0).map((p) => ({ ...p, qtd: itens[p.id] * p.lote, total: itens[p.id] * p.preco }));
  const somaProdutos = () => linhas().reduce((s, l) => s + l.total, 0);
  const emEntrega = () => $('#enc-entrega').checked;
  const taxa = () => (emEntrega() && somaProdutos() > 0 && somaProdutos() < REGRAS.gratis ? REGRAS.entrega : 0);

  /* ---------- Conta da festa ---------- */
  const campoPessoas = $('#calc-pessoas');
  const pessoasCalc = () => limitar(Math.round(Number(campoPessoas.value)) || 4, 4, 500);
  const modoCalc = () => $('#calc input[name="modo"]:checked').value;

  function repartir(grupo, lotes) {
    const lista = PRODUTOS.filter((p) => p.grupo === grupo);
    const patamares = [1, 2, 3, 4, 6, 10, 15, 20]; // lotes a partir dos quais entra mais uma variedade
    const n = Math.min(lista.length, patamares.filter((x) => lotes >= x).length);
    return Object.fromEntries(lista.slice(0, n).map((p, i) => [p.id, Math.floor(lotes / n) + (i < lotes % n ? 1 : 0)]));
  }

  function sugestao(pessoas, modo) {
    const lotes = (porPessoa) => Math.ceil((pessoas * porPessoa) / 25);
    const salgados = lotes(REGRAS.salgados[modo]);
    const docinhos = lotes(REGRAS.docinhos);
    const escolha = { ...repartir('salgados', salgados), ...repartir('docinhos', docinhos) };
    const total = Object.entries(escolha).reduce((s, [id, q]) => s + q * PRODUTO[id].preco, 0);
    return { escolha, salgados: salgados * 25, docinhos: docinhos * 25, total };
  }

  function porMesa(ids) {
    const travessas = $$('.travessa');
    const caixa = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
    travessas.forEach((t) => {
      const visivel = ids.includes(t.dataset.de);
      t.toggleAttribute('data-fora', !visivel);
      if (!visivel) return;
      const x = Number(t.style.getPropertyValue('--x'));
      const y = Number(t.style.getPropertyValue('--y'));
      caixa.x0 = Math.min(caixa.x0, x - 0.42); caixa.x1 = Math.max(caixa.x1, x + 0.42);
      caixa.y0 = Math.min(caixa.y0, y - 0.40); caixa.y1 = Math.max(caixa.y1, y + 0.40);
    });
    const pano = $('#mesa').style;
    pano.setProperty('--n-w', (caixa.x1 - caixa.x0).toFixed(3));
    pano.setProperty('--n-h', (caixa.y1 - caixa.y0).toFixed(3));
    pano.setProperty('--c-x', ((caixa.x0 + caixa.x1) / 2).toFixed(3));
    pano.setProperty('--c-y', ((caixa.y0 + caixa.y1) / 2).toFixed(3));
  }

  let aviso;
  function fazerConta() {
    const s = sugestao(pessoasCalc(), modoCalc());
    const [salgados, docinhos, total] = $$('#calc-resultado strong');
    contar(salgados, s.salgados, (v) => `${Math.round(v)} salgados`);
    contar(docinhos, s.docinhos, (v) => `${Math.round(v)} docinhos`);
    contar(total, s.total, (v) => euroCerto.format(v));
    porMesa(Object.keys(s.escolha));
    clearTimeout(aviso);
    aviso = setTimeout(() => { $('#anuncio').textContent = `${s.salgados} salgados e ${s.docinhos} docinhos, cerca de ${euroCerto.format(s.total)}.`; }, 900);
    return s;
  }

  const mudarPessoas = (passo) => {
    const v = pessoasCalc();
    campoPessoas.value = limitar(passo > 0 ? Math.floor(v / 5) * 5 + 5 : Math.ceil(v / 5) * 5 - 5, 4, 500);
    fazerConta();
    guardar();
  };
  $('#calc-menos').addEventListener('click', () => mudarPessoas(-5));
  $('#calc-mais').addEventListener('click', () => mudarPessoas(5));
  $('#calc').addEventListener('input', () => { fazerConta(); guardar(); });
  campoPessoas.addEventListener('blur', () => { campoPessoas.value = pessoasCalc(); });
  campoPessoas.addEventListener('focus', () => campoPessoas.select());

  let anterior = null;
  $('#calc').addEventListener('submit', (e) => {
    e.preventDefault();
    const havia = Object.values(itens).some(Boolean);
    anterior = havia ? { ...itens } : null;
    itens = sugestao(pessoasCalc(), modoCalc()).escolha;
    $('#enc-pessoas').value = pessoasCalc();
    atualizar();
    abrir(`Quantidades para ${pessoasCalc()} pessoas.`);
  });
  $('#enc-desfazer').addEventListener('click', () => {
    itens = anterior || {};
    anterior = null;
    $('#enc-aviso').hidden = true;
    atualizar();
    $('#enc-fechar').focus();
  });

  /* ---------- Quantidades ---------- */
  function mudar(id, passo) {
    itens[id] = limitar((itens[id] || 0) + passo, 0, 200);
    if (!itens[id]) delete itens[id];
    atualizar();
    const p = PRODUTO[id];
    $('#anuncio').textContent = `${p.nome}: ${(itens[id] || 0) * p.lote} unidades. Produtos: ${euro.format(somaProdutos())}.`;
  }

  PRODUTOS.forEach((p) => {
    const juntar = $('.qtd-juntar', p.el);
    const foto = $('.prato-foto', p.el);
    const somar = () => { mudar(p.id, 1); document.dispatchEvent(new CustomEvent('encomenda:juntou', { detail: { id: p.id, de: foto } })); };
    juntar.addEventListener('click', () => { somar(); $('.qtd-mais', p.el).focus({ preventScroll: true }); });
    $('.qtd-mais', p.el).addEventListener('click', somar);
    $('.qtd-menos', p.el).addEventListener('click', () => { mudar(p.id, -1); if (!itens[p.id]) juntar.focus({ preventScroll: true }); });
    $('.qtd', p.el).addEventListener('click', () => { foto.classList.remove('toque'); void foto.offsetWidth; foto.classList.add('toque'); });
  });

  function linhaHTML(l) {
    const li = document.createElement('li');
    li.className = 'linha';
    li.innerHTML = `<img src="${l.foto}" width="62" height="62" alt=""><span class="linha-nome"></span><span class="linha-preco">${euro.format(l.total)}</span>
      <div class="qtd-passos" role="group"><button type="button" data-passo="-1">−</button><output class="qtd-num">${l.qtd}</output><button type="button" data-passo="1">+</button></div>`;
    $('.linha-nome', li).textContent = l.nome;
    $('.qtd-passos', li).setAttribute('aria-label', `Quantidade de ${l.nome}`);
    $$('button', li).forEach((b) => {
      const passo = Number(b.dataset.passo);
      b.id = `linha-${l.id}-${passo > 0 ? 'mais' : 'menos'}`;
      b.setAttribute('aria-label', passo > 0 ? `Juntar mais ${l.lote}` : `Tirar ${l.lote}`);
      b.addEventListener('click', () => {
        const seguinte = b.id;
        mudar(l.id, passo);
        (document.getElementById(seguinte) || $('.linha button') || $('#enc-fechar')).focus();
      });
    });
    return li;
  }

  function atualizar() {
    const ls = linhas();
    const soma = somaProdutos();
    PRODUTOS.forEach((p) => {
      p.el.classList.toggle('tem', Boolean(itens[p.id]));
      $('.qtd-num', p.el).textContent = (itens[p.id] || 0) * p.lote;
    });
    $('#abrir-encomenda').hidden = !ls.length;
    document.body.classList.toggle('com-encomenda', ls.length > 0);
    contar($('#pilula-total'), soma, (v) => euro.format(v));
    $('#enc-linhas').replaceChildren(...ls.map(linhaHTML));
    $('#enc-vazio').hidden = ls.length > 0;
    $('#enc-dados').hidden = !ls.length;
    $('#enc-fundo').hidden = !ls.length;
    atualizarConta();
    guardar();
  }

  function atualizarConta() {
    $('#campo-zona').hidden = !emEntrega();
    $('#enc-produtos').textContent = euro.format(somaProdutos());
    $('#enc-taxa').textContent = !emEntrega() ? 'Levantamento' : taxa() ? euro.format(taxa()) : 'Grátis';
    $('#enc-total').textContent = euro.format(somaProdutos() + taxa());
    if (somaProdutos() >= REGRAS.minimo) $('#erro-minimo').textContent = '';
    $('#enc-enviar').href = `${WHATSAPP}?text=${encodeURIComponent(mensagem())}`;
  }

  /* ---------- Gaveta ---------- */
  const gaveta = $('#encomenda');
  function abrir(aviso) {
    $('#enc-aviso').hidden = !aviso;
    if (aviso) {
      $('#enc-aviso span').textContent = aviso;
      $('#enc-desfazer').hidden = !anterior;
    }
    if (!gaveta.open) {
      document.body.style.setProperty('--rolo', `${innerWidth - document.documentElement.clientWidth}px`);
      gaveta.showModal();
    }
    $('.gaveta-corpo').scrollTop = 0;
  }
  const fechar = () => gaveta.close();
  $('#abrir-encomenda').addEventListener('click', () => abrir());
  $('#enc-fechar').addEventListener('click', fechar);
  gaveta.addEventListener('click', (e) => { if (e.target === gaveta) fechar(); });
  $$('[data-fecha]').forEach((a) => a.addEventListener('click', fechar));

  $('#enc-zona').append(...LOCALIDADES.map((l) => new Option(l, l)), new Option('Outra (diga qual nas notas)', 'outra localidade'));

  const hoje = new Date();
  const primeiroDia = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + REGRAS.dias);
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  $('#enc-data').min = iso(primeiroDia);

  // o envio é uma ligação para o WhatsApp, por isso o Enter tem de ser tratado à parte
  function enviarComEnter(form, ligacao) {
    form.addEventListener('submit', (e) => e.preventDefault());
    form.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing || !e.target.matches('input')) return;
      e.preventDefault();
      ligacao.click();
    });
  }

  /* ---------- Mensagem ---------- */
  const valor = (id) => $(id).value.trim();
  const dataPT = (v) => v.split('-').reverse().join('/');

  function mensagem() {
    const t = taxa();
    const m = ['Olá! Gostava de encomendar:', ''];
    linhas().forEach((l) => m.push(`• ${l.qtd} × ${l.nome}: ${euro.format(l.total)}`));
    m.push('', `Produtos: ${euro.format(somaProdutos())}`);
    if (emEntrega()) m.push(`Entrega: ${t ? euro.format(t) : 'grátis'}`);
    m.push(`Total estimado: ${euro.format(somaProdutos() + t)}`, '');
    if (valor('#enc-nome')) m.push(`Nome: ${valor('#enc-nome')}`);
    if (valor('#enc-data')) m.push(`Data da festa: ${dataPT(valor('#enc-data'))}`);
    if (valor('#enc-pessoas')) m.push(`Número de pessoas: ${valor('#enc-pessoas')}`);
    m.push(emEntrega() ? `Entrega em: ${valor('#enc-zona') || 'a combinar'}` : 'Levanto na loja');
    if (valor('#enc-notas')) m.push(`Notas: ${valor('#enc-notas')}`);
    return m.join('\n').replace(/\u00a0/g, ' ');
  }

  function erro(campo, texto) {
    const el = $(`#enc-${campo}`);
    $(`#erro-${campo}`).textContent = texto;
    if (texto) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
    return texto ? el : null;
  }

  function validar() {
    const data = valor('#enc-data');
    const falta = REGRAS.minimo - somaProdutos();
    const erros = [
      erro('data', !data ? 'Escolha a data da festa.' : data < iso(primeiroDia) ? `Escolha uma data a partir de ${dataPT(iso(primeiroDia))}. Para mais cedo, veja a loja na Glovo.` : ''),
      erro('zona', emEntrega() && !valor('#enc-zona') ? 'Escolha onde entregamos.' : ''),
      erro('nome', valor('#enc-nome') ? '' : 'Escreva o seu nome.'),
    ].filter(Boolean);
    $('#erro-minimo').textContent = falta > 0 ? `Faltam ${euro.format(falta)} para o mínimo de ${euroCerto.format(REGRAS.minimo)}.` : '';
    erros[0]?.focus();
    return !erros.length && falta <= 0;
  }

  $('#enc-form').addEventListener('input', (e) => {
    const campo = e.target.id.replace('enc-', '');
    if ($(`#erro-${campo}`) && e.target.value) erro(campo, '');
    if (e.target.name === 'modo') erro('zona', '');
    atualizarConta();
  });
  enviarComEnter($('#enc-form'), $('#enc-enviar'));
  $('#enc-enviar').addEventListener('click', (e) => { if (!validar()) e.preventDefault(); });
  $('#enc-copiar').addEventListener('click', async (e) => {
    const botao = e.currentTarget;
    const antes = 'Copiar o pedido em texto';
    try {
      await navigator.clipboard.writeText(mensagem());
      botao.textContent = 'Pedido copiado';
    } catch {
      botao.textContent = 'O navegador não deixou copiar';
    }
    setTimeout(() => { botao.textContent = antes; }, 2500);
  });

  /* ---------- Bolo ---------- */
  function pedidoBolo() {
    const m = ['Olá! Gostava de saber o preço de um bolo de festa.'];
    if (valor('#bolo-pessoas')) m.push(`Pessoas: ${valor('#bolo-pessoas')}`);
    if (valor('#bolo-sabor')) m.push(`Sabor: ${valor('#bolo-sabor')}`);
    if (valor('#bolo-tema')) m.push(`Tema ou frase: ${valor('#bolo-tema')}`);
    $('#bolo-enviar').href = `${WHATSAPP}?text=${encodeURIComponent(m.join('\n'))}`;
  }
  $('#bolo-form').addEventListener('input', pedidoBolo);
  enviarComEnter($('#bolo-form'), $('#bolo-enviar'));

  /* ---------- Arranque ---------- */
  const g = lerGuardado();
  Object.entries(g.itens || {}).forEach(([id, q]) => { if (PRODUTO[id] && q > 0) itens[id] = limitar(Math.round(q), 1, 200); });
  if (g.pessoas) campoPessoas.value = limitar(Number(g.pessoas) || 20, 4, 500);
  if (g.modo === 'refeicao') $('#calc-refeicao').checked = true;
  fazerConta();
  pedidoBolo();
  atualizar();
})();
