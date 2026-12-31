/* Animações da página. São só enfeite: sem este ficheiro o site funciona na mesma,
   e com "reduzir movimento" ligado no aparelho nada disto corre. */
(() => {
  'use strict';

  const raiz = document.documentElement;
  if (!raiz.classList.contains('anima') || !window.CENAS || !('IntersectionObserver' in window)) {
    raiz.classList.remove('anima');
    return;
  }

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const prender = (v) => Math.min(1, Math.max(0, v));
  const abranda = (t) => 1 - (1 - t) ** 3;
  const suave = (t) => t * t * (3 - 2 * t);
  const espera = (ms) => new Promise((k) => { setTimeout(k, ms); });
  const imagem = (src) => { const i = new Image(); i.src = src; return i.decode().then(() => i); };

  /* ---------- Movimento de uma peça ---------- */
  const IMPACTO = 0.5; // fração do tempo em que a peça toca no sítio

  // 1 no ar, 0 pousada, com dois ressaltos pequenos
  function altura(t) {
    if (t <= 0) return 1;
    if (t < IMPACTO) return 1 - (t / IMPACTO) ** 2;
    const r = (t - IMPACTO) / (1 - IMPACTO);
    if (r >= 1) return 0;
    const u = r < 0.64 ? r / 0.64 : (r - 0.64) / 0.36;
    return 4 * u * (1 - u) * (r < 0.64 ? 0.11 : 0.025);
  }
  // achata ao bater e recompõe-se
  const achata = (t, quanto) => (t < IMPACTO ? 0 : quanto * Math.exp(-8 * (t - IMPACTO)) * Math.cos(24 * (t - IMPACTO)));
  // cresce e passa um pouco do tamanho, como natas a sair do saco
  const mola = (t) => 1 + 2.9 * (t - 1) ** 3 + 1.9 * (t - 1) ** 2;

  function carimbo(ctx, folha, p, L, { dx = 0, dy = 0, ex = 1, ey = 1, roda = 0, alfa = 1, pe = 1 }) {
    ctx.save();
    ctx.globalAlpha = alfa;
    ctx.translate((p.x + p.w / 2 + dx) * L, (p.y + p.h * pe + dy) * L);
    if (roda) ctx.rotate(roda);
    ctx.scale(ex, ey);
    ctx.drawImage(folha, p.sx, p.sy, p.sw, p.sh, (-p.w / 2) * L, -p.h * pe * L, p.w * L, p.h * L);
    ctx.restore();
  }

  const sombra = document.createElement('canvas');
  sombra.width = sombra.height = 64;
  {
    const c = sombra.getContext('2d');
    const g = c.createRadialGradient(32, 32, 4, 32, 32, 32);
    g.addColorStop(0, 'rgba(75,15,16,.5)');
    g.addColorStop(1, 'rgba(75,15,16,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  }

  // visto de lado (bolo): cai a direito
  function caiDeLado(ctx, folha, p, t, L, { alto = 0.32, roda = 0.6, mole = 0.08 } = {}) {
    const h = altura(t);
    const a = achata(t, mole);
    carimbo(ctx, folha, p, L, { dy: -h * alto, ex: 1 + a * 0.6, ey: 1 - a, roda: h * roda * (p.n % 2 ? 1 : -1), alfa: prender(t * 9) });
  }

  // visto de cima (caixa e travessa): vem de perto da câmara, com a sombra a fechar
  function caiDeCima(ctx, folha, p, t, L, alto = 1) {
    const h = altura(t) * alto;
    if (h > 0.01) {
      ctx.globalAlpha = 0.85 * prender(1 - h) ** 1.6; // só se nota perto do fim da queda
      const w = p.w * (1.25 + h * 0.5), hh = p.h * (1.25 + h * 0.5);
      ctx.drawImage(sombra, (p.x + p.w / 2 - w / 2 + 0.012 + h * 0.12) * L, (p.y + p.h / 2 - hh / 2 + 0.012 + h * 0.12) * L, w * L, hh * L);
      ctx.globalAlpha = 1;
    }
    const e = 1 + h * 0.6 - achata(t, 0.05);
    carimbo(ctx, folha, p, L, { ex: e, ey: e, dy: -h * 0.05, roda: h * 0.9 * (p.n % 2 ? 1 : -1), alfa: prender(t * 6), pe: 0.5 });
  }

  // a calda espalha-se no topo, passa a beira e escorre pingo a pingo
  function escorre(ctx, folha, p, t, L, d) {
    if (t >= 1) { carimbo(ctx, folha, p, L, {}); return; }
    const [cx, cy, rx, ry] = d.topo;
    const topo = abranda(prender(t / 0.42)) * 1.02;
    const beira = abranda(prender((t - 0.3) / 0.2)) * 0.03 + suave(prender((t - 0.5) / 0.3)) * 0.045;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx * L, cy * L, rx * topo * L, ry * topo * L, 0, 0, 2 * Math.PI);
    if (beira) {
      ctx.moveTo((cx - rx * 1.02) * L, cy * L);
      ctx.lineTo((cx + rx * 1.02) * L, cy * L);
      ctx.lineTo((cx + rx * 1.02) * L, (cy + beira) * L);
      ctx.ellipse(cx * L, (cy + beira) * L, rx * 1.02 * L, ry * 1.02 * L, 0, 0, Math.PI);
      ctx.closePath();
    }
    d.pingos.forEach(([x, y1, y2, w], j) => {
      const atraso = 0.44 + ((j * 7) % 11) * 0.014;
      const q = abranda(prender((t - atraso) / (1 - atraso)));
      if (!q) return;
      const fim = y1 + (y2 - y1) * q;
      ctx.rect((x - w / 2) * L, y1 * L, w * L, (fim - y1) * L);
      ctx.moveTo((x + w / 2) * L, fim * L);
      ctx.arc(x * L, fim * L, (w / 2) * L, 0, 2 * Math.PI);
    });
    ctx.clip();
    carimbo(ctx, folha, p, L, {});
    ctx.restore();
  }

  /* ---------- Guiões, em segundos: quando entra cada peça e quando aparecem as sombras delas ---------- */
  const GUIOES = {
    bolo: {
      sombras: [0.35, 0.75],
      folga: { calda: 2, creme: 2, morango: 2, fruta: 2, baga: 2, folha: 2, vela: 3 }, // corta um pouco por fora, para não ficar o contorno das peças no ar
      quando: (p) => ({
        massa: [0, 0.8], calda: [0.55, 1.3], creme: [1.3 + p.n * 0.034, 0.42], morango: [1.95 + p.n * 0.06, 0.7], folha: [2.1 + p.n * 0.06, 0.5],
        baga: [2 + p.n * 0.04, 0.6], fruta: [2 + p.n * 0.045, 0.6], vela: [2.6 + p.n * 0.09, 0.5],
      })[p.k],
      desenhar(ctx, folha, p, t, L, d, sombras) {
        if (p.k === 'massa') {
          const h = altura(t);
          const [cx, cy, rx, ry] = d.prato;
          ctx.globalAlpha = (1 - h) * (1 - sombras) * 0.9;
          ctx.drawImage(sombra, (cx - rx * 1.05) * L, (cy - ry * 1.05) * L, rx * 2.1 * L, ry * 2.1 * L);
          ctx.globalAlpha = 1;
          caiDeLado(ctx, folha, p, t, L, { alto: 0.5, roda: 0.05, mole: 0.07 });
        } else if (p.k === 'calda') escorre(ctx, folha, p, t, L, d);
        else if (p.k === 'creme') { const e = mola(t); carimbo(ctx, folha, p, L, { ex: e, ey: e }); }
        else if (p.k === 'vela') {
          const cai = t < IMPACTO ? 1 - (t / IMPACTO) ** 2 : 0;
          carimbo(ctx, folha, p, L, { dy: -cai * 0.3, roda: t < IMPACTO ? 0 : 0.07 * Math.exp(-7 * (t - IMPACTO)) * Math.sin(30 * (t - IMPACTO)), alfa: prender(t * 9) });
        } else caiDeLado(ctx, folha, p, t, L);
      },
    },
    caixa: {
      deCima: true,
      quando: (p) => [{ pan: 0, kib: 0.24, bol: 0.48, cox: 0.72 }[p.k] + p.linha * 0.62, 0.62],
      // as peças pousam em diagonal, por isso as sombras avançam com a mesma frente
      frente: { colunas: 0.72, linhas: 0.62, atraso: 0.36 },
      desenhar: (ctx, folha, p, t, L) => caiDeCima(ctx, folha, p, t, L, 0.9),
    },
    coxinhas: {
      sombras: [0.5, 1.3],
      deCima: true,
      // roda de fora, roda de dentro e, no fim, a do meio, que cai de mais alto
      quando: (p) => ({ fora: [p.n * 0.03, 0.6], dentro: [0.45 + p.n * 0.045, 0.6], meio: [0.95, 0.85] })[p.k],
      desenhar: (ctx, folha, p, t, L) => caiDeCima(ctx, folha, p, t, L, p.k === 'meio' ? 1.9 : 1),
    },
  };

  // os outros bolos: a massa, a decoração de cima e as velas
  GUIOES.bolos = {
    sombras: [0.3, 0.6],
    folga: { creme: 2, roda: 2, fruta: 2, vela: 3 },
    quando: (p) => ({ massa: [0, 0.7], creme: [0.5 + p.n * 0.034, 0.42], roda: [0.5 + p.n * 0.042, 0.6], fruta: [0.95 + p.n * 0.035, 0.6], vela: [1.5 + p.n * 0.08, 0.5] })[p.k],
    desenhar: GUIOES.bolo.desenhar,
  };
  const guiaoDe = (nome) => GUIOES[nome] || GUIOES.bolos;

  /* ---------- Montar uma cena por cima da imagem ---------- */
  const cenaDe = new WeakMap(); // a última cena preparada para cada elemento, enquanto não acaba

  async function preparar(el, nome = el.dataset.cena, final = $('.cena-final', el)) {
    final.loading = 'eager';
    const prato = nome.startsWith('bolo') ? 'bolo' : nome; // os bolos usam todos o mesmo prato
    const [base, folha] = await Promise.all([imagem(`img/${prato}-pecas-base.webp`), imagem(`img/${nome}-pecas.webp`), final.decode()]);
    const ordens = {};
    const ys = window.CENAS[nome].pecas.map((p) => p[3]);
    const y0 = Math.min(...ys), y1 = Math.max(...ys);
    const pecas = window.CENAS[nome].pecas.map(([k, n, x, y, w, h, sx, sy, sw, sh]) => {
      ordens[k] = (ordens[k] ?? -1) + 1;
      const p = { k, n, x, y, w, h, sx, sy, sw, sh, ordem: ordens[k], linha: (y - y0) / (y1 - y0) };
      [p.inicio, p.dura] = guiaoDe(nome).quando(p);
      return p;
    });
    base.className = 'cena-base';
    base.alt = '';
    return { el, nome, base, folha, final, pecas, tela: document.createElement('canvas') };
  }

  function esvaziar(c) {
    c.el.prepend(c.base, c.tela);
    c.el.classList.remove('montado');
    c.el.classList.add('a-montar');
    c.acabou = new Promise((k) => { c.acabar = k; });
    cenaDe.set(c.el, c);
  }

  function camada(L, desenhar) {
    const tela = document.createElement('canvas');
    tela.width = tela.height = L;
    desenhar(tela.getContext('2d'));
    return tela;
  }

  const DESFECHO = 0.35; // passagem das peças para a imagem inteira
  const tamanho = (el) => Math.min(1300, Math.round(el.clientWidth * Math.min(2, devicePixelRatio || 1)));

  function montar(c) {
    const { el, base, folha, final, pecas, tela } = c;
    const guiao = guiaoDe(c.nome);
    const dados = { prato: window.CENAS.bolo.prato, ...window.CENAS[c.nome] };
    const ctx = tela.getContext('2d');
    const L = tamanho(el);
    const acabar = () => {
      el.classList.replace('a-montar', 'montado');
      base.remove();
      tela.remove();
      cenaDe.delete(el);
      c.acabar();
    };
    if (!L) { acabar(); return; } // escondida neste ecrã
    tela.width = tela.height = L;
    const fim = Math.max(...pecas.map((p) => p.inicio + p.dura));

    // a imagem inteira sem as peças: só as sombras e os reflexos que elas deixam à volta
    const recorte = (x) => pecas.forEach((p) => {
      const f = (guiao.folga?.[p.k] || 0) / L;
      for (const dx of f ? [0, f, -f] : [0]) for (const dy of f ? [0, f, -f] : [0]) carimbo(x, folha, p, L, { dx, dy });
    });
    const sitios = camada(L, (x) => {
      recorte(x);
      x.globalCompositeOperation = 'source-in';
      x.drawImage(base, 0, 0, L, L);
    });
    const comSombras = camada(L, (x) => {
      x.drawImage(final, 0, 0, L, L);
      x.globalCompositeOperation = 'destination-out';
      recorte(x);
      x.globalCompositeOperation = 'lighter';
      x.drawImage(sitios, 0, 0);
    });
    // mistura exata: o que está na tela perde "quanto" e a imagem ganha "quanto"
    const passarPara = (img, quanto) => {
      if (quanto <= 0) return;
      ctx.save();
      ctx.globalAlpha = quanto;
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillRect(0, 0, L, L);
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(img, 0, 0, L, L);
      ctx.restore();
    };

    // igual, mas só atrás de uma linha que atravessa a imagem
    const parcial = guiao.frente && camada(L, () => {});
    const avancar = (s) => {
      const { colunas, linhas, atraso } = guiao.frente;
      const xs = pecas.map((p) => p.x + p.w / 2), ys = pecas.map((p) => p.y);
      const x0 = Math.min(...xs), y0 = Math.min(...ys);
      const bx = colunas / (Math.max(...xs) - x0), by = linhas / (Math.max(...ys) - y0); // segundos por largura e por altura
      const ponto = (v) => { const q = ((v + bx * x0 + by * y0) * L) / (bx * bx + by * by); return [bx * q, by * q]; };
      const g = ctx.createLinearGradient(...ponto(s - atraso - 0.2), ...ponto(s - atraso));
      g.addColorStop(0, '#000');
      g.addColorStop(1, 'transparent');
      const x = parcial.getContext('2d');
      x.globalCompositeOperation = 'copy';
      x.drawImage(comSombras, 0, 0);
      x.globalCompositeOperation = 'destination-in';
      x.fillStyle = g;
      x.fillRect(0, 0, L, L);
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, L, L);
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(parcial, 0, 0);
      ctx.restore();
    };

    let t0;
    const quadro = (agora) => {
      t0 ??= agora;
      const s = (agora - t0) / 1000;
      const sombras = guiao.sombras ? suave(prender((s - guiao.sombras[0]) / (guiao.sombras[1] - guiao.sombras[0]))) : 0;
      ctx.clearRect(0, 0, L, L);
      ctx.drawImage(base, 0, 0, L, L);
      base.style.visibility = 'hidden';
      if (guiao.frente) avancar(s); else passarPara(comSombras, sombras);
      const noAr = [];
      for (const p of pecas) {
        const t = Math.min(1, (s - p.inicio) / p.dura);
        if (t <= 0) continue;
        if (guiao.deCima && t < IMPACTO) noAr.push([p, t]); // o que ainda cai passa por cima do que já pousou
        else guiao.desenhar(ctx, folha, p, t, L, dados, sombras);
      }
      for (const [p, t] of noAr) guiao.desenhar(ctx, folha, p, t, L, dados, sombras);
      passarPara(final, suave(prender((s - fim) / DESFECHO)));
      if (s < fim + DESFECHO && !c.saltar) requestAnimationFrame(quadro);
      else acabar();
    };
    requestAnimationFrame(quadro);
  }

  // que parte do elemento está no ecrã, de 0 a 1
  const aVista = (el) => {
    const r = el.getBoundingClientRect();
    return prender((Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)) / Math.min(r.height, innerHeight));
  };

  // bolo e caixa: carregam com tempo e montam-se quando ficam bem à vista
  function agendar(el) {
    let comecou = false;
    const comecar = async () => {
      if (comecou) return;
      comecou = true;
      perto.disconnect();
      try {
        const cena = await preparar(el);
        if (aVista(el) > 0.35 || el.dataset.mexida || cena.nome !== el.dataset.cena) return; // já está a ser visto inteiro, ou já se trocou: não se desfaz à frente da pessoa
        esvaziar(cena);
        cena.comecar = () => { meio.disconnect(); cena.comecar = null; montar(cena); };
        const meio = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) cena.comecar?.(); }, { threshold: 0.42 });
        meio.observe(el);
      } catch { /* sem as peças fica a imagem inteira */ }
    };
    const perto = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) comecar(); }, { rootMargin: '140% 0px' });
    perto.observe(el);
    return comecar;
  }
  const cenas = $$('.cena[data-cena]:not(.travessa)').map(agendar);
  const poupar = navigator.connection?.saveData;
  if (!poupar) addEventListener('load', () => setTimeout(() => cenas.forEach((c) => c()), 2500));

  /* ---------- Bolos: trocam-se no mesmo prato ---------- */
  const lista = $('.bolo-lista');
  if (lista) {
    const el = $('.bolo-foto');
    const final = $('.cena-final', el);
    let pedido = null; // o último bolo que se pediu
    let aTrocar = false;

    const vestir = (img, { dataset }) => {
      img.sizes = final.sizes;
      img.srcset = `img/${dataset.bolo}-720.webp 720w, img/${dataset.bolo}-1300.webp 1300w`;
      img.src = `img/${dataset.bolo}-720.webp`;
      img.alt = dataset.alt;
      return img;
    };

    // o bolo que está no prato sobe e desaparece
    async function levantar(c) {
      const L = tamanho(el);
      c.tela.width = c.tela.height = L;
      c.pecas.forEach((p) => carimbo(c.tela.getContext('2d'), c.folha, p, L, {}));
      el.prepend(c.base, c.tela);
      el.classList.remove('montado');
      el.classList.add('a-montar');
      await c.tela.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(-15%) rotate(-3deg)', opacity: 0 }], { duration: 380, easing: 'cubic-bezier(.5, 0, .85, .4)', fill: 'forwards' }).finished;
      c.tela.remove();
    }

    async function trocar(botao) {
      pedido = botao;
      if (aTrocar) { const c = cenaDe.get(el); if (c) c.saltar = true; return; } // o que se está a montar acaba já
      aTrocar = true;
      el.dataset.mexida = 'sim';
      while (pedido && pedido.dataset.bolo !== el.dataset.cena) {
        const este = pedido;
        let velha;
        try {
          const c = cenaDe.get(el); // ainda a montar, ou à espera de ficar à vista
          if (c) { c.saltar = true; c.comecar?.(); await c.acabou; }
          let nova;
          [velha, nova] = await Promise.all([preparar(el).catch(() => null), preparar(el, este.dataset.bolo, vestir(new Image(), este))]);
          if (pedido !== este) continue; // entretanto pediu-se outro
          $('.chamas', el).classList.remove('sopradas');
          if (velha) await levantar(velha);
          nova.final = final;
          esvaziar(nova); // o prato vazio tapa a fotografia enquanto ela muda
          velha?.base.remove();
          vestir(final, este);
          el.dataset.cena = este.dataset.bolo;
          await final.decode();
          montar(nova);
          await nova.acabou;
        } catch { // sem as peças, muda só a fotografia
          await vestir(new Image(), este).decode().catch(() => {});
          $$('canvas, .cena-base', el).forEach((x) => x.remove());
          cenaDe.delete(el);
          vestir(final, este);
          el.dataset.cena = este.dataset.bolo;
          el.classList.replace('a-montar', 'montado');
        }
      }
      aTrocar = false;
    }
    document.addEventListener('bolo:mostrar', (e) => { e.preventDefault(); trocar(e.detail); });

    // enquanto ninguém mexe, os bolos vão passando; o botão para-os e volta a pô-los a andar
    if (!navigator.connection?.saveData) {
      const parar = document.createElement('button');
      parar.type = 'button';
      parar.className = 'bolo-parar';
      let aPassar;
      const passar = (sim) => {
        aPassar = sim;
        parar.classList.toggle('parado', !sim);
        parar.setAttribute('aria-label', sim ? 'Parar de passar os bolos' : 'Passar os bolos um a um');
      };
      passar(true);
      parar.addEventListener('click', () => passar(!aPassar));
      lista.before(parar);
      lista.addEventListener('pointerdown', () => passar(false));
      lista.addEventListener('click', () => passar(false));
      $('#bolo-form').addEventListener('focusin', () => passar(false));

      let descanso = 0;
      setInterval(() => {
        if (!aPassar || aTrocar || document.hidden || cenaDe.has(el) || aVista(el) < 0.55) { descanso = 0; return; }
        if (!descanso) { // o seguinte vai carregando enquanto se vê este
          const seguinte = $('[aria-current]', lista)?.nextElementSibling || lista.firstElementChild;
          new Image().src = `img/${seguinte.dataset.bolo}-pecas.webp`;
          vestir(new Image(), seguinte);
        }
        descanso += 0.4;
        if (descanso < 2.6) return;
        descanso = 0;
        document.dispatchEvent(new Event('bolo:passar'));
      }, 400);
    }
  }

  /* ---------- Topo: pôr a mesa ---------- */
  {
    const longe = (t) => Math.hypot(t.style.getPropertyValue('--x'), t.style.getPropertyValue('--y'));
    const ordem = $$('.travessa').sort((a, b) => longe(b) - longe(a)); // de fora para dentro: as coxinhas chegam no fim
    const partida = performance.now();
    ordem.forEach(async (t, i) => {
      let cena = null;
      if (t.dataset.cena) {
        cena = await Promise.race([preparar(t).catch(() => null), espera(1800).then(() => null)]);
        if (cena) esvaziar(cena);
      } else {
        await Promise.race([$('img', t).decode().catch(() => {}), espera(1800)]);
      }
      await espera(i * 75 - (performance.now() - partida));
      t.classList.add('chegou');
      if (cena) { await espera(520); montar(cena); }
    });
  }

  /* ---------- Ementa e entregas: as travessas pousam quando se chega a elas ---------- */
  const pousa = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    pousa.unobserve(e.target);
    e.target.classList.replace('por-pousar', 'pousa');
    e.target.addEventListener('animationend', () => e.target.classList.remove('pousa'), { once: true });
  }), { threshold: 0.3 });
  $$('.prato-foto, .entregas-foto').forEach((el) => {
    if (aVista(el) > 0) return;
    el.classList.add('por-pousar');
    pousa.observe(el);
  });

  /* ---------- Juntar: os salgados saltam da travessa para a encomenda ---------- */
  const { folha: [folhaL, folhaA], pecas: SOLTOS } = window.CENAS.soltos;
  const pilula = $('#abrir-encomenda');
  const receber = () => {
    pilula.classList.remove('recebe');
    void pilula.offsetWidth;
    pilula.classList.add('recebe');
  };
  // cada peça com o tamanho que tinha: na travessa vem da folha de soltos, na caixa da fotografia do salgado (cinco lado a lado)
  function daTravessa([x, y, l, a], de) {
    const f = Math.max(de.width / 860, 36 / Math.max(l, a));
    return [l * f, a * f, `background-size:${folhaL * f}px ${folhaA * f}px;background-position:${-x * f}px ${-y * f}px`];
  }
  function daCaixa(sabor, de, i) {
    const l = Math.max(de.width * 0.15, 44);
    return [l, l, `background-image:url("img/mini-${sabor}.webp");background-size:500% 100%;background-position:${i * 25}% 0`];
  }
  document.addEventListener('encomenda:juntou', ({ detail: { id, sabores, de: a } }) => {
    if (!sabores && !SOLTOS[id]) { receber(); return; } // molhos e bebidas
    const b = pilula.getBoundingClientRect();
    const [x0, y0] = [a.left + a.width / 2, a.top + a.height / 2];
    const [x1, y1] = [b.left + b.width / 2, b.top + b.height / 2];
    [0, 1, 2, 3, 4].forEach((i) => {
      const [largura, altura, fundo] = sabores ? daCaixa(sabores[i % sabores.length], a, i) : daTravessa(SOLTOS[id], a);
      const el = document.createElement('i');
      el.className = 'salto';
      el.style.cssText = `width:${largura}px;height:${altura}px;${fundo}`;
      document.body.append(el);
      const px = x0 + (Math.cos(i * 2.4) * a.width) / 6, py = y0 + (Math.sin(i * 2.4) * a.width) / 6;
      const cx = (px + x1) / 2 + (i - 2) * 26, cy = Math.min(py, y1) - 90 - i * 14;
      const quadros = Array.from({ length: 13 }, (_, k) => {
        const u = k / 12, v = u * u * (1.6 - 0.6 * u), w = 1 - v;
        const x = w * w * px + 2 * w * v * cx + v * v * x1, y = w * w * py + 2 * w * v * cy + v * v * y1;
        return { transform: `translate(${x - largura / 2}px,${y - altura / 2}px) rotate(${(i % 2 ? 1 : -1) * v * 260}deg) scale(${1 + 1.5 * v * w - 0.45 * v * v})`, opacity: k === 12 ? 0 : 1 };
      });
      el.animate(quadros, { duration: 640 + i * 30, delay: i * 55, fill: 'both' }).finished.then(() => {
        el.remove();
        if (i === 0 || i === 4) receber();
      }).catch(() => el.remove());
    });
  });

  /* ---------- Velas: apagam-se com um toque e voltam a acender ---------- */
  const chamas = $('.chamas');
  if (chamas) {
    const sopro = document.createElement('button');
    sopro.type = 'button';
    sopro.className = 'sopro';
    sopro.setAttribute('aria-label', 'Soprar as velas');
    chamas.after(sopro);
    sopro.addEventListener('click', async () => {
      if (chamas.classList.contains('sopradas')) return;
      chamas.classList.add('sopradas');
      await espera(3200);
      chamas.classList.remove('sopradas');
    });
    new IntersectionObserver(([e]) => chamas.classList.toggle('paradas', !e.isIntersecting)).observe(chamas);
  }
})();
