/* Há Festa: confirmação da encomenda, depois de o cliente voltar da página de pagamento. */
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const { euro, conteudo, textoDia, textoHora, textoTelefone } = HaFesta;
  const id = new URLSearchParams(location.search).get('e') || '';
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));

  const pedir = () => fetch(`/api/encomenda?e=${encodeURIComponent(id)}`).then((r) => r.json()).catch(() => ({}));

  // números para ditar ao telefone: não se partem em duas linhas
  function inteiro(texto) {
    const s = document.createElement('span');
    s.className = 'inteiro';
    s.textContent = texto;
    return s;
  }

  function dizer(titulo, ...nota) {
    $('titulo').textContent = titulo;
    $('nota').replaceChildren(...nota);
    document.title = `${titulo.replace(/[.…]$/, '')} | Há Festa`;
  }

  function botao(texto, href, classe = 'botao') {
    const a = document.createElement('a');
    a.className = classe;
    a.textContent = texto;
    a.href = href;
    if (/^https:/.test(href)) { a.target = '_blank'; a.rel = 'noopener'; }
    $('botoes').append(a);
    $('botoes').hidden = false;
  }

  function linha(nome, ...valores) {
    const div = document.createElement('div');
    const dt = document.createElement('dt');
    dt.textContent = nome;
    div.append(dt, ...valores.map((v) => { const dd = document.createElement('dd'); dd.append(...[v].flat()); return dd; }));
    $('dados').append(div);
    $('dados').hidden = false;
  }

  // a encomenda paga sai do carrinho deste aparelho
  function esvaziar() {
    try {
      const g = JSON.parse(localStorage.getItem('ha-festa-2')) || {};
      if (g.pendente === id) localStorage.setItem('ha-festa-2', JSON.stringify({ ...g, itens: {}, caixas: [], bolo: undefined, pendente: undefined }));
      sessionStorage.removeItem('ha-festa-2-recado');
      sessionStorage.removeItem('ha-festa-2-bolo');
    } catch { /* sem armazenamento não há carrinho para esvaziar */ }
  }

  // "1 × Box Amigos" e, por baixo, o que leva dentro
  const oQueLeva = (l) => [`${l.qtd} × ${l.nome}`, ...conteudo(l).map((frase) => Object.assign(document.createElement('p'), { textContent: frase }))];

  const conversa = (e) => `${e.whatsapp}?text=${encodeURIComponent(`Olá! É sobre a encomenda ${e.codigo}, em nome de ${e.nome}.`)}`;

  const voltarAPagar = () => botao('Voltar à encomenda', 'index.html#encomenda');

  // quem saiu da página de pagamento sem pagar não tem de esperar pelo banco
  function talvezTenhaSaido() {
    $('nota').textContent = 'Costuma demorar poucos segundos. Se saiu sem pagar, pode voltar já à encomenda.';
    voltarAPagar();
  }

  function paga(e) {
    esvaziar();
    dizer('Está encomendado.', `Recebemos o pagamento de ${euro(e.total)}. O número da encomenda é `, inteiro(e.codigo), '. Guarde esta página como comprovativo.');
    const dia = textoDia(e.dia);
    linha('Quando', `${dia[0].toUpperCase()}${dia.slice(1)}, às ${textoHora(e.hora)}`);
    if (e.modo === 'entrega') linha('Entregamos em', `${e.morada}, ${e.localidade}`); else linha('Levanta em', e.loja);
    linha('Em nome de', [`${e.nome}, `, inteiro(textoTelefone(e.telefone))]);
    linha('Encomendou', ...e.linhas.map(oQueLeva));
    botao('Falar connosco no WhatsApp', conversa(e));
    botao('Voltar ao site', 'index.html', 'botao-texto');
  }

  function porPagar(e) {
    dizer('O pagamento não ficou feito.', 'A encomenda continua guardada: pode voltar e pagar. Se o seu banco já mostra a cobrança, não pague outra vez e fale connosco.');
    if (!$('botoes').children.length) voltarAPagar();
    botao('Falar connosco no WhatsApp', conversa(e), 'botao-texto');
  }

  (async () => {
    let e = await pedir();
    for (let vez = 0; vez < 8 && !e.paga && e.motivo !== 'nao-existe'; vez++) { // o banco pode demorar uns segundos a confirmar
      if (vez === 1 && e.codigo) talvezTenhaSaido();
      await espera(2000);
      e = await pedir();
    }
    if (e.paga || !e.codigo) { // o botão de voltar à encomenda já não serve
      $('botoes').replaceChildren();
      $('botoes').hidden = true;
    }
    if (e.paga) paga(e);
    else if (e.codigo) porPagar(e);
    else if (e.motivo === 'nao-existe') {
      dizer('Não encontrámos esta encomenda.', 'O endereço pode estar incompleto. Se já pagou, fale connosco: os contactos estão no fundo da página inicial.');
      botao('Ir para a página inicial', 'index.html#contactos');
    } else {
      dizer('Não conseguimos confirmar o pagamento.', 'Confirme a ligação à internet e atualize esta página. Não precisa de pagar outra vez.');
    }
  })();
})();
