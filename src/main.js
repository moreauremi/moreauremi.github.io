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
// prend la couleur du papier. Les voyants des ports du switch clignotent.

async function initHero(canvas) {
  const img = new Image();
  img.decoding = 'async';
  img.src = canvas.dataset.src;
  try {
    await img.decode();
  } catch {
    return;
  }

  const [fx, fy] = canvas.dataset.focus.split(',').map(Number);
  const [lx0, lx1, ly0, ly1] = canvas.dataset.leds.split(',').map(Number);
  const ctx = canvas.getContext('2d');
  const dots = document.createElement('canvas');
  const dctx = dots.getContext('2d');
  // Couleur des points : papier sur fond sombre, encre sur fond clair
  const dotRgb = () => (document.documentElement.dataset.theme === 'light' ? '34,31,26' : '242,239,233');

  let W = 0, H = 0, cell = 0, leds = [], start = 0, raf = 0, visible = true, lastTick = 0;

  function layout() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.width = Math.max(1, Math.round(rect.width * dpr));
    H = canvas.height = Math.max(1, Math.round(rect.height * dpr));
    dots.width = W;
    dots.height = H;
    // Trame plus fine sur fond clair, comme une gravure
    const lightCell = document.documentElement.dataset.theme === 'light';
    cell = (rect.width < 640 ? 5 : lightCell ? 6 : 7) * dpr;

    const cols = Math.ceil(W / cell);
    const rows = Math.ceil(H / cell);

    // Recadrage « cover » autour du point de focus
    const iw = img.naturalWidth, ih = img.naturalHeight;
    const ar = W / H;
    let sw = iw, sh = iw / ar;
    if (sh > ih) { sh = ih; sw = ih * ar; }
    const sx = Math.min(Math.max(fx * iw - sw / 2, 0), iw - sw);
    const sy = Math.min(Math.max(fy * ih - sh / 2, 0), ih - sh);

    const grid = document.createElement('canvas');
    grid.width = cols;
    grid.height = rows;
    const g = grid.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, sx, sy, sw, sh, 0, 0, cols, rows);
    const px = g.getImageData(0, 0, cols, rows).data;

    // Dessin de la trame : points regroupés par teinte pour limiter les remplissages.
    //   Thème sombre : points de lumière, d'autant plus gros que la photo est claire.
    //   Thème clair : trame d'imprimerie, une seule encre légère, trame plus
    //   fine ; l'image s'efface en ovale (masque dans styles.css).
    const light = document.documentElement.dataset.theme === 'light';
    dctx.clearRect(0, 0, W, H);
    const buckets = new Map();
    const spots = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const k = (r * cols + c) * 4;
        const R = px[k], G = px[k + 1], B = px[k + 2];
        const max = Math.max(R, G, B), min = Math.min(R, G, B);
        const lum = (0.2126 * R + 0.7152 * G + 0.0722 * B) / 255;
        const sat = max ? (max - min) / max : 0;
        const spot = sat > 0.45 && max > 80;
        const x = c * cell + cell / 2;
        const y = r * cell + cell / 2;
        let rad, a;
        if (light) {
          // Trame d'imprimerie : point d'encre d'autant plus gros que la photo
          // est sombre (surface proportionnelle à la densité). Courbe en S : les
          // gris moyens tranchent vers le papier ou vers l'encre.
          const t0 = Math.min(1, Math.max(0, (1 - lum - 0.22) / 0.62));
          const d = t0 * t0 * (3 - 2 * t0);
          rad = spot ? (cell / 2) * (0.4 + 0.3 * sat) : (cell / 2) * Math.sqrt(d) * 0.74;
          a = 0.62; // une seule encre, légère : pas de voile gris
        } else {
          const v = Math.min(1, Math.pow(lum, 1.3) * 1.45);
          rad = (cell / 2) * v * 0.86;
          a = Math.round((0.16 + 0.6 * v) * 10) / 10;
        }
        if (rad < cell * 0.07) continue;
        if (spot) {
          spots.push([x, y, rad, R, G, B]);
        } else {
          if (!buckets.has(a)) buckets.set(a, new Path2D());
          const p = buckets.get(a);
          p.moveTo(x + rad, y);
          p.arc(x, y, rad, 0, Math.PI * 2);
        }
      }
    }
    const rgb = dotRgb();
    for (const [a, p] of buckets) {
      dctx.fillStyle = `rgba(${rgb},${a})`;
      dctx.fill(p);
    }
    for (const [x, y, rad, R, G, B] of spots) {
      // Sur papier, les couleurs vives sont foncées pour garder leur contraste
      const k = light ? 0.72 : 1;
      dctx.fillStyle = `rgba(${Math.round(R * k)},${Math.round(G * k)},${Math.round(B * k)},${light ? 1 : 0.85})`;
      dctx.beginPath();
      dctx.arc(x, y, rad, 0, Math.PI * 2);
      dctx.fill();
    }

    // Voyants : positions tirées dans la zone des ports, calées sur la grille
    const toCanvasX = (f) => ((f * iw - sx) / sw) * W;
    const toCanvasY = (f) => ((f * ih - sy) / sh) * H;
    const x0 = toCanvasX(lx0), x1 = toCanvasX(lx1), y0 = toCanvasY(ly0), y1 = toCanvasY(ly1);
    leds = [];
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

  function drawLeds(t) {
    // Sur fond clair : voyants plus soutenus et halo plus discret
    const light = document.documentElement.dataset.theme === 'light';
    for (const l of leds) {
      if (!reduceMotion) l.on = Math.floor((t + l.phase) / l.period) % 3 !== 0;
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

  // Apparition : balayage de haut en bas, comme un écran qui s'allume
  const INTRO = 1500;
  function frame(now) {
    raf = 0;
    if (!start) start = now;
    const p = reduceMotion ? 1 : Math.min(1, (now - start) / INTRO);
    const e = 1 - Math.pow(1 - p, 3);

    if (p < 1 || now - lastTick > 90) {
      lastTick = now;
      ctx.clearRect(0, 0, W, H);
      if (p < 1) {
        const y = e * H;
        ctx.drawImage(dots, 0, 0, W, y, 0, 0, W, y);
        const band = Math.max(24, H * 0.08);
        const grad = ctx.createLinearGradient(0, y - band, 0, y);
        grad.addColorStop(0, 'rgba(242,193,78,0)');
        grad.addColorStop(1, 'rgba(242,193,78,0.16)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, y - band, W, band);
        ctx.fillStyle = 'rgba(242,193,78,0.55)';
        ctx.fillRect(0, y - 1, W, Math.max(1, cell * 0.18));
      } else {
        ctx.drawImage(dots, 0, 0);
        drawLeds(now);
      }
    }
    if ((p < 1 || !reduceMotion) && visible && !document.hidden) raf = requestAnimationFrame(frame);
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
        btn.textContent = 'copié';
        btn.classList.add('is-done');
      } catch {
        btn.textContent = 'impossible';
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
    const zoom = e.target.closest('.prose .zoom');
    const slide = e.target.closest('.carousel__slide img');
    if (zoom) {
      e.preventDefault();
      const im = zoom.querySelector('img');
      open(zoom.getAttribute('href'), im?.alt);
    } else if (slide) {
      open(slide.currentSrc || slide.src, slide.alt);
    }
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

const hero = document.querySelector('.hero__canvas');
if (hero) initHero(hero);
initTheme();
initHeader();
initReveal();
$$('[data-carousel]').forEach(initCarousel);
initFilters();
$$('[data-tabs]').forEach(initTabs);
initCopy();
initLightbox();
initContactForms();
initAudience();
document.querySelector('[data-print]')?.addEventListener('click', () => window.print());
