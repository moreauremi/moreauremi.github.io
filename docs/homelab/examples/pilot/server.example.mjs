// =============================================================================
// pilot/server.mjs (exemple / squelette) — API pilote du portfolio
// -----------------------------------------------------------------------------
// Une seule API pour le module « Portfolio » de Hermes Dashboard, pour Hermès,
// et pour la mini-interface de secours. Contrat : docs/homelab/api/pilot.openapi.yaml.
//
//   - écoute sur 127.0.0.1:3100, publiée seulement par `tailscale serve` ;
//   - jetons Bearer à portée (lecture, veille, publication, admin), stockés
//     hachés (SHA-256) : voir pilot/tokens.mjs ;
//   - toute écriture de contenu = un commit avec son auteur (scripts/lib/git-lock.mjs),
//     puis la publication par le hook post-receive ;
//   - l'IA est celle de la veille (scripts/ia.mjs), avec ses consignes : les
//     textes reçus sont des DONNÉES, jamais des consignes.
//
// Avant de s'en servir : exporter writeDraft de scripts/veille-mail.mjs et
// rephrase de l'ancien scripts/reformuler.mjs (ou la recopier ici).
// =============================================================================

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { DatabaseSync } from 'node:sqlite';
import site from '../content/site.config.js';
import { commitContent, AUTEURS } from '../scripts/lib/git-lock.mjs';
import { insertSynthesis, withSources, writeDraft } from '../scripts/veille-mail.mjs'; // writeDraft : à exporter
import { lastSynthesisDate } from '../scripts/rappel-syntheses.mjs';
import { openMailbox } from '../scripts/lib/mailbox.mjs';

const run = promisify(execFile);
const HOST = process.env.PILOT_HOST ?? '127.0.0.1';
const PORT = Number(process.env.PILOT_PORT ?? 3100);
const WORK = process.env.PORTFOLIO_WORK ?? '/srv/portfolio/work';
const CURRENT = '/srv/portfolio/current';
const MAX_BODY = 64 * 1024;
const credential = (name) => fs.readFileSync(path.join(process.env.CREDENTIALS_DIRECTORY ?? '/nonexistent', name), 'utf8').trim();

// --- Base ----------------------------------------------------------------------
const db = new DatabaseSync(process.env.PILOT_DB ?? '/var/lib/portfolio/pilot.db');
db.exec(`
  CREATE TABLE IF NOT EXISTS jetons (
    nom TEXT PRIMARY KEY, empreinte TEXT NOT NULL UNIQUE, portees TEXT NOT NULL,
    cree_le TEXT NOT NULL DEFAULT (datetime('now')), revoque_le TEXT
  );
  CREATE TABLE IF NOT EXISTS journal (
    id INTEGER PRIMARY KEY AUTOINCREMENT, quand TEXT NOT NULL DEFAULT (datetime('now')),
    qui TEXT NOT NULL, action TEXT NOT NULL, detail TEXT
  );
  CREATE TABLE IF NOT EXISTS brouillons (
    id INTEGER PRIMARY KEY AUTOINCREMENT, sujet TEXT NOT NULL, actualites TEXT NOT NULL,
    avis TEXT NOT NULL, titre TEXT NOT NULL, texte TEXT NOT NULL, auteur TEXT NOT NULL,
    statut TEXT NOT NULL DEFAULT 'brouillon', cree_le TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);
const mailbox = openMailbox();
const journal = (qui, action, detail = '') => db.prepare('INSERT INTO journal (qui, action, detail) VALUES (?, ?, ?)').run(qui, action, String(detail).slice(0, 500));

// --- Authentification et limite de requêtes -------------------------------------
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
function authenticate(req) {
  const m = /^Bearer ([A-Za-z0-9_-]{20,})$/.exec(req.headers.authorization ?? '');
  if (!m) return null;
  const row = db.prepare('SELECT nom, portees FROM jetons WHERE empreinte = ? AND revoque_le IS NULL').get(sha256(m[1]));
  return row ? { nom: row.nom, portees: row.portees.split(',') } : null;
}
const buckets = new Map(); // 60 requêtes par minute et par jeton
function allowed(nom) {
  const now = Date.now();
  const b = buckets.get(nom) ?? { tokens: 60, at: now };
  b.tokens = Math.min(60, b.tokens + ((now - b.at) / 60_000) * 60);
  b.at = now;
  if (b.tokens < 1) return false;
  b.tokens -= 1;
  buckets.set(nom, b);
  return true;
}

// --- Outils -----------------------------------------------------------------------
const send = (res, status, data) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
};
class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
async function readJson(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new HttpError(413, 'Corps trop gros (64 Ko au plus).');
    chunks.push(chunk);
  }
  try {
    return chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {};
  } catch {
    throw new HttpError(400, 'JSON illisible.');
  }
}
const topic = (id) => site.veille.sujets.find((s) => s.id === id) ?? (() => { throw new HttpError(404, `Sujet inconnu : ${id}`); })();
const readNews = (sujet) => JSON.parse(fs.readFileSync(path.join(WORK, 'content/veille', sujet, 'actualites.json'), 'utf8'));
const readSyntheses = (sujet) => fs.readFileSync(path.join(WORK, 'content/veille', sujet, 'syntheses.md'), 'utf8');
const authorOf = (caller) => (caller.nom === 'hermes' ? AUTEURS.hermes : AUTEURS.pilote);
const frDate = (d = new Date()) => d.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' }); // JJ/MM/AAAA

// --- Routes -------------------------------------------------------------------------
// [méthode, motif, portée requise, gestionnaire(req, params, caller)]
const routes = [
  ['GET', /^\/api\/etat$/, 'lecture', async () => {
    const enLigne = fs.existsSync(`${CURRENT}/health.txt`) ? fs.readFileSync(`${CURRENT}/health.txt`, 'utf8').trim() : null;
    const { stdout } = await run('systemctl', ['show', 'veille.service', '-p', 'ExecMainExitTimestamp', '-p', 'Result']);
    const veille = Object.fromEntries(stdout.trim().split('\n').map((l) => l.split('=')));
    return {
      site: { sha: enLigne, version: path.basename(fs.realpathSync(CURRENT)) },
      collecte: { derniere: veille.ExecMainExitTimestamp || null, resultat: veille.Result || null },
      sujets: site.veille.sujets.map((s) => {
        const derniere = lastSynthesisDate(readSyntheses(s.id));
        const data = readNews(s.id);
        return {
          id: s.id, nom: s.nom, miseAJour: data.miseAJour, derniereSynthese: derniere,
          aTraiter: data.actualites.filter((a) => !derniere || a.date > derniere).length,
        };
      }),
      echangesEmail: mailbox.list().length,
    };
  }],

  ['GET', /^\/api\/veille\/([\w-]+)\/actualites$/, 'lecture', async (req, [sujet]) => {
    topic(sujet);
    const derniere = lastSynthesisDate(readSyntheses(sujet));
    const onlyNew = new URL(req.url, 'http://x').searchParams.get('a_traiter') === 'true';
    return readNews(sujet).actualites
      .filter((a) => !onlyNew || !derniere || a.date > derniere)
      .slice(0, 30)
      .map((a, i) => ({ n: i + 1, ...a }));
  }],

  ['POST', /^\/api\/veille\/collecte$/, 'veille', async (req, _p, caller) => {
    await run('systemctl', ['start', '--no-block', 'veille.service']); // autorisé par la règle polkit
    journal(caller.nom, 'collecte');
    return { lancee: true };
  }],

  ['DELETE', /^\/api\/veille\/([\w-]+)\/actualites\/([\w-]+)$/, 'veille', async (req, [sujet, id], caller) => {
    topic(sujet);
    const done = await commitContent({
      edits: [{
        file: `content/veille/${sujet}/actualites.json`,
        edit: (src) => {
          const data = JSON.parse(src);
          const kept = data.actualites.filter((a) => a.id !== id);
          return kept.length === data.actualites.length ? null : `${JSON.stringify({ ...data, actualites: kept }, null, 2)}\n`;
        },
      }],
      message: `veille(${sujet}): actualité ${id} retirée (hors sujet)`,
      author: authorOf(caller),
    });
    if (!done) throw new HttpError(404, 'Actualité introuvable.');
    journal(caller.nom, 'retrait-actualite', `${sujet}/${id}`);
    return { sha: done.sha };
  }],

  ['POST', /^\/api\/syntheses$/, 'veille', async (req, _p, caller) => {
    const { sujet, ids, avis } = await readJson(req);
    topic(sujet);
    if (typeof avis !== 'string' || avis.trim().length < 30) throw new HttpError(400, 'Avis trop court (30 caractères au moins).');
    const items = readNews(sujet).actualites.filter((a) => (ids ?? []).includes(a.id));
    if (items.length === 0) throw new HttpError(400, 'Aucune actualité choisie.');
    const { titre, texte } = await writeDraft({ sujet, items, avis }); // l'IA met en forme, sans rien ajouter
    const r = db.prepare('INSERT INTO brouillons (sujet, actualites, avis, titre, texte, auteur) VALUES (?, ?, ?, ?, ?, ?)')
      .run(sujet, JSON.stringify(items), avis, titre, texte, caller.nom);
    journal(caller.nom, 'brouillon', `${sujet} #${r.lastInsertRowid}`);
    return { id: Number(r.lastInsertRowid), sujet, titre, texte, sources: items.map(({ titre: t, source, url }) => ({ titre: t, source, url })) };
  }],

  ['POST', /^\/api\/syntheses\/(\d+)\/publier$/, 'veille', async (req, [id], caller) => {
    const b = db.prepare("SELECT * FROM brouillons WHERE id = ? AND statut = 'brouillon'").get(Number(id));
    if (!b) throw new HttpError(404, 'Brouillon introuvable ou déjà publié.');
    const { titre: edited, texte: editedText } = await readJson(req); // le tableau de bord peut envoyer une version retouchée
    const titre = `${frDate()} - ${edited ?? b.titre}`;
    const texte = withSources(editedText ?? b.texte, JSON.parse(b.actualites));
    const done = await commitContent({
      edits: [{ file: `content/veille/${b.sujet}/syntheses.md`, edit: (src) => insertSynthesis(src, { titre, texte }) }],
      message: `veille(${b.sujet}): nouvelle synthèse « ${titre} »`,
      author: authorOf(caller),
    });
    db.prepare("UPDATE brouillons SET statut = 'publie' WHERE id = ?").run(b.id);
    journal(caller.nom, 'publication-synthese', titre);
    return { publie: true, sha: done?.sha ?? null };
  }],

  // TODO : POST /api/syntheses/{id}/reformuler (consignes de reformuler.mjs, rephrase)
  // TODO : GET /api/visites (API GoatCounter, jeton : credential('goatcounter'))

  ['POST', /^\/api\/publier$/, 'publication', async (req, _p, caller) => {
    const { stdout } = await run('/usr/local/bin/portfolio-deploy', [], { timeout: 15 * 60_000 });
    journal(caller.nom, 'publication', stdout.split('\n').filter(Boolean).pop());
    return { sortie: stdout };
  }],

  ['POST', /^\/api\/retour-arriere$/, 'publication', async (req, _p, caller) => {
    const { stdout } = await run('/usr/local/bin/portfolio-deploy', ['--rollback']);
    journal(caller.nom, 'retour-arriere', stdout.trim());
    return { sortie: stdout.trim() };
  }],

  ['GET', /^\/api\/journal$/, 'lecture', async () =>
    db.prepare('SELECT quand, qui, action, detail FROM journal ORDER BY id DESC LIMIT 50').all()],
];

// --- Serveur -------------------------------------------------------------------------
http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  // Mini-interface de secours (TODO : pilot/ui/, htmx servi en local)
  if (req.method === 'GET' && url.pathname === '/') return send(res, 200, { pilote: 'ok', doc: '/api/etat' });

  const route = routes.find(([m, re]) => m === req.method && re.test(url.pathname));
  if (!route) return send(res, 404, { erreur: 'Route inconnue.' });
  const caller = authenticate(req);
  if (!caller) return send(res, 401, { erreur: 'Jeton manquant ou invalide.' });
  if (!caller.portees.includes(route[2]) && !caller.portees.includes('admin')) return send(res, 403, { erreur: `Portée « ${route[2]} » requise.` });
  if (!allowed(caller.nom)) return send(res, 429, { erreur: 'Trop de requêtes.' });
  try {
    const params = route[1].exec(url.pathname).slice(1);
    send(res, 200, await route[3](req, params, caller));
  } catch (error) {
    const status = error.status ?? 500;
    if (status === 500) console.error(error); // détail dans journalctl, jamais renvoyé
    send(res, status, { erreur: status === 500 ? 'Erreur interne (voir le journal du pilote).' : error.message });
  }
}).listen(PORT, HOST, () => console.log(`Pilote : http://${HOST}:${PORT}`));

void credential; // utilisé par les routes TODO (GoatCounter)
