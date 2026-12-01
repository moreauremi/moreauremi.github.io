// =============================================================================
// Contrôle des liens internes de dist/ : chaque href/src d'une page mène à un
// fichier qui existe, et chaque ancre (#id) à un identifiant de la page visée.
// Lancé par `npm run check`, donc avant chaque publication (portfolio-deploy) :
// un lien cassé bloque la mise en ligne.
// Les liens externes (https:, mailto:, tel:) ne sont pas vérifiés ici : ils
// dépendent du réseau, et une publication ne doit pas échouer pour un site tiers.
// =============================================================================

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');

// Toutes les pages HTML de dist/, en chemins relatifs (« en/veille/index.html »)
function htmlFiles(dir = DIST) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return htmlFiles(full);
    return e.name.endsWith('.html') ? [path.relative(DIST, full)] : [];
  });
}

// Adresse du site → fichier de dist/ (« /veille/ » → veille/index.html), ou null
function resolve(pathname) {
  const file = path.join(DIST, decodeURIComponent(pathname));
  if (!file.startsWith(DIST)) return null;
  if (fs.existsSync(file) && fs.statSync(file).isFile()) return file;
  const index = path.join(file, 'index.html');
  return fs.existsSync(index) ? index : null;
}

// Identifiants d'une page (lus une seule fois)
const idsCache = new Map();
function ids(file) {
  if (!idsCache.has(file)) {
    const html = fs.readFileSync(file, 'utf8');
    idsCache.set(file, new Set([...html.matchAll(/\s(?:id|name)="([^"]+)"/g)].map((m) => m[1])));
  }
  return idsCache.get(file);
}

const decode = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

const errors = [];
let count = 0;
for (const rel of htmlFiles()) {
  const file = path.join(DIST, rel);
  const html = fs.readFileSync(file, 'utf8');
  // Adresse de la page, pour résoudre les liens relatifs
  const base = new URL(`/${rel.replace(/(^|\/)index\.html$/, '$1')}`, 'http://site.invalid');
  const links = [
    ...[...html.matchAll(/\s(?:href|src|data-src)="([^"]*)"/g)].map((m) => m[1]),
    // Redirections des anciennes adresses : <meta http-equiv="refresh" content="0; url=…">
    ...[...html.matchAll(/http-equiv="refresh" content="\d+;\s*url=([^"]+)"/g)].map((m) => m[1]),
  ];
  for (const raw of links.map(decode)) {
    if (!raw || /^(https?:|mailto:|tel:|data:)/i.test(raw)) continue;
    count++;
    const u = new URL(raw, base);
    const target = u.pathname === base.pathname && raw.startsWith('#') ? file : resolve(u.pathname);
    if (!target) {
      errors.push(`${rel} : lien cassé → ${raw}`);
      continue;
    }
    const hash = decodeURIComponent(u.hash.slice(1));
    if (hash && target.endsWith('.html') && !ids(target).has(hash)) errors.push(`${rel} : ancre absente → ${raw}`);
  }
}

if (errors.length) {
  console.error(errors.join('\n'));
  console.error(`check-links — ${errors.length} erreur(s) sur ${count} liens internes`);
  process.exit(1);
}
console.log(`check-links — ${count} liens internes vérifiés, 0 erreur`);
