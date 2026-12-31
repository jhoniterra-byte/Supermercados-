/* Há Festa: conta da festa, encomenda, pagamento e mensagem para o WhatsApp.
   Os preços, as regras e os contactos leem-se do index.html; as contas e as verificações estão em regras.js. */
(() => {
  'use strict';

  const $ = (s, raiz = document) => raiz.querySelector(s);
  const $$ = (s, raiz = document) => [...raiz.querySelectorAll(s)];
  const { euro, textoDia, textoHora, textoTelefone, MAX_LOTES } = HaFesta;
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
  const MOLHOS = doGrupo('molhos');
  const porPessoa = (nome) => parseInt($(`[data-regra="pp-${nome}"]`).textContent, 10);

  /* ---------- Estado, guardado só neste aparelho ---------- */
  const CHAVE = 'ha-festa';
  let itens = {};
  let pendente; // encomenda que foi para pagamento e ainda não se sabe se ficou paga
  const lerGuardado = () => { try { return JSON.parse(localStorage.getItem(CHAVE)) || {}; } catch { return {}; } };
  const guardar = () => {
    try { localStorage.setItem(CHAVE, JSON.stringify({ itens, pendente, pessoas: pessoasCalc(), modo: modoCalc() })); } catch { /* sem armazenamento: a encomenda dura até fechar a página */ }
  };
  // o que se escreve nos formulários e os recados entre páginas duram até fechar o separador
  const lembrar = (chave, v) => { try { sessionStorage.setItem(`${CHAVE}-${chave}`, JSON.stringify(v)); } catch { /* não se lembra */ } };
  const recordar = (chave) => { try { return JSON.parse(sessionStorage.getItem(`${CHAVE}-${chave}`)); } catch { return null; } };

  const modo = () => ($('#enc-entrega').checked ? 'entrega' : 'levantamento');
  const conta = () => HaFesta.contas(itens, modo(), EMENTA);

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

  // enche com a caixa maior; o que falta vai na mais pequena que chegue
  function caixasPara(salgados) {
    const [maior] = CAIXAS;
    const escolha = { [maior.id]: Math.floor(salgados / maior.salgados) };
    const falta = salgados % maior.salgados;
    if (falta) {
      const { id } = CAIXAS.filter((c) => c.salgados >= falta).pop();
      escolha[id] = (escolha[id] || 0) + 1;
    }
    return escolha;
  }

  function sugestao(pessoas, modo) {
    const lotes = (n) => Math.ceil(n / 25);
    const caixas = caixasPara(pessoas * porPessoa(modo));
    const docinhos = lotes(pessoas * porPessoa('doces'));
    const doces = repartir('docinhos', docinhos);
    const escolha = { ...caixas, ...doces };
    const vezes = (campo) => Object.entries(escolha).reduce((s, [id, q]) => s + q * PRODUTO[id][campo], 0);
    const [salgados, total] = [vezes('salgados'), vezes('preco')];
    acertarMolhos(escolha, vezes('molhos'));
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
    const havia = Object.values(itens).some(Boolean);
    anterior = havia ? { ...itens } : null;
    itens = sugestao(pessoasCalc(), modoCalc()).escolha;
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
  // os molhos incluídos acompanham as caixas: entram pelos sabores com menos e saem pelos que têm mais
  function acertarMolhos(escolha, quantos) {
    const q = (m) => escolha[m.id] || 0;
    for (let i = 0; i < Math.abs(quantos); i += 1) {
      const m = MOLHOS.reduce((a, b) => (quantos > 0 ? (q(b) < q(a) ? b : a) : (q(b) >= q(a) ? b : a)));
      escolha[m.id] = limitar(q(m) + Math.sign(quantos), 0, MAX_LOTES);
    }
  }

  function mudar(id, passo) {
    const p = PRODUTO[id];
    const havia = itens[id] || 0;
    itens[id] = limitar(havia + passo, 0, MAX_LOTES);
    acertarMolhos(itens, (itens[id] - havia) * p.molhos);
    Object.keys(itens).forEach((i) => { if (!itens[i]) delete itens[i]; });
    atualizar();
    $('#anuncio').textContent = `${p.nome}: ${(itens[id] || 0) * p.lote}. Produtos: ${euro(conta().produtos)}.`;
  }

  PRODUTOS.forEach((p) => {
    const juntar = $('.qtd-juntar', p.el);
    const foto = $('.prato-foto', p.el);
    const somar = () => { mudar(p.id, 1); document.dispatchEvent(new CustomEvent('encomenda:juntou', { detail: { id: p.id, caixa: p.grupo === 'caixas', de: foto } })); };
    juntar.addEventListener('click', () => { somar(); $('.qtd-mais', p.el).focus({ preventScroll: true }); });
    $('.qtd-mais', p.el).addEventListener('click', somar);
    $('.qtd-menos', p.el).addEventListener('click', () => { mudar(p.id, -1); if (!itens[p.id]) juntar.focus({ preventScroll: true }); });
    $('.qtd', p.el).addEventListener('click', () => { foto.classList.remove('toque'); void foto.offsetWidth; foto.classList.add('toque'); });
  });

  // nome, preço e − 25 +
  function linhaHTML(p, foto) {
    const li = document.createElement('li');
    li.className = 'linha';
    li.innerHTML = `${foto ? `<img src="${foto}" width="62" height="62" alt="">` : ''}<span class="linha-nome"></span><span class="linha-preco"></span>
      <div class="qtd-passos" role="group"><button type="button" data-passo="-1">−</button><output class="qtd-num">${(itens[p.id] || 0) * p.lote}</output><button type="button" data-passo="1">+</button></div>`;
    $('.linha-nome', li).textContent = p.nome;
    $('.qtd-passos', li).setAttribute('aria-label', `Quantidade de ${p.nome}`);
    $$('button', li).forEach((b) => {
      const passo = Number(b.dataset.passo);
      b.id = `linha-${p.id}-${passo > 0 ? 'mais' : 'menos'}`;
      b.setAttribute('aria-label', passo > 0 ? `Juntar mais ${p.lote}` : `Tirar ${p.lote}`);
      b.setAttribute('aria-disabled', String(passo < 0 && !itens[p.id]));
      b.addEventListener('click', () => {
        mudar(p.id, passo);
        [document.getElementById(b.id), $('#enc-linhas button'), $('#enc-fechar')].find((x) => x?.getClientRects().length).focus();
      });
    });
    return li;
  }

  // na encomenda, os molhos aparecem todos juntos para se poderem trocar os sabores
  function atualizarMolhos({ linhas, incluidos, porEscolher }) {
    const pedidos = linhas.filter((l) => PRODUTO[l.id]?.grupo === 'molhos');
    const extra = pedidos.reduce((s, l) => s + l.qtd, 0) + porEscolher - incluidos;
    const valor = euro(pedidos.reduce((s, l) => s + l.total, 0));
    const caixas = CAIXAS.reduce((s, c) => s + (itens[c.id] || 0), 0);
    let nota = `${extra === 1 ? '1 molho' : `${extra} molhos`}: ${valor}.`;
    if (incluidos) {
      nota = `${incluidos} ${incluidos === 1 ? 'incluído' : 'incluídos'} ${caixas === 1 ? 'na caixa' : 'nas caixas'}`;
      if (extra) nota += ` e ${extra} a mais: ${valor}.`;
      else if (porEscolher) nota += `. Falta escolher ${porEscolher}: se não escolher, ${porEscolher === 1 ? 'vai' : 'vão'} à nossa escolha.`;
      else nota += '. Troque os sabores como quiser.';
    }
    $('#enc-molhos').hidden = !incluidos && !pedidos.length;
    $('#enc-molhos-nota').textContent = nota;
    $('#enc-molhos-lista').replaceChildren(...MOLHOS.map((m) => linhaHTML(m)));
  }

  function atualizar() {
    const c = conta();
    const { linhas: ls, produtos: soma } = c;
    PRODUTOS.forEach((p) => {
      p.el.classList.toggle('tem', Boolean(itens[p.id]));
      $('.qtd-num', p.el).textContent = (itens[p.id] || 0) * p.lote;
    });
    $('#abrir-encomenda').hidden = !ls.length;
    document.body.classList.toggle('com-encomenda', ls.length > 0);
    contar($('#pilula-total'), soma, euro);
    $('#enc-linhas').replaceChildren(...ls.filter(({ id }) => PRODUTO[id] && PRODUTO[id].grupo !== 'molhos').map((l) => {
      const p = PRODUTO[l.id];
      const li = linhaHTML(p, p.foto);
      $('.linha-preco', li).textContent = euro(l.total) + (p.salgados ? ` por ${l.qtd * p.salgados} salgados` : '');
      return li;
    }));
    atualizarMolhos(c);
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
    if (c.produtos >= EMENTA.regras.minimo) $('#erro-geral').textContent = '';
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
  const dados = () => ({ ...Object.fromEntries(CAMPOS.map((c) => [c, campo(c).value])), modo: modo(), itens });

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
    $('#erro-geral').textContent = erros.minimo || erros.itens || '';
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
    lembrar('dados', { ...dados(), itens: undefined });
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
      if (resposta.motivo === 'precos') {
        lembrar('recado', 'Os preços mudaram entretanto. Confirme o total antes de pagar.');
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
    c.linhas.forEach((l) => m.push(`• ${l.qtd} × ${l.nome}: ${l.total ? euro(l.total) : 'incluído'}`));
    m.push('', `Produtos: ${euro(c.produtos)}`);
    if (d.modo === 'entrega') m.push(`Entrega: ${c.entrega ? euro(c.entrega) : 'grátis'}`);
    m.push(`Total: ${euro(c.total)}`, '', `Nome: ${d.nome.trim()}`, `Telefone: ${textoTelefone(HaFesta.telefone(d.telefone) || d.telefone)}`);
    if (d.dia) m.push(`Para: ${textoDia(d.dia)}${d.hora ? `, às ${textoHora(d.hora)}` : ''}`);
    m.push(d.modo === 'entrega' ? `Entregar em: ${d.morada.trim()}, ${d.localidade}` : 'Levanto na loja');
    if (d.notas.trim()) m.push(`Notas: ${d.notas.trim()}`);
    return m.join('\n').replace(/\u00a0/g, ' ');
  }
  $('#enc-whatsapp').addEventListener('click', (e) => { if (mostrarErros(HaFesta.validar(dados(), EMENTA).erros)) e.preventDefault(); });

  // o pedido do bolo segue por uma ligação para o WhatsApp, por isso o Enter tem de ser tratado à parte
  function enviarComEnter(form, ligacao) {
    form.addEventListener('submit', (e) => e.preventDefault());
    form.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing || !e.target.matches('input')) return;
      e.preventDefault();
      ligacao.click();
    });
  }

  /* ---------- Bolo ---------- */
  function pedidoBolo() {
    const m = ['Olá! Gostava de saber o preço de um bolo de festa.'];
    if (valor('#bolo-pessoas')) m.push(`Pessoas: ${valor('#bolo-pessoas')}`);
    if (valor('#bolo-sabor')) m.push(`Sabor: ${valor('#bolo-sabor')}`);
    if (valor('#bolo-tema')) m.push(`Tema ou frase: ${valor('#bolo-tema')}`);
    $('#bolo-enviar').href = `${EMENTA.whatsapp}?text=${encodeURIComponent(m.join('\n'))}`;
  }
  $('#bolo-form').addEventListener('input', () => { pedidoBolo(); lembrar('bolo', Object.fromEntries(new FormData($('#bolo-form')))); });
  enviarComEnter($('#bolo-form'), $('#bolo-enviar'));

  /* ---------- Arranque ---------- */
  function carregar() {
    const g = lerGuardado();
    itens = {};
    Object.entries(g.itens || {}).forEach(([id, q]) => { if (PRODUTO[id] && q > 0) itens[id] = limitar(Math.round(q), 1, MAX_LOTES); });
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
  CAMPOS.forEach((c) => { if (d[c]) campo(c).value = d[c]; });
  Object.entries(recordar('bolo') || {}).forEach(([nome, v]) => { $(`#bolo-${nome}`).value = v; });
  pedidoBolo();
  carregar();
  verPendente();
  addEventListener('pageshow', (e) => { if (e.persisted) { aPagar(false); carregar(); verPendente(); } }); // o navegador guardou a página tal como estava
})();
