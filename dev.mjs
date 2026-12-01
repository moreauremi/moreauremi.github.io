// =============================================================================
// Serveur de développement : construit le site, le sert sur http://localhost:4321
// et le reconstruit (avec rechargement de la page) à chaque modification.
//   npm run dev        site tel qu'il sera publié
//   npm run drafts     brouillons et repères [À COMPLÉTER] visibles
// =============================================================================

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(ROOT, 'dist');
const PORT = Number(process.env.PORT) || 4321;

// build.mjs est rechargé à chaque fois : une modification du générateur est prise en compte
const build = async () => (await import(`${pathToFileURL(path.join(ROOT, 'build.mjs')).href}?v=${Date.now()}`)).build();

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.woff2': 'font/woff2',
  '.ps1': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

// Rechargement automatique : script externe (pas en ligne), pour que la CSP
// ci-dessous reste celle du serveur et révèle tout script ou style en ligne.
const RELOAD = '<script src="/__reload.js"></script>';
const RELOAD_JS = "new EventSource('/__reload').onmessage = () => location.reload();\n";

// Même CSP que l'en-tête envoyé par nginx en production
// (docs/homelab/examples/nginx/security-headers.conf, puis deploy/) : une
// violation apparaît dès le développement, dans la console du navigateur.
const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https://remim.goatcounter.com; font-src 'self'; connect-src 'self' https://api.web3forms.com https://remim.goatcounter.com; form-action 'self' https://api.web3forms.com; frame-ancestors 'none'; base-uri 'self'; object-src 'none'";
const clients = new Set();

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/__reload') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write(': ok\n\n');
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }
  if (url.pathname === '/__reload.js') {
    res.writeHead(200, { 'Content-Type': TYPES['.js'], 'Cache-Control': 'no-store' }).end(RELOAD_JS);
    return;
  }
  let file = path.join(DIST, decodeURIComponent(url.pathname));
  if (!file.startsWith(DIST)) {
    res.writeHead(403).end();
    return;
  }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  let status = 200;
  if (!fs.existsSync(file)) {
    file = path.join(DIST, '404.html');
    status = 404;
  }
  const ext = path.extname(file);
  let body = fs.readFileSync(file);
  if (ext === '.html') body = body.toString().replace('</body>', `${RELOAD}</body>`);
  res.writeHead(status, { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': 'no-store', 'Content-Security-Policy': CSP });
  res.end(body);
});

await build();
server.listen(PORT, () => console.log(`→ http://localhost:${PORT}`));

let timer;
for (const target of ['content', 'src', 'public', 'build.mjs']) {
  fs.watch(path.join(ROOT, target), { recursive: true }, () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      try {
        await build();
        for (const c of clients) c.write('data: reload\n\n');
      } catch (e) {
        console.error(e.message);
      }
    }, 150);
  });
}
