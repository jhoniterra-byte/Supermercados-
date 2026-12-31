/* Há Festa: conta da festa, encomenda, pagamento e mensagem para o WhatsApp.
   Os preços, as regras e os contactos leem-se do index.html; as contas e as verificações estão em regras.js. */
(() => {
  'use strict';

  const $ = (s, raiz = document) => raiz.querySelector(s);
  const $$ = (s, raiz = document) => [...raiz.querySelectorAll(s)];
  const { euro, minuscula, seguidos, textoDia, textoHora, textoTelefone, peso, completar, conteudo, MAX_LOTES, MAX_CAIXAS } = HaFesta;
  const inteiros = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
  const euroCerto = (c) => inteiros.format(c / 100);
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
  const EMENTA = HaFesta.lerPagina(document);
  const PRODUTOS = EMENTA.produtos.map((p) => {
    const el = $(`#p-${p.id}`);
    return { ...p, el, foto: $('.prato-foto', el).getAttribute('src') };
  });
  const PRODUTO = Object.fromEntries(PRODUTOS.map((p) => [p.id, p]));
  const doGrupo = (grupo) => PRODUTOS.filter((p) => p.grupo === grupo);
  const CAIXAS = doGrupo('caixas').sort((a, b) => b.salgados - a.salgados); // da maior para a mais pequena
  const porPessoa = (nome) => parseInt($(`[data-regra="pp-${nome}"]`).textContent, 10);

  /* ---------- Estado, guardado só neste aparelho ---------- */
  const CHAVE = 'ha-festa-2';
  let itens = {}; // produtos à parte: quantos lotes de cada um
  let caixas = []; // caixas montadas: { tipo, qtd, salgados: { sabor: quantos }, molhos: { molho: quantos } }
  let pendente; // encomenda que foi para pagamento e ainda não se sabe se ficou paga
  const lerGuardado = () => { try { return JSON.parse(localStorage.getItem(CHAVE)) || {}; } catch { return {}; } };
  const guardar = () => {
    try { localStorage.setItem(CHAVE, JSON.stringify({ itens, caixas, bolo: oBolo(), pendente, pessoas: pessoasCalc(), modo: modoCalc() })); } catch { /* sem armazenamento: a encomenda dura até fechar a página */ }
  };
  // o que se escreve nos formulários e os recados entre páginas duram até fechar o separador
  const lembrar = (chave, v) => { try { sessionStorage.setItem(`${CHAVE}-${chave}`, JSON.stringify(v)); } catch { /* não se lembra */ } };
  const recordar = (chave) => { try { return JSON.parse(sessionStorage.getItem(`${CHAVE}-${chave}`)); } catch { return null; } };

  const modo = () => ($('#enc-entrega').checked ? 'entrega' : 'levantamento');
  const conta = () => HaFesta.contas({ itens, caixas, bolo: oBolo() }, modo(), EMENTA);

  /* ---------- Conta da festa ---------- */
  const campoPessoas = $('#calc-pessoas');
  const pessoasCalc = () => limitar(Math.round(Number(campoPessoas.value)) || 4, 4, 500);
  const modoCalc = () => $('#calc input[name="modo"]:checked').value;

  function repartir(grupo, lotes) {
    const lista = doGrupo(grupo);
    const patamares = [1, 2, 3, 4, 6, 10, 15, 20]; // lotes a partir dos quais entra mais uma variedade
    const n = Math.min(lista.length, patamares.filter((x) => lotes >= x).length);
    return Object.fromEntries(lista.slice(0, n).map((p, i) => [p.id, Math.floor(lotes / n) + (i < lotes % n ? 1 : 0)]));
  }

  // enche com a caixa maior e o que falta vai na mais pequena que chegue; levam todas um pouco de tudo
  function caixasPara(salgados) {
    const [maior] = CAIXAS;
    const falta = salgados % maior.salgados;
    const outra = falta && CAIXAS.filter((c) => c.salgados >= falta).pop();
    const quantas = { [maior.id]: Math.floor(salgados / maior.salgados) };
    if (outra) quantas[outra.id] = (quantas[outra.id] || 0) + 1;
    return Object.entries(quantas).filter(([, qtd]) => qtd).map(([tipo, qtd]) => completar({ tipo, qtd }, EMENTA));
  }

  function sugestao(pessoas, modo) {
    const lotes = (n) => Math.ceil(n / 25);
    const docinhos = lotes(pessoas * porPessoa('doces'));
    const doces = repartir('docinhos', docinhos);
    const escolha = { itens: doces, caixas: caixasPara(pessoas * porPessoa(modo)) };
    const salgados = escolha.caixas.reduce((s, c) => s + c.qtd * PRODUTO[c.tipo].salgados, 0);
    const total = HaFesta.contas(escolha, 'levantamento', EMENTA).produtos;
    return { escolha, salgados, docinhos: docinhos * 25, total, mesa: Object.keys({ ...repartir('salgados', lotes(salgados)), ...doces }) };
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
    contar(total, s.total, euroCerto);
    porMesa(s.mesa);
    clearTimeout(aviso);
    aviso = setTimeout(() => { $('#anuncio').textContent = `${s.salgados} salgados com molhos e ${s.docinhos} docinhos, cerca de ${euroCerto(s.total)}.`; }, 900);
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
    anterior = conta().total ? { itens, caixas } : null;
    ({ itens, caixas } = sugestao(pessoasCalc(), modoCalc()).escolha);
    atualizar();
    abrir(`Quantidades para ${pessoasCalc()} pessoas.`);
  });
  $('#enc-desfazer').addEventListener('click', () => {
    ({ itens, caixas } = anterior);
    anterior = null;
    $('#enc-aviso').hidden = true;
    atualizar();
    $('#enc-fechar').focus();
  });

  /* ---------- Quantidades ---------- */
  const anunciar = (nome, quantos) => { $('#anuncio').textContent = `${nome}: ${quantos}. Produtos: ${euro(conta().produtos)}.`; };

  function mudar(id, passo) {
    const p = PRODUTO[id];
    const { [id]: havia = 0, ...outros } = itens;
    const lotes = limitar(havia + passo, 0, MAX_LOTES);
    itens = lotes ? { ...outros, [id]: lotes } : outros;
    atualizar();
    anunciar(p.nome, lotes * p.lote);
  }

  // a animação leva para a encomenda o que se acabou de juntar
  const juntou = (detail) => document.dispatchEvent(new CustomEvent('encomenda:juntou', { detail }));

  PRODUTOS.filter((p) => p.grupo !== 'caixas').forEach((p) => {
    const juntar = $('.qtd-juntar', p.el);
    const foto = $('.prato-foto', p.el);
    const somar = () => { mudar(p.id, 1); juntou({ id: p.id, de: foto.getBoundingClientRect() }); };
    juntar.addEventListener('click', () => { somar(); $('.qtd-mais', p.el).focus({ preventScroll: true }); });
    $('.qtd-mais', p.el).addEventListener('click', somar);
    $('.qtd-menos', p.el).addEventListener('click', () => { mudar(p.id, -1); if (!itens[p.id]) juntar.focus({ preventScroll: true }); });
    $('.qtd', p.el).addEventListener('click', () => { foto.classList.remove('toque'); void foto.offsetWidth; foto.classList.add('toque'); });
  });

  /* ---------- Caixas ---------- */
  const montar = HaFesta.montador(EMENTA);
  $('#caixas-sabores').textContent = seguidos(EMENTA.sabores.map((s) => minuscula(s.nome)));

  // põe a caixa na linha i, ou junta-a a outra que leve exatamente o mesmo; devolve a linha onde ficou
  const receita = (c) => JSON.stringify([c.tipo, EMENTA.sabores.map(({ id }) => c.salgados[id]), doGrupo('molhos').map(({ id }) => c.molhos[id])]);
  function porCaixa(caixa, i) {
    const igual = caixas.findIndex((c, j) => j !== i && receita(c) === receita(caixa));
    if (igual < 0) caixas = [...caixas.slice(0, i), caixa, ...caixas.slice(i + 1)];
    else caixas = caixas.map((c, j) => (j === igual ? { ...c, qtd: limitar(c.qtd + caixa.qtd, 1, MAX_LOTES) } : c)).filter((_, j) => j !== i);
    atualizar();
    return caixas.findIndex((c) => receita(c) === receita(caixa));
  }

  CAIXAS.forEach((p) => $(`#${p.id}-montar`).addEventListener('click', () => {
    if (caixas.length >= MAX_CAIXAS) {
      anterior = null;
      abrir(`A encomenda já tem ${MAX_CAIXAS} caixas diferentes. Para mais, fale connosco pelo WhatsApp.`);
      return;
    }
    montar({
      caixa: p,
      acabar: (feita, de) => {
        porCaixa({ ...feita, qtd: 1 }, caixas.length);
        anunciar(p.nome, naEncomenda(p.id));
        juntou({ sabores: Object.keys(feita.salgados), de });
      },
    });
  }));

  function mudarCaixa(i) {
    montar({
      caixa: PRODUTO[caixas[i].tipo],
      havia: caixas[i],
      acabar: (feita) => $(`#caixa-${porCaixa({ ...feita, qtd: caixas[i].qtd }, i)}-mudar`).focus(),
    });
  }

  function maisCaixas(i, passo) {
    const { tipo, qtd } = caixas[i];
    const quantas = limitar(qtd + passo, 0, MAX_LOTES);
    caixas = caixas.map((c, j) => (j === i ? { ...c, qtd: quantas } : c)).filter((c) => c.qtd);
    atualizar();
    anunciar(PRODUTO[tipo].nome, quantas);
  }

  const naEncomenda = (tipo) => caixas.filter((c) => c.tipo === tipo).reduce((s, c) => s + c.qtd, 0);

  /* ---------- Bolo ----------
     O formulário é o próprio bolo: depois de estar na encomenda, o que se muda nele muda-se nela. */
  const BOLO = EMENTA.bolo;
  let kg = 2;
  let comBolo = false;
  const oBolo = () => (comBolo ? { kg, sabor: valor('#bolo-sabor'), tema: valor('#bolo-tema').replace(/\s+/g, ' ') } : null);
  const temSabor = () => /\p{L}/u.test(valor('#bolo-sabor'));

  function desenharBolo() {
    const [de, ate] = $('[data-regra="pp-bolo"]').textContent.match(/\d+/g).map((n) => Math.round(n * kg));
    $('#bolo-kg').textContent = peso(kg);
    $('#bolo-preco').textContent = euro(kg * BOLO.preco);
    $('#bolo-chega').textContent = `Chega para ${de} a ${ate} pessoas.${kg === BOLO.max ? ' Para um bolo maior, fale connosco.' : ''}`;
    $('#bolo-menos').disabled = kg === BOLO.min;
    $('#bolo-mais').disabled = kg === BOLO.max;
    $('#bolo-juntar').textContent = comBolo ? 'Ver encomenda' : 'Juntar à encomenda';
    $('#bolo-tirar').hidden = !comBolo;
    OPCOES.forEach((o) => o.botao.setAttribute('aria-pressed', String(o === escolhido())));
  }

  function erroBolo(texto) {
    $('#erro-bolo').textContent = texto;
    if (texto) $('#bolo-sabor').setAttribute('aria-invalid', 'true'); else $('#bolo-sabor').removeAttribute('aria-invalid');
  }

  // os bolos da fotografia: tocar num mostra-o e escreve o sabor, se a pessoa não tiver escrito outro
  const OPCOES = $$('.bolo-opcao').map((botao) => ({ botao, sabor: botao.textContent.trim() }));
  const escolhido = () => OPCOES.find((o) => o.sabor === valor('#bolo-sabor'));

  function mostrarBolo({ botao }) {
    OPCOES.forEach((o) => { if (o.botao === botao) botao.setAttribute('aria-current', 'true'); else o.botao.removeAttribute('aria-current'); });
    const lista = botao.parentElement;
    lista.scrollTo({ left: botao.offsetLeft - (lista.clientWidth - botao.offsetWidth) / 2, behavior: calmo.matches ? 'auto' : 'smooth' });
    // com animações, é a animacao.js que troca o bolo no prato
    if (!document.dispatchEvent(new CustomEvent('bolo:mostrar', { cancelable: true, detail: botao }))) return;
    const foto = $('.bolo-foto .cena-final');
    const vestir = (img) => Object.assign(img, { sizes: foto.sizes, srcset: foto.srcset.replace(/bolo[a-z-]*(?=-\d)/g, botao.dataset.bolo), src: `img/${botao.dataset.bolo}-720.webp`, alt: botao.dataset.alt });
    if (foto.closest('.cena').dataset.cena === botao.dataset.bolo) return;
    foto.closest('.cena').dataset.cena = botao.dataset.bolo;
    if (!foto.naturalWidth) { vestir(foto); return; } // ainda não se via nenhuma
    // só troca depois de a nova estar carregada, e se entretanto não se pediu outra
    vestir(new Image()).decode().catch(() => {}).then(() => { if (botao.hasAttribute('aria-current')) vestir(foto); });
  }

  function escolherBolo(opcao) {
    mostrarBolo(opcao);
    if (valor('#bolo-sabor') && !escolhido()) return;
    $('#bolo-sabor').value = opcao.sabor;
    erroBolo('');
    mudouBolo();
    $('#anuncio').textContent = `Sabor do bolo: ${opcao.sabor}.`;
  }

  function mudouBolo() {
    lembrar('bolo', { kg, sabor: valor('#bolo-sabor'), tema: valor('#bolo-tema') });
    atualizar();
  }

  function pesar(passo) {
    kg = limitar(kg + passo * BOLO.passo, BOLO.min, BOLO.max);
    mudouBolo();
    if (comBolo) anunciar('Bolo', peso(kg));
  }

  function tirarBolo() {
    comBolo = false;
    erroBolo('');
    atualizar();
    anunciar('Bolo', 'nenhum');
  }

  if (BOLO) {
    OPCOES.forEach((o) => o.botao.addEventListener('click', () => escolherBolo(o)));
    document.addEventListener('bolo:passar', () => { // a vez do seguinte, sem mexer no sabor
      const agora = OPCOES.findIndex((o) => o.botao.hasAttribute('aria-current'));
      mostrarBolo(OPCOES[(agora + 1) % OPCOES.length]);
    });
    const [menos, mais] = [$('#bolo-menos'), $('#bolo-mais')];
    menos.addEventListener('click', () => { pesar(-1); if (menos.disabled) mais.focus(); });
    mais.addEventListener('click', () => { pesar(1); if (mais.disabled) menos.focus(); });
    $('#bolo-form').addEventListener('input', () => { erroBolo(comBolo && !temSabor() ? 'Diga-nos o sabor do bolo.' : ''); mudouBolo(); });
    $('#bolo-form').addEventListener('submit', (e) => {
      e.preventDefault();
      if (comBolo) { abrir(); return; }
      if (!temSabor()) { erroBolo('Diga-nos o sabor do bolo.'); $('#bolo-sabor').focus(); return; }
      comBolo = true;
      mudouBolo();
      anunciar('Bolo', peso(kg));
      juntou({ id: 'bolo' });
    });
    $('#bolo-tirar').addEventListener('click', () => { tirarBolo(); $('#bolo-juntar').focus(); });
  }

  /* ---------- Linhas da encomenda ---------- */
  // fotografia, nome, preço e − 25 +
  function fazerLinha({ id, nome, total }, foto, quantos, lote, mudar) {
    const li = document.createElement('li');
    li.className = 'linha';
    li.id = id;
    li.innerHTML = `<img src="${foto}" width="62" height="62" alt=""><span class="linha-nome"></span><span class="linha-preco"></span>
      <div class="qtd-passos" role="group"><button type="button" id="${id}-menos" aria-label="Tirar ${lote}">−</button><output class="qtd-num">${quantos}</output><button type="button" id="${id}-mais" aria-label="Juntar mais ${lote}">+</button></div>`;
    $('.linha-nome', li).textContent = nome;
    $('.linha-preco', li).textContent = euro(total);
    $('.qtd-passos', li).setAttribute('aria-label', `Quantidade de ${nome}`);
    $$('.qtd-passos button', li).forEach((b, i) => b.addEventListener('click', () => {
      mudar(i ? 1 : -1);
      [document.getElementById(b.id), $('#enc-linhas button'), $('#enc-fechar')].find(Boolean).focus();
    }));
    return li;
  }

  // por baixo do nome: o que leva, e um botão para o mudar
  function comConteudo(li, l, texto, aoCarregar) {
    const mudar = Object.assign(document.createElement('button'), { type: 'button', id: `${li.id}-mudar`, className: 'botao-texto', textContent: texto });
    mudar.addEventListener('click', aoCarregar);
    const dentro = document.createElement('div');
    dentro.className = 'linha-dentro';
    dentro.append(...conteudo(l).map((frase) => Object.assign(document.createElement('p'), { textContent: frase })), mudar);
    li.append(dentro);
    return li;
  }

  const linhaDaCaixa = (l, i) => comConteudo(
    fazerLinha({ ...l, id: `caixa-${i}` }, PRODUTO[l.id].foto, l.qtd, 1, (passo) => maisCaixas(i, passo)),
    l, 'Mudar o que leva', () => mudarCaixa(i),
  );

  function linhaDoBolo(l) {
    const minimo = kg === BOLO.min; // daqui para baixo não há bolo
    const li = fazerLinha({ ...l, nome: 'Bolo', id: 'linha-bolo' }, `img/${(escolhido() || OPCOES[0]).botao.dataset.bolo}-mini.webp`, peso(kg), peso(BOLO.passo), (passo) => (minimo && passo < 0 ? tirarBolo() : pesar(passo)));
    if (minimo) $('#linha-bolo-menos', li).setAttribute('aria-label', 'Tirar o bolo');
    return comConteudo(li, l, 'Mudar o bolo', () => {
      fechar();
      $('#bolo-form').scrollIntoView({ block: 'center' });
      $('#bolo-sabor').focus({ preventScroll: true });
    });
  }

  function atualizar() {
    const { linhas: ls, produtos: soma } = conta();
    PRODUTOS.forEach((p) => {
      if (p.grupo === 'caixas') {
        const n = naEncomenda(p.id);
        $(`#${p.id}-nota`).textContent = n ? `${n} na encomenda` : 'a caixa';
        $(`#${p.id}-montar`).textContent = n ? 'Montar outra' : 'Montar caixa';
        return;
      }
      p.el.classList.toggle('tem', Boolean(itens[p.id]));
      $('.qtd-num', p.el).textContent = (itens[p.id] || 0) * p.lote;
    });
    $('#abrir-encomenda').hidden = !ls.length;
    document.body.classList.toggle('com-encomenda', ls.length > 0);
    contar($('#pilula-total'), soma, euro);
    $('#enc-linhas').replaceChildren(...ls.map((l, i) => { // as caixas vêm primeiro, pela mesma ordem
      if (i < caixas.length) return linhaDaCaixa(l, i);
      if (l.id === 'bolo') return linhaDoBolo(l);
      const p = PRODUTO[l.id];
      return fazerLinha({ ...l, id: `linha-${p.id}` }, p.foto, l.qtd, p.lote, (passo) => mudar(p.id, passo));
    }));
    if (BOLO) desenharBolo();
    $('#enc-vazio').hidden = ls.length > 0;
    $('#enc-dados').hidden = !ls.length;
    $('#enc-fundo').hidden = !ls.length;
    atualizarConta();
    guardar();
  }

  function atualizarConta() {
    const c = conta();
    const entrega = modo() === 'entrega';
    $('#campo-localidade').hidden = $('#campo-morada').hidden = !entrega;
    $('#enc-soma').textContent = `Produtos ${euro(c.produtos)}${!entrega ? ', levanta na loja' : c.entrega ? ` + entrega ${euro(c.entrega)}` : ', entrega grátis'}`;
    if (!$('#enc-pagar').disabled) $('#enc-pagar').textContent = `Pagar ${euro(c.total)}`;
    if (caixas.length || c.produtos >= EMENTA.regras.minimo) $('#erro-geral').textContent = '';
    $('#enc-whatsapp').href = `${EMENTA.whatsapp}?text=${encodeURIComponent(mensagem())}`;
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

  /* ---------- Dados de quem encomenda ---------- */
  const CAMPOS = ['nome', 'telefone', 'dia', 'hora', 'localidade', 'morada', 'notas'];
  const campo = (nome) => $(`#enc-${nome}`);
  const dados = () => ({ ...Object.fromEntries(CAMPOS.map((c) => [c, campo(c).value])), modo: modo(), itens, caixas, bolo: oBolo() });

  if (EMENTA.localidades.length === 1) { // só há uma: vem escolhida
    campo('localidade').replaceChildren();
    $('#ajuda-localidade span').textContent = `Só entregamos em ${EMENTA.localidades[0]}. Mora noutro sítio?`;
  }
  campo('localidade').append(...EMENTA.localidades.map((l) => new Option(l, l)));
  campo('dia').min = HaFesta.primeiroDia(EMENTA);
  campo('dia').max = HaFesta.ultimoDia();

  // só as horas em que ainda dá tempo, no dia escolhido; sem dia, todas as do horário
  const todasAsHoras = HaFesta.horasDoDia(HaFesta.primeiroDia(EMENTA, Date.now() + 864e5 * 7), EMENTA);
  function encherHoras() {
    const antes = campo('hora').value;
    const horas = campo('dia').value ? HaFesta.horasDoDia(campo('dia').value, EMENTA) : todasAsHoras;
    campo('hora').replaceChildren(new Option('Escolha', ''), ...horas.map((h) => new Option(textoHora(h), h)));
    campo('hora').value = horas.includes(antes) ? antes : '';
  }

  function erro(nome, texto) {
    $(`#erro-${nome}`).textContent = texto;
    if (texto) campo(nome).setAttribute('aria-invalid', 'true'); else campo(nome).removeAttribute('aria-invalid');
  }
  function mostrarErros(erros) {
    CAMPOS.forEach((c) => erro(c, erros[c] || ''));
    $('#erro-geral').textContent = erros.minimo || erros.itens || erros.bolo || '';
    const primeiro = CAMPOS.find((c) => erros[c]);
    if (primeiro) campo(primeiro).focus();
    return Object.keys(erros).length > 0;
  }

  $('#enc-form').addEventListener('input', (e) => {
    const nome = e.target.name;
    if (nome === 'dia') {
      encherHoras();
      const { dia } = HaFesta.validar(dados(), EMENTA).erros;
      erro('dia', (e.target.value && dia) || '');
    } else if (CAMPOS.includes(nome) && e.target.value) erro(nome, '');
    if (nome === 'modo') { erro('localidade', ''); erro('morada', ''); }
    atualizarConta();
    lembrar('dados', { ...dados(), itens: undefined, caixas: undefined, bolo: undefined });
  });

  /* ---------- Pagar ---------- */
  function aPagar(sim) {
    $('#enc-pagar').disabled = sim;
    if (sim) $('#enc-pagar').textContent = 'A abrir o pagamento…';
    atualizarConta();
  }

  $('#enc-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if ($('#enc-pagar').disabled) return;
    const { erros, pedido } = HaFesta.validar(dados(), EMENTA);
    if (mostrarErros(erros)) return;
    aPagar(true);
    let falha = 'O pagamento não está disponível agora. Tente daqui a pouco ou envie a encomenda pelo WhatsApp.';
    try {
      const r = await fetch('/api/pagar', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...dados(), total: pedido.total, anterior: pendente }),
      });
      const resposta = await r.json().catch(() => ({}));
      if (r.ok && resposta.ir) {
        pendente = resposta.id;
        guardar();
        lembrar('recado', 'O pagamento não ficou feito. A encomenda continua aqui.'); // só se lê se voltar sem pagar
        location.assign(resposta.ir);
        return;
      }
      if (resposta.motivo === 'precos' || resposta.erros?.itens) { // esta página ficou aberta e a ementa já é outra
        lembrar('recado', 'A ementa mudou entretanto. Confirme a encomenda antes de pagar.');
        location.reload();
        return;
      }
      if (resposta.erros) { mostrarErros(resposta.erros); falha = $('#erro-geral').textContent; }
      if (r.status === 429) falha = 'Foram muitas tentativas seguidas. Espere um minuto e tente outra vez.';
    } catch {
      falha = 'Não conseguimos abrir o pagamento. Confirme a ligação à internet e tente outra vez.';
    }
    aPagar(false);
    $('#erro-geral').textContent = falha;
  });

  // ao voltar da página de pagamento: se ficou pago, mostra a confirmação; se não, a encomenda reabre
  async function verPendente() {
    const recado = recordar('recado');
    lembrar('recado', null);
    if (pendente) {
      const e = await fetch(`/api/encomenda?e=${pendente}`).then((r) => r.json()).catch(() => ({}));
      if (e.paga) { location.assign(`obrigado.html?e=${pendente}`); return; }
      if (e.motivo === 'nao-existe') { pendente = undefined; guardar(); }
    }
    if (recado && conta().total) abrir(recado);
    else if (location.hash === '#encomenda') abrir();
  }

  /* ---------- Mensagem para o WhatsApp ---------- */
  const valor = (id) => $(id).value.trim();

  function mensagem() {
    const d = dados();
    const c = conta();
    const m = ['Olá! Gostava de encomendar:', ''];
    c.linhas.forEach((l) => m.push(`• ${l.qtd} × ${l.nome}: ${euro(l.total)}`, ...conteudo(l).map((frase) => `   ${frase}`)));
    m.push('', `Produtos: ${euro(c.produtos)}`);
    if (d.modo === 'entrega') m.push(`Entrega: ${c.entrega ? euro(c.entrega) : 'grátis'}`);
    m.push(`Total: ${euro(c.total)}`, '', `Nome: ${d.nome.trim()}`, `Telefone: ${textoTelefone(HaFesta.telefone(d.telefone) || d.telefone)}`);
    if (d.dia) m.push(`Para: ${textoDia(d.dia)}${d.hora ? `, às ${textoHora(d.hora)}` : ''}`);
    m.push(d.modo === 'entrega' ? `Entregar em: ${d.morada.trim()}, ${d.localidade}` : 'Levanto na loja');
    if (d.notas.trim()) m.push(`Notas: ${d.notas.trim()}`);
    return m.join('\n').replace(/\u00a0/g, ' ');
  }
  $('#enc-whatsapp').addEventListener('click', (e) => { if (mostrarErros(HaFesta.validar(dados(), EMENTA).erros)) e.preventDefault(); });

  /* ---------- Arranque ---------- */
  function carregar() {
    const g = lerGuardado();
    itens = {};
    Object.entries(g.itens || {}).forEach(([id, q]) => { if (PRODUTO[id] && PRODUTO[id].grupo !== 'caixas' && q > 0) itens[id] = limitar(Math.round(q), 1, MAX_LOTES); });
    // se a ementa mudou desde a última visita, o que já não existe troca-se por um pouco de tudo
    caixas = [g.caixas].flat().filter((c) => CAIXAS.some((p) => p.id === c?.tipo)).slice(0, MAX_CAIXAS).map((c) => completar({ ...c, qtd: limitar(Math.round(c.qtd) || 1, 1, MAX_LOTES) }, EMENTA));
    if (BOLO) { // o da encomenda ou, se não houver, o que estava a ser escrito
      const b = Object(g.bolo || recordar('bolo'));
      const escrito = (v, maximo) => (typeof v === 'string' ? v.slice(0, maximo) : '');
      kg = limitar(Math.floor((Number(b.kg) || 2) / BOLO.passo) * BOLO.passo, BOLO.min, BOLO.max);
      $('#bolo-sabor').value = escrito(b.sabor, 100);
      $('#bolo-tema').value = escrito(b.tema, 200);
      comBolo = Boolean(g.bolo) && temSabor();
      mostrarBolo(escolhido() || OPCOES[0]);
    }
    pendente = g.pendente;
    if (g.pessoas) campoPessoas.value = limitar(Number(g.pessoas) || 20, 4, 500);
    if (g.modo === 'refeicao') $('#calc-refeicao').checked = true;
    fazerConta();
    atualizar();
  }

  const d = recordar('dados') || {};
  if (d.modo === 'levantamento') $('#enc-levantamento').checked = true;
  if (d.dia) campo('dia').value = d.dia;
  encherHoras();
  CAMPOS.forEach((c) => {
    if (!d[c]) return;
    const antes = campo(c).value;
    campo(c).value = d[c];
    if (!campo(c).value) campo(c).value = antes; // uma localidade que entretanto saiu da lista
  });
  carregar();
  verPendente();
  addEventListener('pageshow', (e) => { if (e.persisted) { aPagar(false); carregar(); verPendente(); } }); // o navegador guardou a página tal como estava
})();
