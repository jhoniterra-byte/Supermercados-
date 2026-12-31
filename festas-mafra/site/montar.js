/* Há Festa: montar a caixa. Escolhem-se os salgados e os molhos e veem-se a entrar na caixa.
   Os salgados são os que têm data-sabor no index.html. O sítio de cada peça está em lugares.js:
   uma caixa que não esteja lá escolhe-se na mesma, só não se vê a encher. */
(() => {
  'use strict';

  const $ = (s, raiz = document) => raiz.querySelector(s);
  const { euro, minuscula, completar } = HaFesta;
  const calmo = matchMedia('(prefers-reduced-motion: reduce)');
  const contar = (n, um) => `${n}\u00a0${um}${n === 1 ? '' : 's'}`; // com um espaço que não deixa mudar de linha
  const meio = (r) => [r.left + r.width / 2, r.top + r.height / 2];

  /* recebe a ementa e devolve a função que abre a janela: abrir({ caixa, havia, acabar })
     caixa: o produto; havia: { salgados, molhos } de uma caixa que já está na encomenda e se quer mudar;
     acabar: recebe a caixa pronta e o sítio do ecrã onde ela estava */
  HaFesta.montador = (ementa) => {
    const janela = $('#montar');
    const tela = $('#montar-caixa');
    const falta = $('#montar-falta');

    // os salgados e os molhos escolhem-se da mesma maneira: cada toque põe um grupo de peças na caixa
    const parte = (nome, peca, um, trocar, lista) => ({ nome, peca, um, trocar, lista, grupos: [], ul: $(`#montar-${nome}`), camada: document.createElement('div') });
    const SALGADOS = parte('salgados', 'mini', 'salgado', 'Tire uns para pôr outros.', ementa.sabores);
    const MOLHOS = parte('molhos', 'taca', 'molho', 'Tire um para pôr outro.', ementa.produtos.filter((p) => p.grupo === 'molhos'));
    const PARTES = [SALGADOS, MOLHOS];

    const rascunhos = {}; // caixas deixadas a meio, enquanto a página estiver aberta
    let caixa;
    let havia;
    let acabar; // fica vazio quando já não há nada a guardar

    const passo = (p) => (p === SALGADOS ? caixa.passo : 1);
    const quantos = (p, id) => p.grupos.filter((g) => g.id === id).length * passo(p);
    const livres = (p) => caixa[p.nome] - p.grupos.length * passo(p);
    const cabe = (p, id) => livres(p) > 0 || (caixa[p.nome] === 1 && !quantos(p, id)); // quando só leva um, escolher outro troca
    const dentro = () => Object.fromEntries(PARTES.map((p) => [p.nome, Object.fromEntries(p.lista.map(({ id }) => [id, quantos(p, id)]).filter(([, n]) => n))]));
    const linha = (p, id) => $(`#${p.nome}-${id}`);

    /* ---------- Peças ---------- */
    // na caixa pequena as peças veem-se maiores: têm uma fotografia maior, com duas de cada salgado em vez de cinco
    function criar(p, id, i) {
      const grande = p === SALGADOS && caixa.passo === 2;
      const el = document.createElement('i');
      el.className = p.peca;
      el.style.backgroundImage = `url("img/${p.peca}-${id}${grande ? '-g' : ''}.webp")`;
      if (p === SALGADOS) {
        const n = grande ? 2 : 5;
        el.style.backgroundSize = `${n * 100}% 100%`;
        el.style.backgroundPosition = `${((i % n) * 100) / (n - 1)}% 0`;
      }
      return el;
    }

    function juntar(p, id) {
      const pecas = Array.from({ length: passo(p) }, (_, i) => criar(p, id, i + p.grupos.length * 2));
      p.grupos.push({ id, pecas });
      p.camada.append(...pecas);
      return pecas;
    }

    // cada peça no seu lugar, pela ordem em que entrou
    function arrumar(p) {
      const lugares = tela.hidden ? [] : window.LUGARES[caixa.id][p.nome];
      p.grupos.flatMap((g) => g.pecas).forEach((el, i) => {
        el.hidden = !lugares[i];
        if (lugares[i]) [el.style.left, el.style.top] = lugares[i].map((v) => `${v * 100}%`);
      });
      tela.querySelectorAll(`.lugar-${p.peca}`).forEach((el, i) => el.classList.toggle('ocupado', i < p.grupos.length * passo(p)));
    }

    // sai o último grupo deste salgado e os seguintes chegam-se à frente
    function tirar(p, id) {
      const i = p.grupos.findLastIndex((g) => g.id === id);
      const [saem] = p.grupos.splice(i, 1);
      const seguintes = p.grupos.slice(i).flatMap((g) => g.pecas);
      const antes = seguintes.map((el) => meio(el.getBoundingClientRect()));
      seguintes.forEach((el) => el.getAnimations().forEach((a) => a.cancel()));
      sair(saem.pecas);
      arrumar(p);
      if (calmo.matches) return;
      seguintes.forEach((el, k) => {
        const [x, y] = meio(el.getBoundingClientRect()).map((v, eixo) => antes[k][eixo] - v);
        el.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], { duration: 340, easing: 'cubic-bezier(.2, .75, .2, 1)' });
      });
    }

    function sair(pecas) {
      pecas.forEach((el) => {
        if (calmo.matches || el.hidden) { el.remove(); return; }
        el.classList.add('sai');
        el.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(.3)' }], { duration: 180, easing: 'ease-in', fill: 'forwards' }).onfinish = () => el.remove();
      });
    }

    // uma atrás da outra: da fotografia da lista até ao lugar, ou a cair de cima quando a caixa se enche de uma vez
    function chegar(pecas, partida, atraso = 0) {
      if (calmo.matches) return;
      const de = partida?.getBoundingClientRect();
      pecas.filter((el) => !el.hidden).forEach((el, i) => {
        const r = el.getBoundingClientRect();
        const [x, y] = de ? meio(r).map((v, eixo) => meio(de)[eixo] - v) : [0, -r.height * 0.6];
        const s = de ? de.width / r.width : 1.5;
        el.animate([
          { transform: `translate(${x}px, ${y}px) scale(${s})`, opacity: de ? 1 : 0, easing: 'cubic-bezier(.3, .1, .6, 1)' },
          { transform: `translate(${x * 0.4}px, ${y * 0.4 - (de ? 60 : 0)}px) scale(${(s + 1) / 2 + 0.25})`, opacity: 1, easing: 'cubic-bezier(.4, 0, .6, 1)' },
          { transform: 'none', opacity: 1 },
        ], { duration: 420, delay: atraso + i * 40, fill: 'backwards' });
      });
    }

    /* ---------- O que está escrito ---------- */
    // "Faltam 10 salgados e 1 molho."; vazio quando a caixa está completa
    function oQueFalta() {
      const partes = PARTES.filter((p) => livres(p) > 0);
      const um = partes.length === 1 && livres(partes[0]) === 1;
      return partes.length ? `${um ? 'Falta' : 'Faltam'} ${partes.map((p) => contar(livres(p), p.um)).join(' e ')}.` : '';
    }

    function dizer(texto, erro = false) {
      falta.textContent = texto;
      falta.classList.toggle('erro', erro);
      if (erro && !calmo.matches) falta.animate([0, -7, 6, -3, 0].map((x) => ({ transform: `translateX(${x}px)` })), 320);
    }

    function escrever() {
      PARTES.forEach((p) => {
        arrumar(p);
        p.lista.forEach(({ id }) => {
          const li = linha(p, id);
          li.classList.toggle('tem', quantos(p, id) > 0);
          $('.qtd-num', li).textContent = quantos(p, id);
          li.querySelectorAll('.qtd-juntar, .qtd-mais').forEach((b) => b.setAttribute('aria-disabled', !cabe(p, id)));
        });
      });
      const vazia = PARTES.every((p) => !p.grupos.length);
      $('#montar-tudo').textContent = !oQueFalta() ? 'Esvaziar a caixa' : vazia ? 'Encher com um pouco de tudo' : 'Completar com um pouco de tudo';
      janela.classList.toggle('completa', !oQueFalta());
      dizer(oQueFalta() || 'Caixa completa.');
    }

    /* ---------- Listas ---------- */
    function fazerLinha(p, { id, nome }, li) {
      li.id = `${p.nome}-${id}`;
      li.className = 'sabor';
      li.prepend(document.createElement('i'));
      li.insertAdjacentHTML('beforeend', `<div class="qtd"><button class="qtd-juntar" type="button" id="${li.id}-juntar"></button>
        <div class="qtd-passos" role="group"><button class="qtd-menos" type="button" id="${li.id}-menos">−</button><output class="qtd-num">0</output><button class="qtd-mais" type="button" id="${li.id}-mais">+</button></div></div>`);
      $('.qtd-passos', li).setAttribute('aria-label', nome);
      const mais = () => {
        if (!cabe(p, id)) { dizer(`A caixa só leva ${contar(caixa[p.nome], p.um)}. ${caixa[p.nome] === 1 ? 'Para trocar, escolha outro.' : p.trocar}`); return; }
        if (!livres(p)) tirar(p, p.grupos[0].id);
        const pecas = juntar(p, id);
        escrever();
        chegar(pecas, $('i', li));
        $('.qtd-mais', li).focus({ preventScroll: true });
      };
      $('.qtd-juntar', li).addEventListener('click', mais);
      $('.qtd-mais', li).addEventListener('click', mais);
      $('.qtd-menos', li).addEventListener('click', () => {
        tirar(p, id);
        escrever();
        if (!quantos(p, id)) $('.qtd-juntar', li).focus({ preventScroll: true });
      });
    }

    SALGADOS.lista.forEach((s) => fazerLinha(SALGADOS, s, $(`[data-sabor="${s.id}"]`).parentElement));
    MOLHOS.lista.forEach((m) => {
      const li = document.createElement('li');
      li.append(Object.assign(document.createElement('span'), { textContent: m.nome }));
      MOLHOS.ul.append(li);
      fazerLinha(MOLHOS, m, li);
    });

    // o tamanho da caixa muda as fotografias e os nomes dos botões
    function prepararListas() {
      PARTES.forEach((p) => p.lista.forEach(({ id, nome }) => {
        const li = linha(p, id);
        const grupo = p === SALGADOS ? `${passo(p)} ${minuscula(nome)}` : nome;
        $('i', li).replaceWith(criar(p, id, 0));
        $('.qtd-juntar', li).textContent = p === SALGADOS ? `Juntar ${passo(p)}` : 'Juntar';
        $('.qtd-juntar', li).setAttribute('aria-label', `Juntar ${grupo}`);
        $('.qtd-menos', li).setAttribute('aria-label', `Tirar ${grupo}`);
        $('.qtd-mais', li).setAttribute('aria-label', `Juntar mais ${p === SALGADOS ? grupo : `um ${nome}`}`);
      }));
    }

    function prepararCaixa() {
      const l = window.LUGARES?.[caixa.id];
      tela.hidden = !l;
      if (!l) return;
      Object.entries({ '--forma': l.forma, '--mini': l.mini, '--taca': l.taca }).forEach(([nome, v]) => tela.style.setProperty(nome, v));
      const lugares = PARTES.flatMap((p) => l[p.nome].map(([x, y]) => `<i class="lugar-${p.peca}" style="left:${x * 100}%;top:${y * 100}%"></i>`));
      tela.innerHTML = `<img src="img/vazia-${caixa.id}-760.webp" srcset="img/vazia-${caixa.id}-760.webp 760w, img/vazia-${caixa.id}-1400.webp 1400w" sizes="(min-width: 1000px) 55vw, 90vw" alt=""><div>${lugares.join('')}</div>`;
      tela.append(...PARTES.map((p) => p.camada));
      // a caixa pousa na toalha quando a fotografia chega
      tela.classList.remove('pronta');
      $('img', tela).decode().catch(() => {}).then(() => tela.classList.add('pronta'));
    }

    /* ---------- Encher, guardar e fechar ---------- */
    const encher = (receita) => PARTES.forEach((p) => p.lista.forEach(({ id }) => { while (quantos(p, id) < (receita[p.nome][id] || 0)) juntar(p, id); }));

    $('#montar-tudo').addEventListener('click', () => {
      if (!oQueFalta()) {
        PARTES.forEach((p) => sair(p.grupos.splice(0).flatMap((g) => g.pecas)));
        escrever();
        return;
      }
      const jaLa = PARTES.map((p) => p.grupos.length);
      encher(completar({ tipo: caixa.id, ...dentro() }, ementa));
      escrever();
      PARTES.flatMap((p, i) => p.grupos.slice(jaLa[i])).forEach((g, i) => chegar(g.pecas, null, i * 70));
    });

    $('#montar-pronto').addEventListener('click', () => {
      if (oQueFalta()) {
        dizer(oQueFalta(), true);
        PARTES.find((p) => livres(p) > 0).ul.scrollIntoView({ block: 'nearest', behavior: calmo.matches ? 'auto' : 'smooth' });
        return;
      }
      const [guardar, onde] = [acabar, tela.getBoundingClientRect()];
      acabar = null;
      delete rascunhos[caixa.id];
      janela.close();
      guardar({ tipo: caixa.id, ...dentro() }, onde);
    });
    $('#montar-fechar').addEventListener('click', () => janela.close());
    janela.addEventListener('close', () => {
      if (acabar && !havia) rascunhos[caixa.id] = dentro(); // fechou a meio: da próxima vez continua daqui
      acabar = null;
    });

    return (o) => {
      ({ caixa, havia, acabar } = o);
      PARTES.forEach((p) => { p.grupos = []; p.camada.replaceChildren(); });
      prepararCaixa();
      prepararListas();
      encher(havia || rascunhos[caixa.id] || { salgados: {}, molhos: {} });
      escrever();
      $('#t-montar').textContent = caixa.nome.replace(' /', '\u00a0/');
      $('#montar-preco').textContent = euro(caixa.preco);
      PARTES.forEach((p) => { $(`#montar-${p.nome}-quantos`).textContent = `Escolha ${contar(caixa[p.nome], p.um)}`; });
      $('#montar-pronto').textContent = havia ? 'Guardar caixa' : 'Pôr na encomenda';
      janela.showModal();
      $('#montar-lista').scrollTop = 0;
    };
  };
})();
