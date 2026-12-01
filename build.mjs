// =============================================================================
// Générateur du portfolio : content/ → dist/ (pages HTML statiques)
// -----------------------------------------------------------------------------
//   node build.mjs            site publié (brouillons et [À COMPLÉTER] retirés)
//   DRAFTS=1 node build.mjs   brouillons et repères visibles
//
// Mêmes sources que RémiOS : content/site.config.js, content/realisations/*.md,
// content/pages/*.md, content/veille/<sujet>/, plus content/accueil.js.
// Deux langues : le français à la racine, l'anglais sous /en/ (fichiers
// .en.md et champs « en », comme dans RémiOS ; ce qui n'est pas traduit
// s'affiche en français, avec une mention).
// =============================================================================

import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import matter from 'gray-matter';
import { Marked } from 'marked';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const CONTENT = path.join(ROOT, 'content');
const DIST = path.join(ROOT, 'dist');

// Service qui reçoit le formulaire de contact et transfère le message par e-mail
const FORM_ACTION = 'https://api.web3forms.com/submit';

// --- Langue -------------------------------------------------------------------
// Le site est construit deux fois : `lang` vaut 'fr', puis 'en'.

const LANGS = ['fr', 'en'];
let lang = 'fr';
const t = (fr, en) => (lang === 'en' ? en : fr);

// Adresse d'une page du site dans la langue en cours (les fichiers, eux,
// captures/…, docs/…, sont communs aux deux langues)
const PAGE_RE = /^\/(?:$|(?:realisations|parcours|veille|jury|mentions-legales|message-envoye)(?:\/|$))/;
const url = (p) => (lang === 'en' && PAGE_RE.test(p) ? `/en${p}` : p);

// Texte affiché dans une autre langue que la page : attribut lang
const langAttr = (textLang) => (textLang && textLang !== lang ? ` lang="${textLang}"` : '');
const untranslated = (textLang, message = 'This text has not been translated yet: it is shown in French.') =>
  lang === 'en' && textLang === 'fr' ? `<p class="note">${message}</p>` : '';

// --- Petits utilitaires -------------------------------------------------------

const esc = (s = '') =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const PLACEHOLDER = '[À COMPLÉTER';
const PENDING_SHOT = 'captures/a-venir.svg';

const MOIS = {
  fr: ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'],
  en: ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'],
};

function normDate(d) {
  if (d instanceof Date) return d.toISOString().slice(0, 10);
  return String(d ?? '');
}

// '2026-10-16' → '16 oct. 2026' ; '2026-10' → 'oct. 2026' ; '2026-09/2026-10' → 'sept. – oct. 2026'
function fmtDate(raw) {
  const m = MOIS[lang];
  const one = (s) => {
    const [y, mo, d] = s.split('-');
    if (d) return `${Number(d)} ${m[Number(mo) - 1]} ${y}`;
    if (mo) return `${m[Number(mo) - 1]} ${y}`;
    return y;
  };
  const s = normDate(raw);
  if (!s) return '';
  if (!s.includes('/')) return one(s);
  const [a, b] = s.split('/');
  if (a.slice(0, 4) === b.slice(0, 4) && a.length === 7 && b.length === 7) return `${m[Number(a.slice(5, 7)) - 1]} – ${one(b)}`;
  return `${one(a)} – ${one(b)}`;
}
const sortKey = (raw) => normDate(raw).split('/').pop().padEnd(10, '-99');

const slugify = (s) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/<[^>]+>/g, '')
    .replace(/&[a-z]+;/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Typographie française : espace insécable avant « : ; ! ? » et après « « ».
// Ne touche ni aux balises, ni au contenu de <code>, <pre>, <script>, <style>.
function typo(html) {
  let raw = 0;
  return html
    .split(/(<[^>]+>)/g)
    .map((part) => {
      if (part.startsWith('<')) {
        if (/^<(code|pre|script|style)\b/i.test(part)) raw++;
        else if (/^<\/(code|pre|script|style)>/i.test(part)) raw = Math.max(0, raw - 1);
        return part;
      }
      if (raw) return part;
      return part.replace(/ ([:;!?»])/g, ' $1').replace(/« /g, '« ');
    })
    .join('');
}

// Lien du contenu → adresse du site : captures/… → /captures/…,
// #/realisations/x (adresse de RémiOS) → /realisations/x/, /parcours/ → /en/parcours/ en anglais
function toAbs(href) {
  const hash = href.match(/^#\/(.+?)\/?$/);
  if (hash) return url(`/${hash[1]}/`);
  if (/^(https?:|mailto:|tel:|#)/.test(href)) return href;
  if (href.startsWith('/')) return url(href);
  return `/${href}`;
}
const isExternal = (href) => /^https?:/.test(href);

// Décalage d'apparition (0 à 3) : une classe .d1 à .d3 plutôt qu'un attribut
// style="--i:N", que la CSP (style-src 'self', sans 'unsafe-inline') bloquerait.
const delay = (i) => (i % 4 ? ` d${i % 4}` : '');

const ARROW = '<svg class="arrow" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M4.5 11.5 11.5 4.5M5.5 4.5h6v6"/></svg>';

function linkHtml(href, inner, { title = '', cls = '' } = {}) {
  const abs = toAbs(href);
  const ext = isExternal(abs);
  const pdf = /\.pdf$/i.test(abs);
  const download = title === 'Télécharger';
  const attrs = [`href="${esc(abs)}"`];
  if (cls) attrs.push(`class="${cls}"`);
  if (ext || pdf) attrs.push('target="_blank" rel="noopener noreferrer"');
  if (download) attrs.push('download');
  // La flèche reste collée au dernier mot (pas de flèche seule en début de ligne)
  if (ext && !cls && !inner.includes('<')) {
    const k = inner.lastIndexOf(' ');
    return `<a ${attrs.join(' ')}>${inner.slice(0, k + 1)}<span class="nowrap">${inner.slice(k + 1)}${ARROW}</span></a>`;
  }
  return `<a ${attrs.join(' ')}>${inner}${ext ? ARROW : ''}</a>`;
}

// Markdown en ligne (textes courts : accueil.js, introductions)
const inlineMd = new Marked({
  renderer: {
    link({ href, title, tokens }) {
      return linkHtml(href, this.parser.parseInline(tokens), { title });
    },
  },
});
const md = (s) => inlineMd.parseInline(String(s ?? ''));

// --- Traductions de la configuration --------------------------------------------
// Même convention que RémiOS : un champ « en » traduit les champs de son objet.

const isPlain = (v) => v !== null && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;

function deepMerge(base, over) {
  for (const [k, v] of Object.entries(over)) {
    base[k] = isPlain(v) && isPlain(base[k]) ? deepMerge(base[k], v) : v;
  }
  return base;
}

function localize(v) {
  if (Array.isArray(v)) return v.map(localize);
  if (!isPlain(v)) return v;
  const out = {};
  for (const [k, x] of Object.entries(v)) if (k !== 'en') out[k] = localize(x);
  if (lang === 'en' && isPlain(v.en)) deepMerge(out, localize(v.en));
  return out;
}

// --- Fichiers Markdown ----------------------------------------------------------

function cleanMarkdown(src, drafts) {
  let out = src.replace(/<!--[\s\S]*?-->/g, '');
  if (drafts) return out;
  out = out
    .split('\n')
    .filter((line) => !line.includes(PLACEHOLDER) && !line.includes(`](${PENDING_SHOT}`))
    .join('\n');
  // Titres de section restés vides : retirés
  const lines = out.split('\n');
  const keep = [];
  for (let i = 0; i < lines.length; i++) {
    const h = lines[i].match(/^(#{2,3}) /);
    if (h) {
      let j = i + 1;
      while (j < lines.length && lines[j].trim() === '') j++;
      const next = lines[j]?.match(/^(#{1,3}) /);
      if (j >= lines.length || (next && next[1].length <= h[1].length)) continue;
    }
    keep.push(lines[i]);
  }
  return keep.join('\n');
}

function renderBody(markdown) {
  const toc = [];
  const marked = new Marked({
    gfm: true,
    renderer: {
      image({ href, text }) {
        const src = esc(toAbs(href));
        return `<a class="zoom" href="${src}" aria-label="${t('Agrandir', 'Enlarge')} : ${esc(text)}"><img src="${src}" alt="${esc(text)}" loading="lazy" decoding="async"></a>`;
      },
      paragraph({ tokens }) {
        const inner = this.parser.parseInline(tokens);
        if (tokens.length === 1 && tokens[0].type === 'image') {
          const cap = tokens[0].title;
          return `<figure>${inner}${cap ? `<figcaption>${esc(cap)}</figcaption>` : ''}</figure>\n`;
        }
        return `<p>${inner}</p>\n`;
      },
      link({ href, title, tokens }) {
        return linkHtml(href, this.parser.parseInline(tokens), { title });
      },
      heading({ tokens, depth }) {
        const inner = this.parser.parseInline(tokens);
        const id = slugify(inner);
        if (depth === 2) toc.push({ id, text: inner });
        return `<h${depth} id="${id}">${inner}</h${depth}>\n`;
      },
    },
  });
  let html = marked.parse(markdown);
  html = html.replace(/<table>/g, '<div class="table-wrap"><table>').replace(/<\/table>/g, '</table></div>');
  return { html, toc };
}

async function readMatter(rel) {
  try {
    return matter(await fs.readFile(path.join(CONTENT, rel), 'utf8'));
  } catch {
    return null;
  }
}

// Fichier Markdown dans la langue en cours (sa traduction .en.md si elle
// existe), nettoyé. `lang` du résultat : langue réelle du texte.
async function loadMd(rel, drafts) {
  const fr = await readMatter(`${rel}.md`);
  if (!fr) return null;
  let { data, content } = fr;
  let textLang = 'fr';
  if (lang === 'en') {
    const en = await readMatter(`${rel}.en.md`);
    if (en) {
      data = { ...data, ...en.data };
      content = en.content;
      textLang = 'en';
    }
  }
  return { data, md: cleanMarkdown(content, drafts), lang: textLang };
}

// Retire la première section « ## … » (jusqu'à la suivante)
const dropFirstSection = (markdown) => markdown.replace(/^## [^\n]*\n[\s\S]*?(?=^## |(?![\s\S]))/m, '');
// Retire le premier titre « ## … » (la ligne seule)
const dropFirstHeading = (markdown) => markdown.replace(/^## [^\n]*\n/m, '');

function splitTitle(titre) {
  const m = titre.match(/^(.+?)\s+(?:—|:)\s+(.+)$/);
  return m ? { nom: m[1], sousTitre: m[2] } : { nom: titre, sousTitre: '' };
}

function firstSentences(s) {
  const re = /^.+?[.!?…](?=\s+[A-ZÀÂÉÈÊÎÔÙÛÇ]|\s*$)/s;
  const m = s.match(re);
  let out = m ? m[0] : s;
  if (out.length < 80) {
    const m2 = s.slice(out.length).trim().match(re);
    if (m2) out += ` ${m2[0]}`;
  }
  // Ligne de liste : au plus ~180 caractères, coupés à une ponctuation
  const MAX = 180;
  if (out.length > MAX) {
    const cut = Math.max(out.lastIndexOf(', ', MAX), out.lastIndexOf(' : ', MAX), out.lastIndexOf(': ', MAX), out.lastIndexOf(' ; ', MAX));
    if (cut > 90) out = `${out.slice(0, cut).replace(/[\s(]+$/, '')}…`;
  }
  return out;
}

const TYPE_IDS = ['entreprise', 'formation', 'perso'];
const typeLabel = (type) => ({ entreprise: t('Entreprise', 'Work'), formation: t('Formation', 'School'), perso: t('Perso', 'Personal') })[type] || type;
const typeGroup = (type) => ({ entreprise: t('En entreprise (1Life)', 'At work (1Life)'), formation: t('En formation', 'At school'), perso: t('Projets personnels', 'Personal projects') })[type] || type;

async function loadRealisations(drafts) {
  const dir = path.join(CONTENT, 'realisations');
  const files = (await fs.readdir(dir)).filter((f) => f.endsWith('.md') && !f.endsWith('.en.md'));
  const list = [];
  for (const f of files) {
    const page = await loadMd(`realisations/${f.replace(/\.md$/, '')}`, drafts);
    const { data } = page;
    if (data.brouillon && !drafts) continue;
    const { html, toc } = renderBody(page.md);
    const github = (page.md.match(/https:\/\/github\.com\/moreauremi\/[A-Za-z0-9._-]+/) || [])[0] || '';
    list.push({
      ...data,
      ...splitTitle(data.titre),
      slug: data.slug || f.replace(/\.md$/, ''),
      date: normDate(data.date),
      dateLabel: fmtDate(data.date),
      typeLabel: typeLabel(data.type),
      technos: (data.technos || []).filter((x) => drafts || !String(x).includes(PLACEHOLDER)),
      competences: data.competences || [],
      resumeCourt: firstSentences(data.resume || ''),
      lang: page.lang,
      github,
      html,
      toc,
    });
  }
  list.sort((a, b) => sortKey(b.date).localeCompare(sortKey(a.date)) || a.slug.localeCompare(b.slug));
  list.forEach((r, i) => (r.index = String(list.length - i).padStart(2, '0')));
  return list;
}

async function loadPages(drafts) {
  const presentation = await loadMd('pages/presentation', drafts);
  const alternance = await loadMd('pages/alternance', drafts);
  const veille = await loadMd('pages/veille', drafts);
  // Alternance : la frise (« Mon parcours ») est remplacée par les lignes dépliables
  const alt = alternance ? dropFirstSection(alternance.md).trim() : '';
  // Veille : le texte d'introduction, puis la section « Méthode »
  const v = veille?.md || '';
  const k = v.search(/^## /m);
  const lead = (k < 0 ? v : v.slice(0, k)).trim();
  const methode = k < 0 ? '' : dropFirstHeading(v.slice(k)).trim();
  return {
    presentation: presentation && { ...presentation.data, html: renderBody(presentation.md).html, lang: presentation.lang },
    alternance: alt && { html: renderBody(alt).html, lang: alternance.lang },
    veille: {
      lead: lead ? inlineMd.parseInline(lead.replace(/\n+/g, ' ')) : '',
      methode: methode ? renderBody(methode).html : '',
      lang: veille?.lang || 'fr',
    },
  };
}

// Synthèses : une par titre « ## JJ/MM/AAAA - Titre », la plus récente en haut
function parseSyntheses(markdown) {
  return markdown
    .split(/^## /m)
    .slice(1)
    .map((part) => {
      const nl = part.indexOf('\n');
      const head = (nl < 0 ? part : part.slice(0, nl)).trim();
      const body = nl < 0 ? '' : part.slice(nl + 1);
      const m = head.match(/^(\d{2})\/(\d{2})\/(\d{4})\s*[-–—]\s*(.+)$/);
      return { date: m ? `${m[3]}-${m[2]}-${m[1]}` : '', titre: m ? m[4] : head, html: renderBody(body).html };
    });
}

async function loadVeille(config, drafts) {
  const out = [];
  for (const s of config.veille?.sujets || []) {
    let data = { miseAJour: '', actualites: [] };
    try {
      data = JSON.parse(await fs.readFile(path.join(CONTENT, 'veille', s.id, 'actualites.json'), 'utf8'));
    } catch { /* sujet sans actualités */ }
    const actualites = [...data.actualites].sort((a, b) => b.date.localeCompare(a.date));
    const pourquoi = await loadMd(`veille/${s.id}/sujet`, drafts);
    const syntheses = await loadMd(`veille/${s.id}/syntheses`, drafts);
    out.push({
      ...s,
      miseAJour: data.miseAJour,
      actualites,
      items: actualites.slice(0, 6),
      pourquoi: pourquoi ? { html: renderBody(dropFirstHeading(pourquoi.md)).html, lang: pourquoi.lang } : null,
      syntheses: syntheses ? parseSyntheses(syntheses.md) : [],
      synthesesLang: syntheses?.lang || 'fr',
    });
  }
  return out;
}

// --- Gabarit commun -----------------------------------------------------------

// `path` : adresse de la page sans le préfixe de langue (/, /veille/…)
// Noms des fichiers de /assets/, avec empreinte (rempli par build())
let assets = {};

function layout({ config, title, description, kind, body, path: p = '/', active = '', head = '' }) {
  const site = (config.urlPublique || '').replace(/\/$/, '');
  const frHref = p;
  const enHref = `/en${p}`;
  const goat = config.audience?.goatcounter;
  const nav = [
    ['/realisations/', t('Réalisations', 'Projects'), 'realisations'],
    ['/parcours/', t('Parcours', 'Background'), 'parcours'],
    ['/veille/', t('Veille', 'Watch'), 'veille'],
  ];
  const current = (id) => (id === active ? ' aria-current="page"' : '');
  // Thème par défaut : sombre, sauf la vue jury (clair). Le choix du visiteur,
  // mémorisé dans son navigateur, l'emporte (theme-init.js, chargé sans defer
  // dans <head> : le thème est posé avant l'affichage, sans script en ligne).
  const theme = kind === 'jury' ? 'light' : 'dark';
  // Lien de langue : nom accessible = texte visible (« EN ») + précision masquée.
  // Un aria-label sans « EN » enfreindrait le critère WCAG 2.5.3 (relevé par axe).
  return `<!doctype html>
<html lang="${lang}" data-theme="${theme}" data-default-theme="${theme}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<script src="/assets/${assets['theme-init.js']}"></script>
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="author" content="${esc(config.identite.nom)}">
<meta name="theme-color" content="${theme === 'light' ? '#fbfaf7' : '#0b0b0a'}">
<meta name="color-scheme" content="dark light">
<link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta property="og:type" content="website">
<meta property="og:locale" content="${t('fr_FR', 'en_GB')}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
${site ? `<meta property="og:url" content="${esc(site + url(p))}">
<meta property="og:image" content="${esc(site)}/og-image.png">
<link rel="canonical" href="${esc(site + url(p))}">
<link rel="alternate" hreflang="fr" href="${esc(site + frHref)}">
<link rel="alternate" hreflang="en" href="${esc(site + enHref)}">` : ''}
${goat && config.urlPublique ? `<meta name="goatcounter" content="${esc(new URL(goat).origin)}/count" data-host="${esc(new URL(config.urlPublique).hostname)}">` : ''}
<link rel="preload" href="/fonts/ibm-plex-mono-400.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/${assets['styles.css']}">
<script type="module" src="/assets/${assets['main.js']}"></script>
${head}</head>
<body class="page-${kind}">
<a class="skip" href="#contenu">${t('Aller au contenu', 'Skip to content')}</a>
<header class="site-header">
  <div class="shell site-header__inner">
    <a class="brand" href="${url('/')}" aria-label="${esc(config.identite.nom)}, ${t('accueil', 'home')}">
      <img src="/${esc(config.identite.photo)}" alt="" width="28" height="28">
      <span>${esc(config.identite.nom)}</span>
    </a>
    <nav class="site-nav" aria-label="${t('Navigation principale', 'Main navigation')}">
      ${nav.map(([href, label, id]) => `<a class="nav-link" href="${url(href)}"${current(id)}>${label}</a>`).join('\n      ')}
      <a class="nav-link nav-link--jury" href="${url('/jury/')}"${current('jury')}>Jury</a>
      <a class="nav-link nav-link--cv" href="/${esc(config.documents.cv)}" target="_blank" rel="noopener noreferrer">CV${ARROW}</a>
      <span class="site-tools">
        ${lang === 'fr'
          ? `<a class="lang-switch" href="${enHref}" hreflang="en" lang="en">EN<span class="visually-hidden"> – English version</span></a>`
          : `<a class="lang-switch" href="${frHref}" hreflang="fr" lang="fr">FR<span class="visually-hidden"> – version française</span></a>`}
        <button type="button" class="theme-switch" data-theme-toggle
          data-label-light="${t('Passer au thème clair', 'Switch to light theme')}"
          data-label-dark="${t('Passer au thème sombre', 'Switch to dark theme')}"
          aria-label="${theme === 'light' ? t('Passer au thème sombre', 'Switch to dark theme') : t('Passer au thème clair', 'Switch to light theme')}">
          <svg class="icon-sun" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><circle cx="8" cy="8" r="3"/><path d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M3.4 12.6l1.1-1.1M11.5 4.5l1.1-1.1"/></svg>
          <svg class="icon-moon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M13.5 9.6A5.6 5.6 0 0 1 6.4 2.5a5.6 5.6 0 1 0 7.1 7.1Z"/></svg>
        </button>
      </span>
    </nav>
  </div>
</header>
<main id="contenu">
${body}
</main>
${footer(config, { frHref, enHref })}
<dialog class="lightbox" aria-label="${t('Image agrandie', 'Enlarged image')}">
  <button class="lightbox__close" type="button">${t('Fermer', 'Close')}</button>
</dialog>
</body>
</html>
`;
}

function footer(config, { frHref, enHref }) {
  const c = config.contact;
  const site = (config.urlPublique || 'https://remim.me/').replace(/\/$/, '');
  return `<footer class="site-footer">
  <div class="shell">
    <div class="data-line">
      <p class="eyebrow">${t('Cette page existe aussi en données', 'This page also exists as data')}</p>
      <div class="cmd">
        <code>curl -s ${esc(site)}/remi.json | jq</code>
        <button class="copy" type="button" data-copy="curl -s ${esc(site)}/remi.json | jq">${t('copier', 'copy')}</button>
      </div>
    </div>
    <div class="site-footer__bottom">
      <p>© ${new Date().getFullYear()} ${esc(config.identite.nom)} · ${esc(c.localisation)}</p>
      <p>
        <a class="text-link" href="${url('/jury/')}">${t('Vue rapide jury', 'Quick jury view')}</a>
        ${lang === 'fr'
          ? `<a class="text-link" href="${enHref}" hreflang="en" lang="en">English</a>`
          : `<a class="text-link" href="${frHref}" hreflang="fr" lang="fr">Français</a>`}
        <a class="text-link" href="${url('/mentions-legales/')}">${t('Mentions légales', 'Legal notice')}</a>
        ${linkHtml(config.mentionsLegales.codeSource, t('Code source', 'Source code'), { cls: 'text-link' })}
      </p>
    </div>
  </div>
</footer>`;
}

// --- Blocs partagés ---------------------------------------------------------------

function rowHtml(r, i) {
  return `<article class="row${delay(i)}" data-type="${esc(r.type)}" data-reveal>
      <div class="row__meta">
        <p class="row__index" aria-hidden="true">${r.index}</p>
        <h3><a class="row__link" href="${url(`/realisations/${r.slug}/`)}">${esc(r.nom)}</a></h3>
        <p class="row__status">${esc(r.typeLabel)} · ${esc(r.dateLabel)}</p>
      </div>
      <div class="row__content">
        <p class="row__summary"${langAttr(r.lang)}>${esc(r.resumeCourt)}</p>
        <div class="row__footer">
          <p class="tags">${r.technos.slice(0, 5).map(esc).join(' · ')}${r.technos.length > 5 ? ` · +${r.technos.length - 5}` : ''}</p>
          <ul class="link-list">
            <li><a class="text-link" href="${url(`/realisations/${r.slug}/`)}" tabindex="-1" aria-hidden="true">${t('Fiche', 'Read')}</a></li>
            ${r.github ? `<li>${linkHtml(r.github, 'Code', { cls: 'text-link' })}</li>` : ''}
          </ul>
        </div>
      </div>
    </article>`;
}

// En-tête des pages (titre de page)
function pageIntro({ eyebrow, titre, lead, leadLang }) {
  return `<header class="page-intro" data-reveal>
    <p class="eyebrow">${eyebrow}</p>
    <h1>${titre}</h1>
    ${lead ? `<div class="lead"${langAttr(leadLang)}>${lead}</div>` : ''}
  </header>`;
}

// Formulaire de contact (Web3Forms) : formulaire HTML classique, qui marche
// sans JavaScript (Web3Forms renvoie alors sur la page « Message envoyé ») ;
// avec JavaScript, il est envoyé sans quitter la page (src/main.js).
// Les champs sont dans leur <label> : pas besoin d'identifiant.
function contactForm(config) {
  const cle = config.formulaire?.cle;
  if (!cle) return '';
  const site = (config.urlPublique || '').replace(/\/$/, '');
  return `<form class="contact-form" action="${FORM_ACTION}" method="post" accept-charset="utf-8" data-contact-form
      data-sent="${esc(t('Merci, votre message a bien été envoyé. Je vous répondrai dès que possible, à l’adresse indiquée.', 'Thank you, your message has been sent. I will reply as soon as possible, to the address you gave.'))}"
      data-error="${esc(t('L’envoi a échoué. Réessayez, ou écrivez-moi directement par e-mail.', 'Sending failed. Try again, or e-mail me directly.'))}"
      data-sending="${esc(t('Envoi…', 'Sending…'))}">
    <input type="hidden" name="access_key" value="${esc(cle)}">
    <input type="hidden" name="subject" value="${esc(t('Nouveau message depuis le portfolio', 'Nouveau message depuis le portfolio (version anglaise)'))}">
    <input type="hidden" name="from_name" value="Portfolio de ${esc(config.identite.nom)}">
    ${site ? `<input type="hidden" name="redirect" value="${esc(site + url('/message-envoye/'))}">` : ''}
    <input type="checkbox" name="botcheck" class="hp" tabindex="-1" aria-hidden="true">
    <div class="form-row">
      <label class="field"><span>${t('Nom', 'Name')}</span>
        <input type="text" name="name" autocomplete="name" required maxlength="100">
      </label>
      <label class="field"><span>E-mail</span>
        <input type="email" name="email" autocomplete="email" required maxlength="200">
      </label>
    </div>
    <label class="field"><span>Message</span>
      <textarea name="message" rows="6" required maxlength="5000"></textarea>
    </label>
    <p class="field-check">
      <label><input type="checkbox" required> ${t("J'accepte que ces informations servent uniquement à me répondre.", 'I agree that this information will only be used to reply to me.')}</label>
      <a href="${url('/mentions-legales/')}#formulaire">${t('Données personnelles : voir les mentions légales', 'Personal data: see the legal notice')}</a>
    </p>
    <div class="form-actions">
      <button type="submit" class="btn">${t('Envoyer', 'Send')}</button>
      <p class="form-status" role="status" aria-live="polite"></p>
    </div>
  </form>`;
}

// Niveau d'une compétence : 4 segments et le nom du niveau
function meterHtml(config, n) {
  if (n == null) return '';
  const niveaux = config.savoirFaire.niveaux;
  const segs = [1, 2, 3, 4].map((k) => `<i class="${n >= k ? 'on' : n >= k - 0.5 ? 'half' : ''}"></i>`).join('');
  const nom = niveaux[Math.floor(n) - 1]?.nom || '';
  return `<span class="meter" role="img" aria-label="${esc(nom)}, ${String(n).replace('.', t(',', '.'))} ${t('sur', 'out of')} 4">${segs}</span><span class="lvl">${esc(nom.toLowerCase())}</span>`;
}

// --- Accueil ------------------------------------------------------------------

function pageAccueil({ config, accueil, realisations }) {
  const c = config.contact;
  const bySlug = Object.fromEntries(realisations.map((r) => [r.slug, r]));
  const h = accueil.heros;
  const niveaux = config.savoirFaire.niveaux;

  const hero = `<section class="hero" aria-label="${t("Image d'en-tête", 'Header image')}">
  <canvas class="hero__canvas" data-src="/${esc(h.image)}" data-focus="${h.focus.join(',')}" data-leds="${[...h.voyants.x, ...h.voyants.y].join(',')}" aria-hidden="true"></canvas>
  <a class="hero__caption" href="${esc(url(h.lien))}">${esc(h.legende)}<span aria-hidden="true"> →</span></a>
</section>`;

  const intro = `<section class="shell intro" aria-labelledby="nom">
  <div class="intro__id" data-reveal>
    <h1 id="nom">${esc(config.identite.nom)}</h1>
    <p class="intro__sub">${esc(accueil.intro.sousTitre)}</p>
    <p class="status"><span class="status__dot" aria-hidden="true"></span>${t('En alternance', 'Work-study')} · ${esc(c.localisation)}</p>
  </div>
  <div class="intro__text d1" data-reveal>
    ${accueil.intro.paragraphes.map((p) => `<p>${md(p)}</p>`).join('\n    ')}
    <p class="intro__mail">${t('Me contacter :', 'Get in touch:')} <a href="mailto:${esc(c.email)}">${esc(c.email)}</a></p>
  </div>
  <div class="intro__links d2" data-reveal>
    <p class="eyebrow">${t('Liens', 'Links')}</p>
    <ul class="link-list">
      <li>${linkHtml(c.github, 'GitHub', { cls: 'text-link' })}</li>
      <li>${linkHtml(c.linkedin, 'LinkedIn', { cls: 'text-link' })}</li>
      <li>${linkHtml(config.documents.cv, t('CV (PDF)', 'CV (PDF, in French)'), { cls: 'text-link' })}</li>
      <li><a class="text-link" href="${url('/jury/')}">${t('Vue rapide jury', 'Quick jury view')}</a></li>
    </ul>
  </div>
</section>`;

  const recentes = `<section class="shell section" aria-labelledby="t-recentes">
  <header class="section-head" data-reveal>
    <p class="eyebrow">01 — ${t('Réalisations', 'Projects')}</p>
    <h2 id="t-recentes">${t('Derniers projets', 'Latest projects')}</h2>
  </header>
  <div class="rows">
    ${realisations.slice(0, 3).map(rowHtml).join('\n    ')}
  </div>
  <p class="more" data-reveal><a class="text-link" href="${url('/realisations/')}">${t('Toutes les réalisations', 'All projects')} (${realisations.length}) →</a></p>
</section>`;

  const competences = `<section class="shell section" id="competences" aria-labelledby="t-competences">
  <header class="section-head" data-reveal>
    <p class="eyebrow">02 — ${t('Compétences', 'Skills')}</p>
    <h2 id="t-competences">${t('Ce que je sais faire', 'What I can do')}</h2>
    <p class="section-lead">${t('Des niveaux honnêtes, sur une échelle de 1 à 4 :', 'Honest levels, on a scale from 1 to 4:')} ${niveaux.map((n, i) => `<span class="legend"><b>${i + 1}</b> ${esc(n.nom.toLowerCase())}</span>`).join(', ')}.</p>
  </header>
  <div class="rows">
    ${config.savoirFaire.domaines.map((d, i) => `<div class="row row--skills${delay(i % 3)}" data-reveal>
      <div class="row__meta"><h3>${esc(d.nom)}</h3></div>
      <ul class="skills">
        ${d.items.map((it) => `<li><span class="skill">${esc(it.nom)}</span>${meterHtml(config, it.niveau)}</li>`).join('\n        ')}
      </ul>
    </div>`).join('\n    ')}
  </div>
</section>`;

  const certs = [...config.certifications].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const certifications = `<section class="shell section" id="certifications" aria-labelledby="t-certifications">
  <header class="section-head" data-reveal>
    <p class="eyebrow">03 — Certifications</p>
    <h2 id="t-certifications">${t('Badges et formations', 'Badges and training')}</h2>
  </header>
  <ul class="certs" data-reveal>
    ${certs.map((ct) => `<li class="cert">
      <span class="cert__date">${esc(fmtDate(ct.date))}</span>
      <span class="cert__main">
        <span class="cert__title">${esc(ct.titre)}${ct.statut === 'en cours' ? ` <span class="pill">${t('en cours', 'in progress')}</span>` : ''}</span>
        <span class="cert__org">${esc(ct.organisme)}${ct.detail ? ` · ${esc(ct.detail)}` : ''}</span>
      </span>
      <span class="cert__links">
        ${ct.fiche && bySlug[ct.fiche] ? `<a class="text-link" href="${url(`/realisations/${ct.fiche}/`)}">${t('Fiche', 'Project')}</a>` : ''}
        ${ct.lien ? linkHtml(ct.lien, t('Vérifier', 'Verify'), { cls: 'text-link' }) : ''}
        ${ct.justificatif ? linkHtml(ct.justificatif, 'PDF', { cls: 'text-link' }) : ''}
      </span>
    </li>`).join('\n    ')}
  </ul>
</section>`;

  const form = contactForm(config);
  const contact = `<section class="shell section contact" id="contact" aria-labelledby="t-contact">
  <p class="eyebrow" data-reveal>04 — Contact</p>
  <h2 id="t-contact" data-reveal>${esc(accueil.contact.titre)}</h2>
  <p class="section-lead" data-reveal>${md(accueil.contact.texte)}</p>
  <p class="contact__mail" data-reveal>
    <a href="mailto:${esc(c.email)}">${esc(c.email)}</a>
    <button class="copy" type="button" data-copy="${esc(c.email)}">${t('copier', 'copy')}</button>
  </p>
  <ul class="link-list" data-reveal>
    <li>${linkHtml(c.github, 'GitHub', { cls: 'text-link' })}</li>
    <li>${linkHtml(c.linkedin, 'LinkedIn', { cls: 'text-link' })}</li>
    <li>${linkHtml(config.documents.cv, t('CV (PDF)', 'CV (PDF, in French)'), { cls: 'text-link' })}</li>
  </ul>
  ${form ? `<div class="contact__form" data-reveal>
    <h3 class="list-label">${t('ou écrire un message', 'or send a message')}</h3>
    ${form}
  </div>` : ''}
</section>`;

  return [hero, intro, recentes, competences, certifications, contact].join('\n\n');
}

// --- Page Réalisations ----------------------------------------------------------

function pageRealisations({ accueil, realisations }) {
  const bySlug = Object.fromEntries(realisations.map((r) => [r.slug, r]));
  const selection = accueil.selection.filter((f) => bySlug[f.slug]);
  const ficheHref = (r) => url(`/realisations/${r.slug}/`);
  const links = (f, r) => `<ul class="link-list">
        <li><a class="text-link" href="${ficheHref(r)}">${t('Lire la fiche', 'Read more')}</a></li>
        ${(f.liens || []).map((l) => `<li>${linkHtml(l.url, esc(l.texte), { cls: 'text-link' })}</li>`).join('')}
      </ul>`;

  // Réalisation mise en avant avec captures : grand carrousel
  const withImages = selection.filter((f) => f.images?.length).map((f, n) => {
    const r = bySlug[f.slug];
    const slides = f.images
      .map((im) => `<figure class="carousel__slide" data-fit="${im.fit || 'contain'}"><img src="/${esc(im.src)}" alt="${esc(im.alt)}" loading="${n === 0 ? 'eager' : 'lazy'}" decoding="async"></figure>`)
      .join('');
    const dots = f.images.map((_, i) => `<button type="button" class="carousel__dot" aria-label="Image ${i + 1} ${t('sur', 'of')} ${f.images.length}"${i === 0 ? ' aria-current="true"' : ''}></button>`).join('');
    return `<article class="feature" data-reveal>
    <div class="carousel" data-carousel>
      <div class="carousel__track" tabindex="0" role="group" aria-roledescription="${t('carrousel', 'carousel')}" aria-label="${t('Captures', 'Screenshots')} : ${esc(f.nom)}">${slides}</div>
      ${f.images.length > 1 ? `<button type="button" class="carousel__btn carousel__btn--prev" aria-label="${t('Image précédente', 'Previous image')}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5"/></svg></button>
      <button type="button" class="carousel__btn carousel__btn--next" aria-label="${t('Image suivante', 'Next image')}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5"/></svg></button>
      <div class="carousel__dots">${dots}</div>` : ''}
    </div>
    <div class="feature__text">
      <p class="feature__meta">${esc(r.typeLabel)} · ${esc(r.dateLabel)}</p>
      <p class="feature__lead"><a href="${ficheHref(r)}"><strong>${esc(f.nom)}</strong></a> – ${md(f.accroche)}</p>
      <p class="feature__detail">${md(f.detail)}</p>
      ${links(f, r)}
    </div>
  </article>`;
  });

  // Réalisations mises en avant sans captures : cartes de texte, deux par ligne
  const textOnly = selection.filter((f) => !f.images?.length).map((f, i) => {
    const r = bySlug[f.slug];
    return `<article class="feature feature--text${delay(i)}" data-reveal>
      <p class="feature__meta">${esc(r.typeLabel)} · ${esc(r.dateLabel)}</p>
      <h3 class="feature__title"><a href="${ficheHref(r)}">${esc(f.nom)}</a></h3>
      <p class="feature__lead">${md(f.accroche)}</p>
      <p class="feature__detail">${md(f.detail)}</p>
      ${links(f, r)}
    </article>`;
  });

  const counts = realisations.reduce((acc, r) => ((acc[r.type] = (acc[r.type] || 0) + 1), acc), {});
  const filters = [['tout', t('Tout', 'All'), realisations.length], ...TYPE_IDS.filter((x) => counts[x]).map((x) => [x, typeLabel(x), counts[x]])];

  return `<div class="shell page">
  ${pageIntro({
    eyebrow: t('Travail', 'Work'),
    titre: t('Réalisations', 'Projects'),
    lead: t(
      "En entreprise, en cours et chez moi : de l'ERP Open-Prod chez 1Life aux serveurs de la salle de TP, jusqu'à mon homelab.",
      'At work, at school and at home: from the Open-Prod ERP at 1Life to the lab room servers, all the way to my homelab.',
    ),
  })}
  <section class="page-section" aria-labelledby="t-une">
    <h2 class="list-label" id="t-une" data-reveal>${t('À la une', 'Featured')}</h2>
    ${withImages.join('\n  ')}
    ${textOnly.length ? `<div class="feature-grid">\n    ${textOnly.join('\n    ')}\n  </div>` : ''}
  </section>
  <section class="page-section archive" aria-labelledby="t-toutes">
    <div class="archive__head" data-reveal>
      <h2 class="list-label" id="t-toutes">${t('Toutes les réalisations', 'All projects')}</h2>
      <div class="chips" role="group" aria-label="${t('Filtrer les réalisations', 'Filter projects')}">
        ${filters.map(([id, label, n], i) => `<button type="button" class="chip" data-filter="${id}" aria-pressed="${i === 0}">${label}<span>${n}</span></button>`).join('\n        ')}
      </div>
    </div>
    <div class="rows">
    ${realisations.map(rowHtml).join('\n    ')}
    </div>
  </section>
</div>`;
}

// --- Page Parcours --------------------------------------------------------------

function jobHtml(j) {
  return !j.puces?.length && !j.ville && !j.technos
    ? `<div class="job job--static">
      <div class="job__summary">
        <span class="job__co">${esc(j.lieu)}</span>
        <span class="job__role">${esc(j.poste)}</span>
        <span class="job__dates">${esc(j.dates)}</span>
      </div>
    </div>`
    : `<details class="job"${j.ouvert ? ' open' : ''}>
      <summary class="job__summary">
        <span class="job__co">${esc(j.lieu)}</span>
        <span class="job__role">${esc(j.poste)}</span>
        <span class="job__dates">${esc(j.dates)}</span>
      </summary>
      <div class="job__body">
        ${j.ville ? `<p class="job__place">${esc(j.ville)}</p>` : ''}
        ${j.puces?.length ? `<ul class="bullets">${j.puces.map((p) => `<li>${md(p)}</li>`).join('')}</ul>` : ''}
        ${j.technos ? `<p class="job__tech">${t('outils', 'tools')} : ${esc(j.technos)}</p>` : ''}
      </div>
    </details>`;
}

function pageParcours({ accueil, pages }) {
  const alt = pages.alternance;
  return `<div class="shell page">
  ${pageIntro({
    eyebrow: t('Parcours', 'Background'),
    titre: t('Du service en salle au conseil ERP', 'From serving tables to ERP consulting'),
    lead: t("D'abord le client, puis l'outil qui le sert.", 'The customer first, then the tool that serves them.'),
  })}
  <div class="page-section jobs d1" data-reveal>
    <h2 class="list-label">${t('expérience', 'experience')}</h2>
    ${accueil.experience.map(jobHtml).join('\n    ')}
    <h2 class="list-label">${t('formation', 'education')}</h2>
    ${accueil.formation.map(jobHtml).join('\n    ')}
  </div>
  ${alt ? `<section class="page-section" aria-labelledby="t-alternance">
    <header class="section-head" data-reveal>
      <p class="eyebrow">${t('En détail', 'In detail')}</p>
      <h2 id="t-alternance">${t("L'alternance chez 1Life", 'Work-study at 1Life')}</h2>
    </header>
    ${untranslated(alt.lang)}
    <div class="prose prose--flush"${langAttr(alt.lang)} data-reveal>
      ${alt.html}
    </div>
  </section>` : ''}
</div>`;
}

// --- Page Veille ----------------------------------------------------------------

function synthesesHtml(s) {
  if (!s.syntheses.length) return `<p class="empty">${t('Première synthèse à venir.', 'First synthesis coming soon.')}</p>`;
  return `${untranslated(s.synthesesLang, 'My syntheses are written in French and have not been translated yet.')}
      <div class="synths"${langAttr(s.synthesesLang)}>
        ${s.syntheses.map((x, i) => `<details class="job synth"${i === 0 ? ' open' : ''}>
          <summary class="job__summary">
            <span class="job__dates synth__date">${esc(fmtDate(x.date))}</span>
            <span class="job__co synth__title">${esc(x.titre)}</span>
          </summary>
          <div class="job__body prose prose--flush prose--small">${x.html}</div>
        </details>`).join('\n        ')}
      </div>`;
}

function newsHtml(items) {
  return `<ul class="news"${langAttr('fr')}>
        ${items.map((a) => `<li>
          <p class="news__meta">${esc(fmtDate(a.date))} · ${esc(a.source)}</p>
          <p class="news__title">${/^https?:\/\//i.test(a.url) ? linkHtml(a.url, esc(a.titre)) : esc(a.titre)}</p>
          <p class="news__sum">${esc(a.resume)}</p>
        </li>`).join('\n        ')}
      </ul>`;
}

function pageVeille({ veille, pages, nbFlux }) {
  const v = pages.veille;
  return `<div class="shell page">
  ${pageIntro({ eyebrow: t('Veille technologique', 'Technology watch'), titre: t('Ce que je surveille', 'What I keep an eye on'), lead: v.lead, leadLang: v.lang })}
  <section class="page-section tabs" data-tabs aria-label="${t('Sujets de veille', 'Watch topics')}">
    <div class="chips" role="tablist" aria-label="${t('Sujets de veille', 'Watch topics')}" data-reveal>
      ${veille.map((s, i) => `<button type="button" class="chip" role="tab" id="tab-${esc(s.id)}" aria-controls="panel-${esc(s.id)}" aria-selected="${i === 0}"${i ? ' tabindex="-1"' : ''}>${esc(s.nom)}</button>`).join('\n      ')}
    </div>
    ${veille.map((s, i) => `<div class="tabpanel" role="tabpanel" id="panel-${esc(s.id)}" aria-labelledby="tab-${esc(s.id)}"${i ? ' hidden' : ''} data-reveal>
      <p class="tabpanel__subject">${esc(s.sujet)}<span>${t('mis à jour le', 'updated')} ${esc(fmtDate(s.miseAJour))}</span></p>
      ${s.pourquoi ? `<div class="tabpanel__why">
        <h2 class="list-label">${t('pourquoi ce sujet', 'why this topic')}</h2>
        <div>${untranslated(s.pourquoi.lang)}<div class="prose prose--flush prose--small"${langAttr(s.pourquoi.lang)}>${s.pourquoi.html}</div></div>
      </div>` : ''}
      <h2 class="list-label tabpanel__label">${t('mes synthèses', 'my syntheses')} (${s.syntheses.length})</h2>
      ${synthesesHtml(s)}
      <h2 class="list-label tabpanel__label">${t('dernières actualités', 'latest news')}</h2>
      <p class="note">${t("Résumés rédigés par une IA : l'article d'origine fait foi.", 'Summaries written by an AI, in French, from French-language sources: the original article prevails.')}</p>
      ${newsHtml(s.items)}
      <p class="job__tech sources">${t('sources suivies', 'sources followed')} : ${s.flux.map((f) => esc(f.nom)).join(' · ')}</p>
    </div>`).join('\n    ')}
  </section>
  ${v.methode ? `<section class="page-section" aria-labelledby="t-methode">
    <header class="section-head" data-reveal>
      <p class="eyebrow">${t('Méthode', 'Method')}</p>
      <h2 id="t-methode">${t('Comment je fais ma veille', 'How I run my technology watch')}</h2>
      <p class="section-lead">${t(`${nbFlux} flux RSS, lus et triés automatiquement chaque lundi.`, `${nbFlux} RSS feeds, read and sorted automatically every Monday.`)}</p>
    </header>
    ${untranslated(v.lang)}
    <div class="prose prose--flush"${langAttr(v.lang)} data-reveal>
      ${v.methode}
    </div>
  </section>` : ''}
</div>`;
}

// --- Fiche d'une réalisation --------------------------------------------------

// Version courte (content/fiches.js) : le projet, l'architecture, la stack et
// pourquoi. Sans version courte, la fiche complète de RémiOS s'affiche.
function ficheCourte(fiche, ficheLang) {
  const schema = fiche.schema?.src
    ? `<figure><a class="zoom" href="/${esc(fiche.schema.src)}" aria-label="${t('Agrandir', 'Enlarge')} : ${esc(fiche.schema.alt)}"><img src="/${esc(fiche.schema.src)}" alt="${esc(fiche.schema.alt)}" loading="lazy" decoding="async"></a></figure>`
    : '';
  return `<div class="prose d2"${langAttr(ficheLang)} data-reveal>
    <h2 id="projet">${t('Le projet', 'The project')}</h2>
    <p>${md(fiche.projet)}</p>
    <h2 id="architecture">Architecture</h2>
    <ul>${fiche.architecture.map((x) => `<li>${md(x)}</li>`).join('')}</ul>
    ${schema}
    <h2 id="stack">${t('La stack, et pourquoi', 'The stack, and why')}</h2>
    <dl class="stack">${fiche.stack.map(([nom, why]) => `<div><dt>${esc(nom)}</dt><dd>${md(why)}</dd></div>`).join('')}</dl>
  </div>`;
}

function pageFiche({ config, r, fiche, ficheLang, prev, next }) {
  const libelles = Object.fromEntries(config.competences.map((c) => [c.code, c.libelle]));
  const comps = r.competences.filter((c) => libelles[c]);
  const liens = fiche?.liens?.length
    ? fiche.liens.map((l) => linkHtml(l.url, esc(l.texte)))
    : r.github ? [linkHtml(r.github, esc(r.github.replace('https://', '')))] : [];
  return `<article class="shell fiche">
  <a class="back" href="${url('/realisations/')}"><span aria-hidden="true">←</span> ${t('Réalisations', 'Projects')}</a>
  <header class="page-intro" data-reveal>
    <p class="eyebrow">${esc(r.typeLabel)} · ${esc(r.dateLabel)}</p>
    <h1${langAttr(r.lang)}>${esc(r.nom)}</h1>
    ${r.sousTitre ? `<p class="page-intro__sub"${langAttr(r.lang)}>${esc(r.sousTitre)}</p>` : ''}
    ${fiche ? '' : `<p class="lead"${langAttr(r.lang)}>${esc(r.resume)}</p>`}
  </header>
  <dl class="meta d1" data-reveal>
    ${r.statut ? `<div><dt>${t('Statut', 'Status')}</dt><dd${langAttr(r.lang)}>${esc(r.statut)}</dd></div>` : ''}
    ${comps.length ? `<div><dt>${t('Compétences', 'Skills')}</dt><dd class="comps-inline">${comps.map((c) => `<abbr title="${esc(libelles[c])}">${esc(c)}</abbr>`).join(' · ')}</dd></div>` : ''}
    ${liens.length ? `<div><dt>${t('Liens', 'Links')}</dt><dd class="meta-links">${liens.join('')}</dd></div>` : ''}
  </dl>
  ${fiche
    ? ficheCourte(fiche, ficheLang)
    : `${untranslated(r.lang, 'This page has not been translated yet: it is shown in French.')}
  <div class="prose d2"${langAttr(r.lang)} data-reveal>
    ${r.html}
  </div>`}
  <nav class="pager" aria-label="${t('Autres réalisations', 'Other projects')}">
    ${prev ? `<a href="${url(`/realisations/${prev.slug}/`)}" class="pager__prev"><span>← ${t('Précédente', 'Previous')}</span>${esc(prev.nom)}</a>` : '<span></span>'}
    ${next ? `<a href="${url(`/realisations/${next.slug}/`)}" class="pager__next"><span>${t('Suivante', 'Next')} →</span>${esc(next.nom)}</a>` : '<span></span>'}
  </nav>
</article>`;
}

// --- Vue rapide jury ------------------------------------------------------------
// Une version classique du portfolio pour l'épreuve E5 : fond clair, aucune
// animation, tout le contenu sur une seule page, imprimable.

function pageJury({ config, accueil, realisations, veille, pages }) {
  const c = config.contact;
  // Lignes du neofetch : utilisateur, formation, école, alternance, poste, promo, base
  const neo = (config.neofetch || []).map(([, v]) => v);
  const sub = neo.slice(1, 6).filter(Boolean).map(esc).join(' · ');
  const pres = pages.presentation;
  const lettre = pres?.lettre || {};
  const competencesLib = config.competences;

  const parts = [];
  const part = (id, titre, body) => parts.push({ id, titre, body });

  part('presentation', t('Présentation', 'About me'), `${untranslated(pres?.lang)}
    <div class="letter"${langAttr(pres?.lang)}>
      <div class="letter__head">
        <img src="/${esc(config.identite.photo)}" alt="${esc(config.identite.nom)}" width="72" height="72">
        <p>${lettre.destinataire ? `${esc(lettre.destinataire)}<br>` : ''}${lettre.date ? esc(lettre.date) : ''}</p>
      </div>
      ${lettre.objet ? `<p><strong>${t('Objet :', 'Subject:')}</strong> ${esc(lettre.objet)}</p>` : ''}
      <div class="prose prose--flush">${pres?.html || ''}</div>
      ${lettre.formule ? `<p>${esc(lettre.formule)}</p>` : ''}
      <p class="letter__sign"><strong>${esc(config.identite.nom)}</strong>${(lettre.signataire || []).map((l) => `<br>${esc(l)}`).join('')}</p>
    </div>`);

  const jobs = (list) => list.map((j) => `<li>
        <p><strong>${esc(j.lieu)}</strong>${j.poste ? ` — ${esc(j.poste)}` : ''} <span class="jury-date">${esc(j.dates)}${j.ville ? ` · ${esc(j.ville)}` : ''}</span></p>
        ${j.puces?.length ? `<ul>${j.puces.map((p) => `<li>${md(p)}</li>`).join('')}</ul>` : ''}
      </li>`).join('');
  part('parcours', t('Alternance et parcours', 'Work-study and background'), `
    <h3>${t('Expérience', 'Experience')}</h3>
    <ul class="jury-list">${jobs(accueil.experience)}</ul>
    <h3>${t('Formation', 'Education')}</h3>
    <ul class="jury-list">${jobs(accueil.formation)}</ul>
    ${pages.alternance ? `${untranslated(pages.alternance.lang)}<div class="prose prose--flush jury-prose"${langAttr(pages.alternance.lang)}>${pages.alternance.html}</div>` : ''}`);

  part('realisations', t('Réalisations', 'Projects'), TYPE_IDS.map((type) => {
    const items = realisations.filter((r) => r.type === type);
    if (!items.length) return '';
    return `<h3>${typeGroup(type)}</h3>
      <ul class="jury-list">${items.map((r) => `<li${langAttr(r.lang)}>
        <p><a href="${url(`/realisations/${r.slug}/`)}"><strong>${esc(r.titre)}</strong></a> <span class="jury-date">${esc(r.dateLabel)}${r.statut ? ` · ${esc(r.statut)}` : ''}</span></p>
        <p>${esc(r.resume)}</p>
        <p class="jury-meta">${t('Outils', 'Tools')} : ${r.technos.map(esc).join(', ')}${r.competences.length ? ` · ${t('Compétences', 'Skills')} : ${r.competences.map(esc).join(', ')}` : ''}</p>
      </li>`).join('')}</ul>`;
  }).join(''));

  part('competences', t('Compétences', 'Skills'), `
    <p>${t('Niveaux :', 'Levels:')} ${config.savoirFaire.niveaux.map((n, i) => `<strong>${i + 1}. ${esc(n.nom)}</strong> (${esc(n.description)})`).join(', ')}.</p>
    <div class="table-wrap"><table>
      <thead><tr><th scope="col">${t('Domaine', 'Area')}</th><th scope="col">${t('Compétence', 'Skill')}</th><th scope="col">${t('Niveau', 'Level')}</th></tr></thead>
      <tbody>${config.savoirFaire.domaines.map((d) => d.items.map((it, k) => `<tr>${k === 0 ? `<th scope="rowgroup" rowspan="${d.items.length}">${esc(d.nom)}</th>` : ''}<td>${esc(it.nom)}</td><td>${it.niveau == null ? '' : `${esc(config.savoirFaire.niveaux[Math.floor(it.niveau) - 1]?.nom || '')} (${String(it.niveau).replace('.', t(',', '.'))}/4)`}</td></tr>`).join('')).join('')}</tbody>
    </table></div>`);

  part('synthese', t('Tableau de synthèse E5', 'E5 summary table'), `
    <p>${t(
      'Tableau croisé généré à partir des fiches : chaque ligne est une réalisation, chaque colonne une compétence du référentiel (bloc 1).',
      'Cross-reference table generated from the project pages: each row is a project, each column a skill of the BTS SIO framework (block 1 of the E5 exam).',
    )}${config.documents.synthese ? ` ${linkHtml(config.documents.synthese, t('Document officiel (PDF)', 'Official document (PDF, in French)'))}` : ''}</p>
    <div class="table-wrap"><table class="matrix">
      <thead><tr><th scope="col">${t('Réalisation', 'Project')}</th>${competencesLib.map((x) => `<th scope="col"><abbr title="${esc(x.libelle)}">${esc(x.code)}</abbr></th>`).join('')}</tr></thead>
      <tbody>${realisations.map((r) => `<tr><th scope="row"><a href="${url(`/realisations/${r.slug}/`)}"${langAttr(r.lang)}>${esc(r.nom)}</a></th>${competencesLib.map((x) => (r.competences.includes(x.code) ? `<td><span aria-hidden="true">✓</span><span class="visually-hidden">${t('oui', 'yes')}</span></td>` : `<td><span class="visually-hidden">${t('non', 'no')}</span></td>`)).join('')}</tr>`).join('')}</tbody>
    </table></div>
    <dl class="jury-legend">${competencesLib.map((x) => `<div><dt>${esc(x.code)}</dt><dd>${esc(x.libelle)}${x.criteres?.length ? `<ul>${x.criteres.map((cr) => `<li>${esc(cr)}</li>`).join('')}</ul>` : ''}</dd></div>`).join('')}</dl>`);

  part('veille', t('Veille technologique', 'Technology watch'), `
    ${pages.veille.lead ? `<p${langAttr(pages.veille.lang)}>${pages.veille.lead}</p>` : ''}
    ${pages.veille.methode ? `<div class="prose prose--flush jury-prose"${langAttr(pages.veille.lang)}>${pages.veille.methode}</div>` : ''}
    ${veille.map((s) => `<h3>${esc(s.nom)} — ${esc(s.sujet)}</h3>
      ${s.pourquoi ? `<div class="prose prose--flush jury-prose"${langAttr(s.pourquoi.lang)}>${s.pourquoi.html}</div>` : ''}
      <h4>${t('Mes synthèses', 'My syntheses')} (${s.syntheses.length})</h4>
      ${s.syntheses.length ? `${untranslated(s.synthesesLang, 'My syntheses are written in French and have not been translated yet.')}<div${langAttr(s.synthesesLang)}>${s.syntheses.map((x) => `<article class="jury-synth"><p><strong>${esc(x.titre)}</strong> <span class="jury-date">${esc(fmtDate(x.date))}</span></p><div class="prose prose--flush jury-prose">${x.html}</div></article>`).join('')}</div>` : `<p>${t('Première synthèse à venir.', 'First synthesis coming soon.')}</p>`}
      <h4>${t('Dernières actualités', 'Latest news')}</h4>
      <ul class="jury-news"${langAttr('fr')}>${s.items.slice(0, 3).map((a) => `<li>${esc(fmtDate(a.date))} · ${esc(a.source)} — ${/^https?:\/\//i.test(a.url) ? linkHtml(a.url, esc(a.titre)) : esc(a.titre)}</li>`).join('')}</ul>`).join('')}`);

  const certs = [...config.certifications].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  part('certifications', t('Certifications et formations', 'Certifications and training'), `
    <ul class="jury-list">${certs.map((ct) => `<li>
      <p><strong>${esc(ct.titre)}</strong> — ${esc(ct.organisme)} <span class="jury-date">${esc(fmtDate(ct.date))}${ct.statut ? ` · ${esc(ct.statut === 'en cours' ? t('en cours', 'in progress') : t('obtenue', 'obtained'))}` : ''}</span></p>
      ${ct.description ? `<p>${esc(ct.description)}</p>` : ''}
      ${ct.lien || ct.justificatif ? `<p class="jury-meta">${[ct.lien && linkHtml(ct.lien, t('Vérifier le badge', 'Verify the badge')), ct.justificatif && linkHtml(ct.justificatif, t('Justificatif (PDF)', 'Certificate (PDF)'))].filter(Boolean).join(' · ')}</p>` : ''}
    </li>`).join('')}</ul>`);

  part('contact', t('CV et contact', 'CV and contact'), `
    <dl class="jury-contact">
      ${c.disponibilite ? `<div><dt>${t('Disponibilité', 'Availability')}</dt><dd>${esc(c.disponibilite)}</dd></div>` : ''}
      <div><dt>${t('Localisation', 'Location')}</dt><dd>${esc(c.localisation)}</dd></div>
      <div><dt>E-mail</dt><dd><a href="mailto:${esc(c.email)}">${esc(c.email)}</a></dd></div>
      <div><dt>GitHub</dt><dd>${linkHtml(c.github, esc(c.github.replace('https://', '')))}</dd></div>
      <div><dt>LinkedIn</dt><dd>${linkHtml(c.linkedin, esc(c.linkedin.replace('https://www.', '')))}</dd></div>
      <div><dt>CV</dt><dd>${linkHtml(config.documents.cv, t('Télécharger mon CV (PDF)', 'Download my CV (PDF, in French)'))}</dd></div>
    </dl>
    ${contactForm(config)}`);

  const built = fmtDate(new Date().toISOString().slice(0, 10));
  return `<div class="shell jury">
  <header class="jury-head">
    <p class="eyebrow">${t('Portfolio BTS SIO option SISR · épreuve E5 · vue rapide jury', 'BTS SIO portfolio, SISR option · E5 exam · quick jury view')}</p>
    <h1>${esc(config.identite.nom)}</h1>
    <p class="jury-sub">${sub}</p>
    <div class="jury-actions">
      <button type="button" class="btn" data-print>${t('Imprimer', 'Print')}</button>
      <a class="btn btn--ghost" href="${url('/')}">${t('Version interactive', 'Interactive version')}</a>
    </div>
    <nav class="jury-toc" aria-label="${t('Sommaire', 'Contents')}">
      <ol>${parts.map((x) => `<li><a href="#jury-${x.id}">${x.titre}</a></li>`).join('')}</ol>
    </nav>
  </header>
  ${parts.map((x) => `<section class="jury-part" aria-labelledby="jury-${x.id}">
    <h2 id="jury-${x.id}">${x.titre}</h2>
    ${x.body}
  </section>`).join('\n  ')}
  <p class="jury-foot">${t(`Page générée le ${built}.`, `Page generated on ${built}.`)} <a href="${url('/mentions-legales/')}">${t('Mentions légales', 'Legal notice')}</a></p>
</div>`;
}

// --- Mentions légales, message envoyé, 404 -------------------------------------

function pageMentions(config) {
  const m = config.mentionsLegales;
  const c = config.contact;
  const nom = esc(config.identite.nom);
  const mail = `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>`;
  const l = (href, label) => linkHtml(href, label);
  const audience = Boolean(config.audience?.goatcounter);
  const form = Boolean(config.formulaire?.cle);
  return `<article class="shell fiche">
  <a class="back" href="${url('/')}"><span aria-hidden="true">←</span> ${t('Accueil', 'Home')}</a>
  <header class="page-intro">
    <p class="eyebrow">Informations</p>
    <h1>${t('Mentions légales', 'Legal notice')}</h1>
  </header>
  <div class="prose">
    <h2 id="editeur">${t('Éditeur du site', 'Publisher')}</h2>
    <p>${t(
      `Ce site est le portfolio personnel de ${nom}, étudiant en BTS SIO, publié à titre non professionnel.`,
      `This website is the personal portfolio of ${nom}, a BTS SIO student, published on a non-professional basis.`,
    )}</p>
    <ul>
      <li>${t('Responsable de la publication :', 'Publication manager:')} ${nom}</li>
      <li>${t('Contact :', 'Contact:')} ${mail}</li>
    </ul>
    <h2 id="hebergement">${t('Hébergement', 'Hosting')}</h2>
    <p>${esc(m.hebergeur.nom)}<br>${esc(m.hebergeur.adresse)}<br>${t('Contact :', 'Contact:')} ${mail}</p>
    ${m.intermediaire ? `<p>${t(
      `Le site passe par ${esc(m.intermediaire.nom)} (${esc(m.intermediaire.adresse)}), intermédiaire technique qui le protège et le met en cache (CDN), et le relie au serveur par un tunnel chiffré : voir sa ${l(m.intermediaire.confidentialite, 'politique de confidentialité')}.`,
      `The website goes through ${esc(m.intermediaire.nom)} (${esc(m.intermediaire.adresse)}), a technical intermediary that protects and caches it (CDN) and connects it to the server through an encrypted tunnel: see its ${l(m.intermediaire.confidentialite, 'privacy policy')}.`,
    )}</p>` : ''}
    <h2 id="propriete">${t('Propriété intellectuelle', 'Intellectual property')}</h2>
    <p>${t(
      `Les textes, photos, captures d'écran et documents (CV, documentations) de ce site appartiennent à ${nom} : leur reproduction nécessite son accord.`,
      `The texts, photos, screenshots and documents (CV, documentation) on this website belong to ${nom}: they may not be reproduced without permission.`,
    )}</p>
    <p>${t(
      `Le code source du site est publié sous licence MIT, qui en autorise la réutilisation : ${l(m.codeSource, 'code source')}.`,
      `The source code of the website is published under the MIT licence, which allows it to be reused: ${l(m.codeSource, 'source code')}.`,
    )}</p>
    <h2 id="credits">${t('Crédits', 'Credits')}</h2>
    <ul>
      <li>${t('Police IBM Plex Mono : © IBM Corp., licence SIL Open Font License 1.1, hébergée par le site lui-même.', 'IBM Plex Mono font: © IBM Corp., SIL Open Font License 1.1, hosted by the website itself.')}</li>
      <li>${t(`Image d'en-tête : photo de la baie du POD02 prise par ${nom}, redessinée en trame de points.`, `Header image: a photo of the POD02 rack taken by ${nom}, redrawn as a dot screen.`)}</li>
      <li>${t('Outils de fabrication du site, non envoyés aux visiteurs : marked et gray-matter, sous licence MIT.', 'Tools used to build the website, never sent to visitors: marked and gray-matter, under the MIT licence.')}</li>
    </ul>
    <h2 id="donnees">${t('Données personnelles et cookies', 'Personal data and cookies')}</h2>
    <p>${t(
      `Ce site ne dépose aucun cookie${audience ? '' : ", n'utilise aucun outil de mesure d'audience"} et ne charge aucune ressource extérieure (police, script, image).`,
      `This website sets no cookies${audience ? '' : ', uses no audience measurement tool'} and loads no external resources (fonts, scripts, images).`,
    )}</p>
    <p id="journaux">${t(
      `Pour la sécurité du serveur, chaque visite est inscrite dans un journal technique (date, page demandée, navigateur), avec une adresse IP tronquée qui ne permet pas d'identifier le visiteur. Ces journaux sont effacés au bout de ${m.journaux?.jours || 14} jours.`,
      `For the security of the server, each visit is written to a technical log (date, page requested, browser), with a truncated IP address that cannot identify the visitor. These logs are deleted after ${m.journaux?.jours || 14} days.`,
    )}${m.intermediaire ? ` ${t(
      `${esc(m.intermediaire.nom)} traite aussi l'adresse IP complète des visiteurs, pour acheminer les pages et protéger le site.`,
      `${esc(m.intermediaire.nom)} also processes visitors’ full IP addresses, to deliver the pages and protect the website.`,
    )}` : ''}</p>
    ${audience ? `<h2 id="audience">${t("Mesure d'audience", 'Audience measurement')}</h2>
    <p>${t(
      `Pour connaître la fréquentation du site, chaque page consultée est comptée avec GoatCounter, un outil de statistiques open source qui ne dépose aucun cookie et ne conserve ni l'adresse IP ni d'identifiant des visiteurs. Seuls des totaux sont enregistrés : page consultée, date, site d'origine, navigateur, système, taille d'écran et pays. Voir sa ${l('https://www.goatcounter.com/help/privacy', 'politique de confidentialité')}.`,
      `To know how often the website is visited, each page viewed is counted with GoatCounter, an open-source analytics tool that sets no cookies and keeps neither the IP address nor any identifier of visitors. Only totals are recorded: page viewed, date, referring site, browser, operating system, screen size and country. See its ${l('https://www.goatcounter.com/help/privacy', 'privacy policy')}.`,
    )}</p>
    <p>${t(
      'Les navigateurs réglés pour demander à ne pas être suivis (« Do Not Track » ou « Global Privacy Control ») ne sont pas comptés.',
      'Browsers set to ask not to be tracked (“Do Not Track” or “Global Privacy Control”) are not counted.',
    )}</p>` : ''}
    ${form ? `<h2 id="formulaire">${t('Formulaire de contact', 'Contact form')}</h2>
    <p>${t(
      `Les informations saisies dans le formulaire (nom, adresse e-mail, message) servent uniquement à vous répondre, et ne sont jamais cédées à des tiers. Elles sont transmises au service Web3Forms, qui les transfère par e-mail sans conserver les messages (traitement aux États-Unis, journaux techniques effacés tous les deux mois) : voir sa ${l('https://docs.web3forms.com/getting-started/faq', 'foire aux questions')}. Les messages reçus sont conservés le temps nécessaire à l'échange.`,
      `The information entered in the form (name, e-mail address, message) is only used to reply to you, and is never passed on to third parties. It is sent to the Web3Forms service, which forwards it by e-mail without keeping the messages (processing in the United States, technical logs deleted every two months): see its ${l('https://docs.web3forms.com/getting-started/faq', 'FAQ')}. Messages received are kept for as long as the conversation requires.`,
    )}</p>
    <p>${t(
      `Conformément au RGPD, vous pouvez demander l'accès à ces données, leur rectification ou leur effacement en écrivant à ${mail}. Vous pouvez aussi adresser une réclamation à la ${l('https://www.cnil.fr', 'CNIL')}.`,
      `Under the GDPR, you can ask to access, correct or delete this data by writing to ${mail}. You can also lodge a complaint with the ${l('https://www.cnil.fr/en', 'CNIL')}, the French data protection authority.`,
    )}</p>` : ''}
  </div>
</article>`;
}

function pageMessageEnvoye() {
  return `<section class="shell fiche notfound">
  <p class="eyebrow">Contact</p>
  <h1>${t('Message envoyé', 'Message sent')}</h1>
  <p class="lead">${t("Merci, votre message a bien été envoyé. Je vous répondrai dès que possible, à l'adresse indiquée.", 'Thank you, your message has been sent. I will reply as soon as possible, to the address you gave.')}</p>
  <p><a class="text-link" href="${url('/')}">${t("Retour à l'accueil", 'Back to the home page')}</a> <a class="text-link" href="${url('/realisations/')}">${t('Voir les réalisations', 'See the projects')}</a></p>
</section>`;
}

function page404() {
  return `<section class="shell fiche notfound">
  <p class="eyebrow">${t('Erreur 404', 'Error 404')}</p>
  <h1>${t('Page introuvable', 'Page not found')}</h1>
  <p class="lead">${t('Cette adresse ne mène nulle part, ou la page a déménagé.', 'This address leads nowhere, or the page has moved.')}</p>
  <p><a class="text-link" href="${url('/')}">${t("Retour à l'accueil", 'Back to the home page')}</a> <a class="text-link" href="${url('/realisations/')}">${t('Voir les réalisations', 'See the projects')}</a> ${lang === 'fr' ? '<a class="text-link" href="/en/" hreflang="en" lang="en">English version</a>' : ''}</p>
</section>`;
}

// --- Données JSON (remi.json) -------------------------------------------------

function dataJson({ config, accueil, realisations }) {
  const site = (config.urlPublique || '').replace(/\/$/, '');
  const job = (j) => ({ lieu: j.lieu, poste: j.poste, dates: j.dates, ...(j.ville ? { ville: j.ville } : {}) });
  return {
    nom: config.identite.nom,
    titre: accueil.intro.sousTitre,
    ville: config.contact.localisation,
    disponibilite: config.contact.disponibilite,
    liens: { email: `mailto:${config.contact.email}`, github: config.contact.github, linkedin: config.contact.linkedin, cv: `${site}/${config.documents.cv}`, jury: `${site}/jury/` },
    experience: accueil.experience.map(job),
    formation: accueil.formation.map(job),
    realisations: realisations.map((r) => ({ titre: r.titre, type: r.type, date: r.date, statut: r.statut, resume: r.resume, outils: r.technos, competences: r.competences, url: `${site}/realisations/${r.slug}/` })),
    competences: Object.fromEntries(config.savoirFaire.domaines.map((d) => [d.nom, Object.fromEntries(d.items.map((i) => [i.nom, i.niveau]))])),
    certifications: config.certifications.map((c) => ({ titre: c.titre, organisme: c.organisme, date: c.date, ...(c.lien ? { verification: c.lien } : {}) })),
  };
}

// --- Référencement : JSON-LD, robots.txt, sitemap.xml -------------------------

// Données structurées schema.org de l'accueil (personne, formation, employeur).
// <script type="application/ld+json"> n'est pas exécuté : la CSP l'accepte.
function personJsonLd({ config, accueil }) {
  const site = (config.urlPublique || '').replace(/\/$/, '');
  if (!site) return '';
  const c = config.contact;
  const data = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: config.identite.nom,
    url: `${site}${url('/')}`,
    image: `${site}/${config.identite.photo}`,
    jobTitle: accueil.intro.sousTitre,
    email: `mailto:${c.email}`,
    address: { '@type': 'PostalAddress', addressLocality: c.localisation },
    sameAs: [c.github, c.linkedin].filter(Boolean),
  };
  // « </ » échappé : le texte ne peut pas fermer la balise <script>
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/<\//g, '<\\/')}</script>\n`;
}

// Le CV contient le numéro de téléphone de Rémi : téléchargeable depuis le
// site, mais pas indexé. La page « Message envoyé » n'a rien à faire dans un index.
function robotsTxt(config) {
  const site = config.urlPublique.replace(/\/$/, '');
  return [
    'User-agent: *',
    `Disallow: /${config.documents.cv}`,
    'Disallow: /message-envoye/',
    'Disallow: /en/message-envoye/',
    '',
    `Sitemap: ${site}/sitemap.xml`,
    '',
  ].join('\n');
}

// Chaque page en français, avec sa version anglaise (hreflang), et l'inverse.
function sitemapXml(config, paths) {
  const site = config.urlPublique.replace(/\/$/, '');
  const alt = (p) => `    <xhtml:link rel="alternate" hreflang="fr" href="${esc(site + p)}"/>\n    <xhtml:link rel="alternate" hreflang="en" href="${esc(`${site}/en${p}`)}"/>`;
  const entries = paths
    .filter((p) => p !== '/message-envoye/')
    .flatMap((p) => [site + p, `${site}/en${p}`].map((loc) => `  <url>\n    <loc>${esc(loc)}</loc>\n${alt(p)}\n  </url>`));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${entries.join('\n')}\n</urlset>\n`;
}

// --- Construction -------------------------------------------------------------

async function importFresh(file) {
  return (await import(`${pathToFileURL(file).href}?v=${Date.now()}`)).default;
}

async function copyDir(from, to) {
  await fs.mkdir(to, { recursive: true });
  for (const e of await fs.readdir(from, { withFileTypes: true })) {
    const a = path.join(from, e.name);
    const b = path.join(to, e.name);
    if (e.isDirectory()) await copyDir(a, b);
    else if (!e.name.startsWith('.')) await fs.copyFile(a, b);
  }
}

async function write(rel, html) {
  const file = path.join(DIST, rel);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, html);
}

// Page HTML dans la langue en cours : /en/<chemin> pour l'anglais
async function writePage(p, html) {
  const rel = `${lang === 'en' ? 'en' : ''}${p}${p.endsWith('/') ? 'index.html' : ''}`;
  // Espaces en fin de ligne (laissés par les gabarits quand un bloc est vide) retirés
  const out = (lang === 'fr' ? typo(html) : html).replace(/[ \t]+$/gm, '');
  await write(rel, out);
}

export async function build({ drafts = !!process.env.DRAFTS } = {}) {
  const t0 = Date.now();
  const rawConfig = await importFresh(path.join(CONTENT, 'site.config.js'));
  const rawAccueil = await importFresh(path.join(CONTENT, 'accueil.js'));
  // fiches.js est facultatif, mais un fichier présent et invalide doit arrêter
  // le build : sinon les pages courtes disparaîtraient sans un mot.
  const rawFiches = await importFresh(path.join(CONTENT, 'fiches.js')).catch((e) => {
    if (e.code === 'ERR_MODULE_NOT_FOUND') return {};
    throw new Error(`content/fiches.js invalide : ${e.message}`);
  });

  await fs.rm(DIST, { recursive: true, force: true });
  await copyDir(path.join(ROOT, 'public'), DIST);
  // Assets avec une empreinte de leur contenu dans le nom (styles.<hash8>.css) :
  // ils peuvent être mis en cache un an (immutable), un changement change le nom.
  await fs.mkdir(path.join(DIST, 'assets'), { recursive: true });
  assets = {};
  for (const name of ['styles.css', 'main.js', 'theme-init.js']) {
    const data = await fs.readFile(path.join(ROOT, 'src', name));
    const hash = crypto.createHash('sha256').update(data).digest('hex').slice(0, 8);
    const ext = path.extname(name);
    assets[name] = `${path.basename(name, ext)}.${hash}${ext}`;
    await fs.writeFile(path.join(DIST, 'assets', assets[name]), data);
  }

  const stats = [];
  let pages_ = [];
  for (const l of LANGS) {
    pages_ = [];
    lang = l;
    const config = localize(rawConfig);
    const accueil = localize(rawAccueil);
    const fiches = localize(rawFiches);
    const realisations = await loadRealisations(drafts);
    const veille = await loadVeille(config, drafts);
    const pages = await loadPages(drafts);
    const nbFlux = new Set((config.veille?.sujets || []).flatMap((s) => s.flux.map((f) => f.url))).size;
    const nom = config.identite.nom;
    const page = (p, { kind = 'page', active = '', title, description, body, head = '' }) => {
      pages_.push(p);
      return writePage(p, layout({ config, kind, active, title, description, body, path: p, head }));
    };

    await page('/', {
      kind: 'home',
      head: personJsonLd({ config, accueil }),
      title: `${nom} · ${accueil.intro.sousTitre}`,
      description: config.referencement.description,
      body: pageAccueil({ config, accueil, realisations }),
    });
    await page('/realisations/', {
      active: 'realisations',
      title: `${t('Réalisations', 'Projects')} · ${nom}`,
      description: t(`Les réalisations de ${nom} : en entreprise chez 1Life, en BTS SIO et en projets personnels.`, `${nom}'s projects: at work at 1Life, at school in the BTS SIO, and personal projects.`),
      body: pageRealisations({ accueil, realisations }),
    });
    await page('/parcours/', {
      active: 'parcours',
      title: `${t('Parcours', 'Background')} · ${nom}`,
      description: t(`Parcours de ${nom} : expérience, formation et alternance chez 1Life.`, `${nom}'s background: experience, education and work-study placement at 1Life.`),
      body: pageParcours({ accueil, pages }),
    });
    await page('/veille/', {
      active: 'veille',
      title: `${t('Veille technologique', 'Technology watch')} · ${nom}`,
      description: t('Veille technologique : cybersécurité, intelligence artificielle et facturation électronique, avec mes synthèses.', 'Technology watch: cybersecurity, artificial intelligence and e-invoicing, with my syntheses.'),
      body: pageVeille({ veille, pages, nbFlux }),
    });
    await page('/jury/', {
      kind: 'jury',
      active: 'jury',
      title: `${nom} — ${t('Portfolio BTS SIO (vue jury)', 'BTS SIO portfolio (jury view)')}`,
      description: t(`Vue rapide jury du portfolio BTS SIO SISR de ${nom} : tout le contenu sur une page, imprimable.`, `Quick jury view of ${nom}'s BTS SIO SISR portfolio: all the content on one printable page.`),
      body: pageJury({ config, accueil, realisations, veille, pages }),
    });

    for (const [i, r] of realisations.entries()) {
      await page(`/realisations/${r.slug}/`, {
        active: 'realisations',
        title: `${r.nom} · ${nom}`,
        description: r.resumeCourt,
        body: pageFiche({
          config,
          r,
          fiche: fiches[r.slug],
          ficheLang: lang === 'en' && isPlain(rawFiches[r.slug]?.en) ? 'en' : 'fr',
          prev: realisations[i - 1],
          next: realisations[i + 1],
        }),
      });
      // Anciennes adresses de la fiche : redirection
      for (const old of r.anciennesAdresses || []) {
        const target = url(`/realisations/${r.slug}/`);
        await writePage(`/realisations/${old}/`, `<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0; url=${target}"><link rel="canonical" href="${target}">`);
      }
    }

    await page('/mentions-legales/', { title: `${t('Mentions légales', 'Legal notice')} · ${nom}`, description: t('Mentions légales du site.', 'Legal notice of the website.'), body: pageMentions(config) });
    if (config.formulaire?.cle) await page('/message-envoye/', { title: `${t('Message envoyé', 'Message sent')} · ${nom}`, description: t('Message envoyé.', 'Message sent.'), body: pageMessageEnvoye() });

    if (lang === 'fr') {
      await writePage('/404.html', layout({ config, kind: 'page', title: `${t('Page introuvable', 'Page not found')} · ${nom}`, description: t('Page introuvable.', 'Page not found.'), body: page404(), path: '/' }));
      await write('remi.json', `${JSON.stringify(dataJson({ config, accueil, realisations }), null, 2)}\n`);
      if (config.urlPublique) await write('CNAME', `${new URL(config.urlPublique).hostname}\n`);
    }
    if (lang === 'fr' && config.urlPublique) {
      await write('robots.txt', robotsTxt(config));
      await write('sitemap.xml', sitemapXml(config, pages_));
    }
    stats.push(`${lang} : ${realisations.length} réalisations (${realisations.filter((r) => r.lang === lang).length} traduites)`);
  }
  lang = 'fr';

  console.log(`build — ${stats.join(' · ')}${drafts ? ' (brouillons visibles)' : ''} — ${Date.now() - t0} ms`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  build().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
