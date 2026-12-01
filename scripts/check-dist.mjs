// =============================================================================
// Contrôles du site construit (dist/), lancés par `npm run check` avant chaque
// publication :
//   - aucun repère [À COMPLÉTER] publié (sauf build en mode brouillon, DRAFTS=1) ;
//   - aucun script ni style en ligne : la CSP du serveur (script-src 'self',
//     style-src 'self') les bloquerait, et la page serait cassée en production ;
//   - assets avec empreinte dans le nom (cache long « immutable » côté nginx) ;
//   - robots.txt et sitemap.xml présents.
// Le HTML lui-même est validé par html-validate (voir package.json).
// =============================================================================

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');

function files(dir = DIST) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? files(full) : [path.relative(DIST, full)];
  });
}

const errors = [];
const all = files();
const texts = all.filter((f) => /\.(html|json|xml|txt|js|css)$/.test(f));

if (!process.env.DRAFTS) {
  for (const f of texts) {
    if (fs.readFileSync(path.join(DIST, f), 'utf8').includes('[À COMPLÉTER')) errors.push(`${f} : repère [À COMPLÉTER] publié`);
  }
}

for (const f of all.filter((x) => x.endsWith('.html'))) {
  const html = fs.readFileSync(path.join(DIST, f), 'utf8');
  // Script en ligne = balise <script> sans src. Le JSON-LD (type application/ld+json)
  // n'est pas exécuté : la CSP l'accepte.
  for (const m of html.matchAll(/<script\b([^>]*)>/g)) {
    if (!/\bsrc=/.test(m[1]) && !/type="application\/ld\+json"/.test(m[1])) errors.push(`${f} : script en ligne`);
  }
  if (/<style\b/.test(html)) errors.push(`${f} : balise <style> en ligne`);
  if (/\sstyle="/.test(html)) errors.push(`${f} : attribut style="…" en ligne`);
  if (/\son[a-z]+="/.test(html)) errors.push(`${f} : gestionnaire d'évènement en ligne (onclick…)`);
}

const assets = fs.readdirSync(path.join(DIST, 'assets'));
for (const a of assets) if (!/\.[0-9a-f]{8}\.(css|js)$/.test(a)) errors.push(`assets/${a} : nom sans empreinte`);
for (const f of ['robots.txt', 'sitemap.xml', '404.html']) if (!all.includes(f)) errors.push(`${f} : absent`);

if (errors.length) {
  console.error(errors.join('\n'));
  console.error(`check-dist — ${errors.length} erreur(s)`);
  process.exit(1);
}
console.log(`check-dist — ${all.length} fichiers, ${assets.length} assets avec empreinte, 0 erreur`);
