// =============================================================================
// Comportements de la page : aucun script extérieur, tout est ici.
// Sans JavaScript, le site reste lisible (images, liens, lignes dépliables).
// =============================================================================

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// --- Image d'en-tête : photo redessinée en trame de points -----------------
// La photo est réduite à une grille (un pixel = une case), puis chaque case
// devient un point dont la taille suit la luminosité. Les couleurs vives
// (câble bleu, attaches rouges, repères jaunes) gardent leur teinte ; le reste
// prend la couleur du papier. Si l'image a des voyants (data-leds), ils
// clignotent quelques secondes.
//
// Deux cadrages possibles :
//   data-focus : la photo couvre tout le bandeau, recadrée autour de ce point ;
//   data-repere + data-place : deux hauteurs de la photo (un haut et un bas,
//     par exemple le haut de la Terre et l'horizon lunaire) et le centre en x
//     sont posés à des places fixes du bandeau. La photo est mise à l'échelle
//     pour ça ; si elle devient plus étroite que le bandeau, ses bords se
//     fondent dans le fond.
//
// Animation (data-anim), après l'apparition :
//   soleil : le soleil (la zone la plus claire de la photo) est teinté de jaune
//     et ses rayons tournent très lentement de quelques degrés ;
//   lisere : les points lumineux (le liseré de l'atmosphère) respirent, en
//     grossissant et rétrécissant à peine.
// Elle s'arrête d'elle-même au bout d'une dizaine de secondes (WCAG 2.2.2) et
// n'a pas lieu si le visiteur a demandé moins d'animations.

async function initHero(canvas) {
  const img = new Image();
  img.decoding = 'async';
  img.src = canvas.dataset.src;
  try {
    await img.decode();
  } catch {
    return;
  }

  const nums = (v) => (v ? v.split(',').map(Number) : null);
  const [fx, fy] = nums(canvas.dataset.focus) || [0.5, 0.5];
  const repere = nums(canvas.dataset.repere), place = nums(canvas.dataset.place);
  const ledZone = nums(canvas.dataset.leds);
  const anim = canvas.dataset.anim || '';
  const ctx = canvas.getContext('2d');
  // dots : trame sans les points animés ; first : trame complète au début de
  // l'animation (apparition) ; still : trame complète à la fin (au repos)
  const dots = document.createElement('canvas');
  const dctx = dots.getContext('2d');
  const first = document.createElement('canvas');
  const fctx = first.getContext('2d');
  const still = document.createElement('canvas');
  const sctx = still.getContext('2d');
  // Couleur des points : papier sur fond sombre, encre noire sur fond clair
  // (sur papier, tout est imprimé dans cette seule encre, sans couleur)
  const dotRgb = () => (document.documentElement.dataset.theme === 'light' ? '20,20,19' : '242,239,233');

  let W = 0, H = 0, cell = 0, cols = 0, leds = [], isLight = false;
  // lit : points du liseré (animation « lisere ») ; sun : cases du soleil
  // (animation « soleil »), avec leur centre et leur rayon
  let lit = [], sun = [], sunIdx = null, sunX = 0, sunY = 0, sunR = 0;
  let start = 0, raf = 0, visible = true, lastTick = 0;

  function layout() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.width = Math.max(1, Math.round(rect.width * dpr));
    H = canvas.height = Math.max(1, Math.round(rect.height * dpr));
    dots.width = first.width = still.width = W;
    dots.height = first.height = still.height = H;
    // Trame plus fine sur fond clair, comme une gravure
    const light = document.documentElement.dataset.theme === 'light';
    isLight = light;
    cell = (rect.width < 640 ? 5 : light ? 6 : 7) * dpr;

    cols = Math.ceil(W / cell);
    const rows = Math.ceil(H / cell);

    // Place de la photo dans le bandeau (en pixels du canvas) : dx, dy, dw, dh
    const iw = img.naturalWidth, ih = img.naturalHeight;
    let k, dx, dy;
    if (repere && place) {
      // Les deux repères tombent aux hauteurs voulues, le centre en x aussi
      const [rTop, rBottom, rx] = repere, [pTop, pBottom, px0] = place;
      k = ((pBottom - pTop) * H) / ((rBottom - rTop) * ih);
      dx = px0 * W - rx * iw * k;
      dy = pTop * H - rTop * ih * k;
    } else {
      // Recadrage « cover » autour du point de focus
      k = Math.max(W / iw, H / ih);
      dx = W / 2 - fx * iw * k;
      dy = H / 2 - fy * ih * k;
    }
    const dw = iw * k, dh = ih * k;
    // Photo plus large que le bandeau : calée sans bord vide sur les côtés.
    // En hauteur, seul le recadrage par focus est calé : avec des repères, la
    // place du sujet compte plus que de remplir le haut du bandeau.
    if (dw >= W) dx = Math.min(0, Math.max(W - dw, dx));
    if (!repere && dh >= H) dy = Math.min(0, Math.max(H - dh, dy));
    // Chaque bord de la photo qui tombe dans le bandeau se fond dans le fond
    const feather = W * 0.16;
    const fade = (d) => Math.min(1, Math.max(0, d / feather));
    const edgeX = (x) => Math.min(dx > 0 ? fade(x - dx) : 1, dx + dw < W ? fade(dx + dw - x) : 1);
    const edgeY = (y) => Math.min(dy > 0 ? fade(y - dy) : 1, dy + dh < H ? fade(dy + dh - y) : 1);

    const grid = document.createElement('canvas');
    grid.width = cols;
    grid.height = rows;
    const g = grid.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, dx / cell, dy / cell, dw / cell, dh / cell);
    const px = g.getImageData(0, 0, cols, rows).data;

    // Soleil : la case la plus claire en moyenne sur un carré de 5 × 5 cases
    const animSun = anim === 'soleil' && !reduceMotion;
    sun = [];
    sunIdx = null;
    if (animSun) {
      const L = new Float32Array(cols * rows);
      for (let i = 0; i < cols * rows; i++) {
        const q = i * 4;
        L[i] = ((0.2126 * px[q] + 0.7152 * px[q + 1] + 0.0722 * px[q + 2]) / 255) * (px[q + 3] / 255);
      }
      let best = -1;
      for (let r = 2; r < rows - 2; r++) {
        for (let c = 2; c < cols - 2; c++) {
          let sum = 0;
          for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) sum += L[(r + j) * cols + c + i];
          if (sum > best) { best = sum; sunX = c * cell + cell / 2; sunY = r * cell + cell / 2; }
        }
      }
      sunR = Math.max(W, H) * 0.16;
      sunIdx = new Int32Array(cols * rows).fill(-1);
    }

    // Dessin de la trame : points regroupés par teinte pour limiter les remplissages.
    //   Thème sombre : points de lumière, d'autant plus gros que la photo est claire.
    //   Thème clair : trame d'imprimerie, une seule encre noire sur le papier,
    //   trame plus fine ; seuls les fondus du bord (.hero::after) l'estompent.
    dctx.clearRect(0, 0, W, H);
    const buckets = new Map();
    const spots = [];
    const rgb = dotRgb();
    lit = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const k = (r * cols + c) * 4;
        const x = c * cell + cell / 2;
        const y = r * cell + cell / 2;
        // Poids de la case : 0 hors de la photo, entre 0 et 1 sur ses bords fondus
        const wgt = (px[k + 3] / 255) * edgeX(x) * edgeY(y);
        const R = px[k], G = px[k + 1], B = px[k + 2];
        const max = Math.max(R, G, B), min = Math.min(R, G, B);
        const lum0 = (0.2126 * R + 0.7152 * G + 0.0722 * B) / 255;
        const lum = lum0 * wgt;
        const sat = max ? (max - min) / max : 0;
        const spot = sat > 0.45 && max > 80 && wgt > 0.5;
        // Couleur gardée seulement sur fond sombre : sur papier, tout est en noir
        const colored = spot && !light;
        let rad = 0, a = 0;
        if (wgt > 0) {
          if (light) {
            // Trame d'imprimerie : la lumière de la photo est imprimée à l'encre
            // sur le papier (point d'autant plus gros que la photo est claire).
            // Les photos d'espace, presque noires, restent ainsi blanches, avec
            // seulement l'atmosphère et le soleil, au lieu d'un aplat d'encre grise.
            const base = spot ? (max / 255) * wgt : lum;
            const v = Math.min(1, Math.pow(base, 1.3) * 1.45);
            rad = spot ? (cell / 2) * Math.max(v * 0.8, 0.4 + 0.3 * sat) * wgt : (cell / 2) * v * 0.74;
            a = 0.82; // une seule encre noire, franche
          } else {
            // Couleur vive (bleu de l'atmosphère, voyants) : taille selon l'intensité
            // de la couleur, sinon un bleu franc, peu lumineux, donnerait des points minuscules
            const base = spot ? (max / 255) * wgt : lum;
            const v = Math.min(1, Math.pow(base, 1.3) * 1.45);
            rad = (cell / 2) * v * 0.86;
            a = Math.round((0.16 + 0.6 * v) * 10) / 10;
          }
        }
        // Soleil : chaque case du disque est gardée, même vide, car la rotation
        // peut y amener un point
        if (animSun && Math.hypot(x - sunX, y - sunY) < sunR) {
          sunIdx[r * cols + c] = sun.length;
          sun.push({ x, y, rad, a, spot: colored ? [R, G, B] : null });
          continue;
        }
        if (rad < cell * 0.07) continue;
        // Liseré : les points lumineux sur fond sombre, les couleurs vives sur papier.
        // Couleurs arrondies pour regrouper les remplissages.
        if (anim === 'lisere' && !reduceMotion && (spot || (!light && a >= 0.4))) {
          const q = (n) => Math.min(255, Math.round(n / 16) * 16);
          const fill = colored ? `rgba(${q(R)},${q(G)},${q(B)},0.85)` : `rgba(${rgb},${a})`;
          lit.push({ x, y, rad, fill });
        } else if (colored) {
          spots.push([x, y, rad, R, G, B]);
        } else {
          if (!buckets.has(a)) buckets.set(a, new Path2D());
          const p = buckets.get(a);
          p.moveTo(x + rad, y);
          p.arc(x, y, rad, 0, Math.PI * 2);
        }
      }
    }
    for (const [a, p] of buckets) {
      dctx.fillStyle = `rgba(${rgb},${a})`;
      dctx.fill(p);
    }
    for (const [x, y, rad, R, G, B] of spots) {
      dctx.fillStyle = `rgba(${R},${G},${B},0.85)`;
      dctx.beginPath();
      dctx.arc(x, y, rad, 0, Math.PI * 2);
      dctx.fill();
    }
    for (const [c, t] of [[fctx, 0], [sctx, ANIM]]) {
      c.clearRect(0, 0, W, H);
      c.drawImage(dots, 0, 0);
      drawAnim(c, t);
    }

    // Voyants : positions tirées dans la zone des ports, calées sur la grille
    leds = [];
    if (!ledZone) return;
    const [lx0, lx1, ly0, ly1] = ledZone;
    const x0 = dx + lx0 * dw, x1 = dx + lx1 * dw, y0 = dy + ly0 * dh, y1 = dy + ly1 * dh;
    const n = rect.width < 640 ? 8 : 16;
    for (let i = 0; i < n; i++) {
      const x = Math.floor((x0 + Math.random() * (x1 - x0)) / cell) * cell + cell / 2;
      const y = Math.floor((y0 + Math.random() * (y1 - y0)) / cell) * cell + cell / 2;
      if (x < 0 || x > W || y < 0 || y > H) continue;
      leds.push({
        x, y,
        color: Math.random() < 0.78 ? '79,209,107' : '242,193,78',
        period: 180 + Math.random() * 1400,
        phase: Math.random() * 2000,
        on: Math.random() < 0.6,
      });
    }
  }

  // Les voyants clignotent quelques secondes après l'apparition, puis se
  // figent : un clignotement sans fin à côté du texte gêne la lecture (WCAG 2.2.2).
  const BLINK = 8000;
  function drawLeds(t) {
    // Sur fond clair : voyants plus soutenus et halo plus discret
    const light = document.documentElement.dataset.theme === 'light';
    for (const l of leds) {
      if (!reduceMotion && t - start < INTRO + BLINK) l.on = Math.floor((t + l.phase) / l.period) % 3 !== 0;
      if (!l.on) continue;
      const color = light ? (l.color === '79,209,107' ? '24,150,64' : '196,128,0') : l.color;
      ctx.fillStyle = `rgba(${color},${light ? 0.16 : 0.22})`;
      ctx.beginPath();
      ctx.arc(l.x, l.y, cell * 0.95, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgb(${color})`;
      ctx.beginPath();
      ctx.arc(l.x, l.y, cell * 0.36, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Durée de l'animation après l'apparition
  const ANIM = 11000;
  const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
  const smooth = (a, b, x) => ease((x - a) / (b - a));

  // Points regroupés par remplissage, dessinés d'un coup
  function fillGroups(c, groups) {
    for (const [fill, p] of groups) {
      c.fillStyle = fill;
      c.fill(p);
    }
  }
  function addDot(groups, fill, x, y, r) {
    if (!groups.has(fill)) groups.set(fill, new Path2D());
    const p = groups.get(fill);
    p.moveTo(x + r, y);
    p.arc(x, y, r, 0, Math.PI * 2);
  }

  // Soleil, à l'instant tt. Chaque case du disque reprend la valeur de la case
  // tournée de -angle autour du centre : les rayons tournent, mais les points
  // restent sur la grille. L'angle s'annule vers le bord du disque, qui se
  // raccorde ainsi au reste de la trame. Jaune vers le centre, dès le début.
  const SPIN = (7 * Math.PI) / 180;
  function drawSun(c, tt) {
    const angle = SPIN * ease(tt / ANIM);
    const groups = new Map();
    const rgb = dotRgb();
    for (const d of sun) {
      const ox = d.x - sunX, oy = d.y - sunY;
      const dist = Math.hypot(ox, oy);
      const turn = angle * (1 - smooth(sunR * 0.55, sunR, dist));
      const cs = Math.cos(-turn), sn = Math.sin(-turn);
      const col = Math.round((sunX + ox * cs - oy * sn - cell / 2) / cell);
      const row = Math.round((sunY + ox * sn + oy * cs - cell / 2) / cell);
      const j = col >= 0 && col < cols && row >= 0 ? sunIdx[row * cols + col] : -1;
      const s = j >= 0 && sun[j] ? sun[j] : d;
      if (s.rad < cell * 0.07) continue;
      // Part de jaune : forte au centre, nulle au bord (paliers pour regrouper)
      const w = Math.round((1 - smooth(0, sunR, dist)) * 0.9 * 6) / 6;
      if (isLight) {
        // Sur papier : le soleil tourne, mais reste à l'encre noire
        addDot(groups, `rgba(${rgb},${s.a})`, d.x, d.y, s.rad);
        continue;
      }
      const from = s.spot || rgb.split(',').map(Number);
      const mix = from.map((v, i) => Math.round((v + ([255, 208, 72][i] - v) * w) / 8) * 8);
      // Un peu plus opaque au centre, pour un jaune franc plutôt que grisé
      const alpha = Math.min(1, (s.spot ? 0.85 : s.a) + 0.2 * w).toFixed(2);
      addDot(groups, `rgba(${mix.join(',')},${alpha})`, d.x, d.y, s.rad);
    }
    fillGroups(c, groups);
  }

  // Liseré : tous les points lumineux enflent et dégonflent ensemble, deux fois
  // et demie, avec un léger décalage le long de l'horizon
  const BREATH = 0.1;
  function drawLisere(c, tt) {
    const env = tt <= 0 || tt >= ANIM ? 0 : smooth(0, 1500, tt) * (1 - smooth(ANIM - 3000, ANIM, tt));
    const groups = new Map();
    for (const d of lit) {
      const wave = Math.sin((tt / 4000) * Math.PI * 2 - (d.x / W) * Math.PI * 0.6);
      addDot(groups, d.fill, d.x, d.y, d.rad * (1 + BREATH * env * wave));
    }
    fillGroups(c, groups);
  }

  function drawAnim(c, tt) {
    if (sun.length) drawSun(c, tt);
    if (lit.length) drawLisere(c, tt);
  }

  // Apparition : balayage de haut en bas, comme un écran qui s'allume
  const INTRO = 1500;
  function frame(now) {
    raf = 0;
    if (!start) start = now;
    const p = reduceMotion ? 1 : Math.min(1, (now - start) / INTRO);
    const e = 1 - Math.pow(1 - p, 3);

    const tt = now - start - INTRO;
    const animating = !reduceMotion && (lit.length > 0 || sun.length > 0) && tt < ANIM;
    // Environ 30 images par seconde pendant l'animation, 11 pour les voyants seuls
    if (p < 1 || now - lastTick > (animating ? 33 : 90)) {
      lastTick = now;
      ctx.clearRect(0, 0, W, H);
      if (p < 1) {
        const y = e * H;
        ctx.drawImage(first, 0, 0, W, y, 0, 0, W, y);
        const band = Math.max(24, H * 0.08);
        const grad = ctx.createLinearGradient(0, y - band, 0, y);
        grad.addColorStop(0, 'rgba(242,193,78,0)');
        grad.addColorStop(1, 'rgba(242,193,78,0.16)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, y - band, W, band);
        ctx.fillStyle = 'rgba(242,193,78,0.55)';
        ctx.fillRect(0, y - 1, W, Math.max(1, cell * 0.18));
      } else if (animating) {
        ctx.drawImage(dots, 0, 0);
        drawAnim(ctx, tt);
        drawLeds(now);
      } else {
        ctx.drawImage(still, 0, 0);
        drawLeds(now);
      }
    }
    const blinking = leds.length > 0 && !reduceMotion && now - start < INTRO + BLINK;
    if ((p < 1 || blinking || animating) && visible && !document.hidden) raf = requestAnimationFrame(frame);
  }
  const play = () => { if (!raf) raf = requestAnimationFrame(frame); };

  layout();
  play();

  let resizeTimer;
  new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { layout(); lastTick = 0; play(); }, 120);
  }).observe(canvas);

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) play();
  }).observe(canvas);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) play(); });
  // Changement de thème : la trame est redessinée dans la nouvelle couleur
  document.addEventListener('themechange', () => { layout(); lastTick = 0; play(); });
}

// --- Thème clair ou sombre ---------------------------------------------------
// Le thème est déjà posé avant l'affichage (script dans <head>) ; le bouton
// le change et le mémorise dans le navigateur, pour tout le site.

// --- Afficheur d'atelier : texte en points lumineux ------------------------
// Deux lignes (data-l1, data-l2) dessinées dans une police 5 × 7, comme les
// panneaux LED au-dessus des postes de production. Chaque caractère occupe
// 6 colonnes (5 + un espace) ; le panneau fait 16 caractères de large. Les
// points s'allument colonne par colonne une seule fois, puis le panneau reste
// fixe (rien ne bouge en boucle). Couleurs lues dans le CSS : la ligne d'état
// en ambre (en fabrication) ou en vert (livré), le numéro en encre.
const POLICE = {
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30], C: [14, 17, 16, 16, 16, 17, 14],
  D: [30, 17, 17, 17, 17, 17, 30], E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15], H: [17, 17, 17, 31, 17, 17, 17], I: [14, 4, 4, 4, 4, 4, 14],
  J: [7, 2, 2, 2, 2, 18, 12], K: [17, 18, 20, 24, 20, 18, 17], L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17], N: [17, 17, 25, 21, 19, 17, 17], O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16], Q: [14, 17, 17, 17, 21, 18, 13], R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4], U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4], W: [17, 17, 17, 21, 21, 21, 10], X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4], Z: [31, 1, 2, 4, 8, 16, 31],
  0: [14, 17, 19, 21, 25, 17, 14], 1: [4, 12, 4, 4, 4, 4, 14], 2: [14, 17, 1, 2, 4, 8, 31],
  3: [31, 2, 4, 2, 1, 17, 14], 4: [2, 6, 10, 18, 31, 2, 2], 5: [31, 16, 30, 1, 1, 17, 14],
  6: [6, 8, 16, 30, 17, 17, 14], 7: [31, 1, 2, 4, 8, 8, 8], 8: [14, 17, 17, 14, 17, 17, 14],
  9: [14, 17, 17, 15, 1, 2, 12], '/': [0, 1, 2, 4, 8, 16, 0], '-': [0, 0, 0, 31, 0, 0, 0],
  '.': [0, 0, 0, 0, 0, 12, 12], ':': [0, 12, 12, 0, 12, 12, 0],
};

function initAfficheur(root) {
  const canvas = root.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  // Majuscules sans accents : la police n'a que ces caractères
  const norm = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().slice(0, 16);
  const lignes = [norm(root.dataset.l1), norm(root.dataset.l2)];
  const COLS = 16 * 6 - 1 + 4, ROWS = 7 + 2 + 7 + 4; // 2 points de marge autour
  // Grille des points allumés : 0 = éteint, 1 = ligne d'état, 2 = numéro
  const grille = new Uint8Array(COLS * ROWS);
  lignes.forEach((txt, li) => {
    [...txt].forEach((ch, ci) => {
      const g = POLICE[ch];
      if (!g) return;
      for (let y = 0; y < 7; y++) {
        for (let x = 0; x < 5; x++) {
          if (g[y] & (16 >> x)) grille[(2 + li * 9 + y) * COLS + 2 + ci * 6 + x] = li + 1;
        }
      }
    });
  });

  let pas = 0, dpr = 1, couleurs = {};
  function mesurer() {
    const w = canvas.getBoundingClientRect().width;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    pas = (w / COLS) * dpr;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(pas * ROWS);
    const css = getComputedStyle(root);
    couleurs = {
      eteint: css.getPropertyValue('--line-strong').trim(),
      1: css.getPropertyValue(root.dataset.etat === 'encours' ? '--busy' : '--ok').trim(),
      2: css.getPropertyValue('--ink-soft').trim(),
    };
  }
  // jusqua : dernière colonne allumée (balayage de gauche à droite)
  function dessiner(jusqua) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const v = grille[y * COLS + x];
        const on = v && x <= jusqua;
        ctx.fillStyle = on ? couleurs[v] : couleurs.eteint;
        ctx.beginPath();
        ctx.arc((x + 0.5) * pas, (y + 0.5) * pas, pas * (on ? 0.38 : 0.16), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  let fini = reduceMotion;
  function balayer() {
    const debut = performance.now();
    const pasAnim = (now) => {
      const col = Math.floor(((now - debut) / 900) * COLS);
      dessiner(col);
      if (col < COLS) requestAnimationFrame(pasAnim);
      else fini = true;
    };
    requestAnimationFrame(pasAnim);
  }
  const redessiner = () => { mesurer(); dessiner(fini ? COLS : -1); };
  // Visible d'abord : un panneau masqué mesure 0 de large
  root.classList.add('is-ready');
  mesurer();
  if (fini) dessiner(COLS);
  else balayer();
  window.addEventListener('resize', redessiner, { passive: true });
  document.addEventListener('themechange', redessiner);
}

function initTheme() {
  const root = document.documentElement;
  const btn = document.querySelector('[data-theme-toggle]');
  const meta = document.querySelector('meta[name="theme-color"]');
  const sync = () => {
    const light = root.dataset.theme === 'light';
    if (meta) meta.content = light ? '#fbfaf7' : '#0b0b0a';
    if (btn) btn.setAttribute('aria-label', light ? btn.dataset.labelDark : btn.dataset.labelLight);
  };
  sync();
  btn?.addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
    try {
      localStorage.setItem('theme', root.dataset.theme);
    } catch { /* stockage bloqué : le choix vaut pour cette page */ }
    sync();
    document.dispatchEvent(new CustomEvent('themechange'));
  });
}

// --- En-tête : fond flou dès qu'on défile ---------------------------------

function initHeader() {
  const header = document.querySelector('.site-header');
  if (!header) return;
  const update = () => header.classList.toggle('is-scrolled', window.scrollY > 8);
  update();
  window.addEventListener('scroll', update, { passive: true });
}

// --- Apparition au défilement ---------------------------------------------

function initReveal() {
  const items = $$('[data-reveal]');
  if (reduceMotion || !('IntersectionObserver' in window)) {
    items.forEach((el) => el.classList.add('is-in'));
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add('is-in');
        io.unobserve(e.target);
      }
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.05 },
  );
  items.forEach((el) => io.observe(el));
}

// --- Carrousels -----------------------------------------------------------

function initCarousel(root) {
  const track = root.querySelector('.carousel__track');
  const slides = $$('.carousel__slide', root);
  const dots = $$('.carousel__dot', root);
  const prev = root.querySelector('.carousel__btn--prev');
  const next = root.querySelector('.carousel__btn--next');
  if (slides.length < 2) return;

  const current = () => Math.round(track.scrollLeft / track.clientWidth);
  const go = (i) => {
    const n = Math.max(0, Math.min(slides.length - 1, i));
    track.scrollTo({ left: n * track.clientWidth, behavior: reduceMotion ? 'auto' : 'smooth' });
  };
  const sync = () => {
    const i = current();
    dots.forEach((d, k) => (k === i ? d.setAttribute('aria-current', 'true') : d.removeAttribute('aria-current')));
    prev.disabled = i === 0;
    next.disabled = i === slides.length - 1;
  };

  prev.addEventListener('click', () => go(current() - 1));
  next.addEventListener('click', () => go(current() + 1));
  dots.forEach((d, i) => d.addEventListener('click', () => go(i)));
  track.addEventListener('scroll', () => requestAnimationFrame(sync), { passive: true });
  track.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(current() + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(current() - 1); }
  });
  sync();
}

// --- Filtre des réalisations ------------------------------------------------

function initFilters() {
  const chips = $$('[data-filter]');
  const rows = $$('.rows .row[data-type]');
  chips.forEach((chip) =>
    chip.addEventListener('click', () => {
      const f = chip.dataset.filter;
      chips.forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
      rows.forEach((r) => {
        r.hidden = f !== 'tout' && r.dataset.type !== f;
        if (!r.hidden) r.classList.add('is-in');
      });
    }),
  );
}

// --- Onglets de la veille ---------------------------------------------------

function initTabs(root) {
  const tabs = $$('[role="tab"]', root);
  const select = (tab, focus) => {
    tabs.forEach((t) => {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
    });
    if (focus) tab.focus();
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => select(t));
    t.addEventListener('keydown', (e) => {
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      select(tabs[(i + d + tabs.length) % tabs.length], true);
    });
  });
}

// --- Copier dans le presse-papiers ------------------------------------------

function initCopy() {
  $$('[data-copy]').forEach((btn) => {
    const label = btn.textContent;
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(btn.dataset.copy);
        btn.textContent = btn.dataset.done || 'copié';
        btn.classList.add('is-done');
      } catch {
        btn.textContent = btn.dataset.fail || 'impossible';
      }
      setTimeout(() => {
        btn.textContent = label;
        btn.classList.remove('is-done');
      }, 1600);
    });
  });
}

// --- Visionneuse d'images ---------------------------------------------------

function initLightbox() {
  const dialog = document.querySelector('.lightbox');
  if (!dialog || typeof dialog.showModal !== 'function') return;
  // L'image est créée ici : une <img> sans src dans le HTML serait invalide
  const big = dialog.querySelector('img') || dialog.appendChild(document.createElement('img'));
  big.alt = '';
  const open = (src, alt) => {
    big.src = src;
    big.alt = alt || '';
    dialog.showModal();
  };
  document.addEventListener('click', (e) => {
    const zoom = e.target.closest('a.zoom');
    if (!zoom) return;
    e.preventDefault();
    const im = zoom.querySelector('img');
    open(im?.currentSrc || zoom.getAttribute('href'), im?.alt);
  });
  dialog.addEventListener('click', () => dialog.close());
}

// --- Formulaire de contact (Web3Forms) ------------------------------------------
// Sans JavaScript, le formulaire part normalement et Web3Forms renvoie sur la
// page « Message envoyé ». Avec JavaScript, il est envoyé sans quitter la page.

function initContactForms() {
  $$('[data-contact-form]').forEach((form) => {
    const status = form.querySelector('.form-status');
    const button = form.querySelector('button[type="submit"]');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const data = new FormData(form);
      if (data.get('botcheck')) return; // champ piège rempli : robot
      // Envoi sans quitter la page : pas de redirection vers « Message envoyé »
      const body = new FormData();
      for (const [k, v] of data) if (k !== 'redirect') body.append(k, v);
      button.disabled = true;
      status.className = 'form-status';
      status.textContent = form.dataset.sending;
      try {
        const res = await fetch(form.action, { method: 'POST', body, headers: { Accept: 'application/json' } });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json.success === false) throw new Error(json.message || String(res.status));
        form.reset();
        status.classList.add('is-ok');
        status.textContent = form.dataset.sent;
      } catch {
        status.classList.add('is-error');
        status.textContent = form.dataset.error;
      } finally {
        button.disabled = false;
      }
    });
  });
}

// --- Mesure d'audience (GoatCounter), sans script extérieur -----------------------
// Comme RémiOS : une requête vers le point de comptage par page affichée, sans
// cookie ni identifiant. Rien n'est envoyé ailleurs que sur le site publié, par
// un navigateur piloté par un programme, si le navigateur demande à ne pas être
// suivi, ou sur un appareil où le propriétaire a ouvert #toggle-goatcounter.

function initAudience() {
  const meta = document.querySelector('meta[name="goatcounter"]');
  if (!meta) return;
  const SKIP_KEY = 'skipgc'; // clé du script officiel de GoatCounter

  if (window.location.hash === '#toggle-goatcounter') {
    let message;
    try {
      const skipped = localStorage.getItem(SKIP_KEY) === 't';
      if (skipped) localStorage.setItem(SKIP_KEY, 'f');
      else localStorage.setItem(SKIP_KEY, 't');
      message = skipped
        ? 'Les visites de cet appareil sont de nouveau comptées.'
        : 'Les visites de cet appareil ne sont plus comptées (pour revenir en arrière : rouvrir #toggle-goatcounter).';
    } catch {
      message = "Impossible : ce navigateur bloque l'enregistrement du réglage.";
    }
    history.replaceState(null, '', window.location.pathname);
    window.alert(message);
    return;
  }

  if (window.location.hostname !== meta.dataset.host) return;
  if (navigator.webdriver) return;
  if (navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.globalPrivacyControl === true) return;
  try {
    if (localStorage.getItem(SKIP_KEY) === 't') return;
  } catch { /* stockage bloqué : on compte */ }

  // Même forme d'adresse que RémiOS : /veille, /realisations/dashu, /en/parcours
  const path = window.location.pathname.replace(/index\.html$/, '').replace(/(.)\/$/, '$1') || '/';
  const params = new URLSearchParams({ p: path, s: String(window.screen.width) });
  if (document.referrer && !document.referrer.startsWith(window.location.origin)) params.set('r', document.referrer);
  params.set('rnd', Math.random().toString(36).slice(2, 7)); // contre les caches
  const target = `${meta.content}?${params}`;
  if (!navigator.sendBeacon?.(target)) new Image().src = target;
}

// --- Démarrage ----------------------------------------------------------------

// Une photo tirée au hasard parmi celles de l'en-tête : sa légende s'affiche,
// les autres restent cachées, et son cadrage (data-*) passe sur le canvas.
// ?heros=2 dans l'adresse force la deuxième, pour vérifier une photo précise.
const hero = document.querySelector('.hero__canvas');
if (hero) {
  const captions = $$('.hero__caption');
  const forced = Number(new URLSearchParams(window.location.search).get('heros'));
  const pick = captions[forced >= 1 && forced <= captions.length ? forced - 1 : Math.floor(Math.random() * captions.length)];
  for (const c of captions) c.hidden = c !== pick;
  if (pick) Object.assign(hero.dataset, pick.dataset);
  initHero(hero);
}
initTheme();
$$('[data-afficheur]').forEach(initAfficheur);
initHeader();
initReveal();
$$('[data-carousel]').forEach(initCarousel);
initFilters();
$$('[data-tabs]').forEach(initTabs);
initCopy();
initLightbox();
initContactForms();
initAudience();
