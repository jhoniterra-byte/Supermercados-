/* Há Festa: página do negócio, com as encomendas pagas. */
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const { euro, conteudo, textoDia, textoHora, textoTelefone } = HaFesta;
  const MINUTO = 60e3;
  let mostrado = ''; // o que está no ecrã, para só redesenhar quando muda

  // o que os clientes escrevem entra sempre como texto, nunca como HTML
  function el(nome, atributos, ...filhos) {
    const e = Object.assign(document.createElement(nome), atributos);
    e.append(...filhos.filter(Boolean));
    return e;
  }

  async function pedir(corpo) {
    const r = await fetch('/api/encomendas', corpo && {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(corpo),
    });
    return { estado: r.status, ...await r.json() };
  }

  /* ---------- Desenhar ---------- */
  const botao = (texto, aoCarregar, classe = 'botao') => el('button', { type: 'button', className: classe, textContent: texto, onclick: aoCarregar });

  // guardar demora um ou dois segundos: o botão di-lo logo e não aceita outro toque
  async function mudar(acao, e, dito, { currentTarget: b }) {
    const botoes = [...b.parentElement.children];
    const antes = b.textContent;
    botoes.forEach((x) => { x.disabled = true; });
    b.textContent = 'Um momento…';
    let r;
    try { r = await pedir({ acao, id: e.id }); } catch { r = {}; }
    await carregar();
    botoes.forEach((x) => { x.disabled = false; });
    b.textContent = antes;
    if (r.estado === 401) return;
    $('aviso').textContent = r.estado === 200 ? dito : 'Não ficou feito. Veja como está a encomenda e tente outra vez.';
    $('aviso').focus();
  }

  function apagar(e) {
    const b = botao('Apagar', (toque) => {
      if (b.dataset.certo) { mudar('apagar', e, `A encomenda de ${e.nome} foi apagada.`, toque); return; }
      b.dataset.certo = 'sim';
      b.textContent = 'Carregue outra vez para apagar';
    }, 'botao-texto');
    return b;
  }

  function ficha(e) {
    const concluida = e.estado === 'concluida';
    return el('article', { className: 'pedido' },
      el('p', { className: 'pedido-hora', textContent: textoHora(e.hora) }),
      el('div', {},
        el('h3', { textContent: e.nome }),
        el('p', { className: 'pedido-contacto' },
          el('a', { href: `tel:${e.telefone}`, textContent: textoTelefone(e.telefone) }),
          el('a', { href: `https://wa.me/${e.telefone.slice(1)}`, target: '_blank', rel: 'noopener', textContent: 'WhatsApp' })),
        el('ul', {}, ...e.linhas.map((l) => el('li', {}, `${l.qtd} × ${l.nome}`, ...conteudo(l).map((frase) => el('p', { textContent: frase }))))),
        e.notas && el('p', { className: 'pedido-notas', textContent: e.notas }),
        el('p', { className: 'pedido-onde', textContent: e.modo === 'entrega' ? `Entregar em ${e.morada}, ${e.localidade}` : 'Levanta na loja' }),
        el('p', { className: 'pedido-conta' }, `Pagou ${euro(e.total)}. Encomenda `, el('span', { className: 'inteiro', textContent: e.codigo }), `${e.recibo ? `, pagamento ${e.recibo} na SumUp` : ''}.`),
        el('div', { className: 'pedido-botoes' },
          !concluida && botao('Concluir', (toque) => mudar('concluir', e, `A encomenda de ${e.nome} passou para as concluídas.`, toque)),
          concluida && botao('Voltar a pôr por entregar', (toque) => mudar('repor', e, `A encomenda de ${e.nome} voltou às que estão por entregar.`, toque), 'botao-texto'),
          concluida && apagar(e))));
  }

  function porDias(encomendas) {
    const hoje = (mais) => new Date(Date.now() + mais * 1440 * MINUTO).toLocaleDateString('sv-SE', { timeZone: 'Europe/Lisbon' });
    const titulo = (dia) => {
      const t = textoDia(dia);
      return dia === hoje(0) ? `Hoje, ${t}` : dia === hoje(1) ? `Amanhã, ${t}` : t[0].toUpperCase() + t.slice(1);
    };
    const dias = [...new Set(encomendas.map((e) => e.dia))];
    return dias.map((dia) => el('section', {}, el('h2', { className: 'livro-dia', textContent: titulo(dia) }), ...encomendas.filter((e) => e.dia === dia).map(ficha)));
  }

  function desenhar(encomendas) {
    const quando = (e) => e.dia + e.hora;
    const ordem = encomendas.sort((a, b) => (quando(a) < quando(b) ? -1 : 1));
    const porEntregar = ordem.filter((e) => e.estado === 'paga');
    const concluidas = ordem.filter((e) => e.estado === 'concluida').reverse();
    $('por-entregar').replaceChildren(...porDias(porEntregar));
    $('concluidas-lista').replaceChildren(...porDias(concluidas));
    $('concluidas-titulo').textContent = `Concluídas (${concluidas.length})`;
    $('concluidas').hidden = !concluidas.length;
    $('aviso').textContent = !porEntregar.length ? 'Não há encomendas por entregar. As novas aparecem aqui assim que forem pagas.'
      : porEntregar.length === 1 ? 'Há 1 encomenda por entregar.' : `Há ${porEntregar.length} encomendas por entregar.`;
  }

  /* ---------- Entrar, atualizar e sair ---------- */
  function pedirPalavra() {
    mostrado = '';
    $('por-entregar').replaceChildren();
    $('concluidas-lista').replaceChildren();
    $('concluidas').hidden = $('sair').hidden = true;
    $('aviso').textContent = '';
    if (!$('entrada').hidden) return;
    $('entrada').hidden = false;
    $('palavra').focus();
  }

  async function carregar() {
    let r;
    try { r = await pedir(); } catch { r = {}; }
    if (r.estado === 401) { pedirPalavra(); return; }
    if (r.estado === 200) {
      $('entrada').hidden = true;
      $('sair').hidden = false;
      const novo = JSON.stringify(r.encomendas);
      if (novo !== mostrado) desenhar(r.encomendas);
      mostrado = novo;
      return;
    }
    mostrado = '';
    $('aviso').textContent = r.motivo === 'sem-palavra-passe'
      ? 'Falta escolher a palavra-passe desta página: chama-se PALAVRA_PASSE, nas definições do site na Netlify, e tem de ter pelo menos 10 letras.'
      : 'Não consegui atualizar a lista. Confirme a ligação à internet: volto a tentar daqui a pouco.';
  }

  $('entrada').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('erro-entrada').textContent = '';
    let r;
    try { r = await pedir({ acao: 'entrar', palavra: $('palavra').value }); } catch { r = {}; }
    if (r.estado === 200) { $('palavra').value = ''; await carregar(); $('aviso').focus(); return; }
    $('erro-entrada').textContent = r.estado === 401 ? 'A palavra-passe não está certa.'
      : r.estado === 429 ? 'Foram muitas tentativas seguidas. Espere um minuto.' : 'Não consegui entrar. Confirme a ligação à internet.';
  });

  $('sair').addEventListener('click', async () => {
    try { await pedir({ acao: 'sair' }); } catch { /* sem ligação continua dentro */ }
    carregar();
  });

  carregar();
  // de dois em dois minutos, e quando se volta à página
  const seVisivel = () => { if (!document.hidden && $('entrada').hidden) carregar(); };
  setInterval(seVisivel, 2 * MINUTO);
  document.addEventListener('visibilitychange', seVisivel);
})();
