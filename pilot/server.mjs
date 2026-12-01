// =============================================================================
// pilot/server.mjs — API pilote du portfolio
// -----------------------------------------------------------------------------
// Une seule API pour le module « Portfolio » de Hermes Dashboard, pour Hermès,
// et pour la mini-interface de secours (pilot/ui/). Contrat :
// docs/homelab/api/pilot.openapi.yaml.
//
//   - écoute sur 127.0.0.1:3100, publiée seulement par `tailscale serve` :
//     jamais par le tunnel Cloudflare, donc jamais sur Internet ;
//   - jetons Bearer à portée (lecture, veille, publication, admin), stockés
//     hachés (SHA-256) : voir pilot/tokens.mjs ;
//   - toute écriture de contenu = un commit avec son auteur (scripts/lib/git-lock.mjs),
//     puis la publication par le hook post-receive ;
//   - l'IA est celle de la veille, avec ses consignes (writeDraft de
//     veille-mail.mjs, rephrase de reformuler.mjs) : les textes reçus sont des
//     DONNÉES, jamais des consignes.
//
// createPilot() reçoit ses dépendances (IA, git, systemctl, GoatCounter) en
// paramètre : les tests (test/pilot.test.js) les remplacent par des fausses,
// sans réseau ni serveur. Lancé directement, le fichier démarre le vrai pilote.
// =============================================================================

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import site from '../content/site.config.js';
import { lastSynthesisDate } from '../scripts/rappel-syntheses.mjs';
import { checkDraft, insertSynthesis, shortDate, today, withSources } from '../scripts/veille-mail.mjs';

const UI = path.join(path.dirname(fileURLToPath(import.meta.url)), 'ui');
const MAX_BODY = 64 * 1024;
const MAX_REPHRASE = 4000; // passage à reformuler (contrat)
const MIN_AVIS = 30;
const MAX_AVIS = 4000;
const RATE = 60; // requêtes par minute et par jeton
const VISITS_CACHE_MS = 5 * 60_000; // GoatCounter limite le nombre de requêtes

export const AUTEURS_PILOTE = {
  hermes: 'hermes', // jeton « hermes » → commits signés « Hermès »
  autre: 'pilote', // tout autre jeton (dashu, secours) → « Tableau de bord »
};

export class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

// --- Base -----------------------------------------------------------------------
// Même fichier que la boîte aux lettres de la veille (scripts/lib/mailbox.mjs).
export function openPilotDb(file) {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA busy_timeout = 5000');
  db.exec(`
    CREATE TABLE IF NOT EXISTS jetons (
      nom TEXT PRIMARY KEY, empreinte TEXT NOT NULL UNIQUE, portees TEXT NOT NULL,
      cree_le TEXT NOT NULL DEFAULT (datetime('now')), revoque_le TEXT
    );
    CREATE TABLE IF NOT EXISTS journal (
      id INTEGER PRIMARY KEY AUTOINCREMENT, quand TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      qui TEXT NOT NULL, action TEXT NOT NULL, detail TEXT
    );
    CREATE TABLE IF NOT EXISTS brouillons (
      id INTEGER PRIMARY KEY AUTOINCREMENT, sujet TEXT NOT NULL, actualites TEXT NOT NULL,
      avis TEXT NOT NULL, titre TEXT NOT NULL, texte TEXT NOT NULL, auteur TEXT NOT NULL,
      statut TEXT NOT NULL DEFAULT 'brouillon', cree_le TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  return db;
}

export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

// --- Pilote ------------------------------------------------------------------------
// deps :
//   work, current            dossiers de la copie de travail et de la version en ligne
//   veilleState              fichier JSON de la dernière collecte (portfolio-veille)
//   mailbox                  boîte aux lettres (openMailbox / memoryMailbox)
//   writeDraft, rephrase     IA (veille-mail.mjs, reformuler.mjs)
//   commitContent, auteurs   écriture sous verrou (git-lock.mjs) et ses auteurs
//   run(cmd, args, opts)     → { stdout } ; lance systemctl et portfolio-deploy
//   goatcounter()            → jeton API GoatCounter, ou null
//   fetch                    fetch (GoatCounter)
export function createPilot({ db, deps }) {
  const { work, current, mailbox } = deps;
  const journal = (qui, action, detail = '') =>
    db.prepare('INSERT INTO journal (qui, action, detail) VALUES (?, ?, ?)').run(qui, action, String(detail).slice(0, 500));

  // --- Authentification et limite de requêtes ---------------------------------------
  function authenticate(req) {
    const m = /^Bearer ([A-Za-z0-9_-]{20,})$/.exec(req.headers.authorization ?? '');
    if (!m) return null;
    const row = db.prepare('SELECT nom, portees FROM jetons WHERE empreinte = ? AND revoque_le IS NULL').get(sha256(m[1]));
    return row ? { nom: row.nom, portees: row.portees.split(',') } : null;
  }
  const buckets = new Map(); // seau de jetons : RATE par minute, rechargé en continu
  function allowed(nom) {
    const now = Date.now();
    const b = buckets.get(nom) ?? { tokens: RATE, at: now };
    b.tokens = Math.min(RATE, b.tokens + ((now - b.at) / 60_000) * RATE);
    b.at = now;
    buckets.set(nom, b);
    if (b.tokens < 1) return false;
    b.tokens -= 1;
    return true;
  }

  // --- Lecture du contenu --------------------------------------------------------------
  const topic = (id, status = 404) => site.veille.sujets.find((s) => s.id === id) ?? (() => { throw new HttpError(status, `Sujet inconnu : ${id}`); })();
  const readNews = (sujet) => {
    const data = JSON.parse(fs.readFileSync(path.join(work, 'content/veille', sujet, 'actualites.json'), 'utf8'));
    return { ...data, actualites: [...data.actualites].sort((a, b) => b.date.localeCompare(a.date)) };
  };
  const readSyntheses = (sujet) => {
    try {
      return fs.readFileSync(path.join(work, 'content/veille', sujet, 'syntheses.md'), 'utf8');
    } catch {
      return '';
    }
  };
  const authorOf = (caller) => deps.auteurs[caller.nom === 'hermes' ? AUTEURS_PILOTE.hermes : AUTEURS_PILOTE.autre];

  // Dernière collecte : écrite par portfolio-veille (systemd oublie les horaires
  // d'un service oneshot une fois inactif) ; prochaine : minuterie systemd.
  async function collecteState() {
    let last = { derniere: null, resultat: null };
    try {
      last = { ...last, ...JSON.parse(fs.readFileSync(deps.veilleState, 'utf8')) };
    } catch { /* aucune collecte encore faite par le conteneur */ }
    let prochaine = null;
    try {
      const { stdout } = await deps.run('systemctl', ['show', 'veille.timer', '-p', 'NextElapseUSecRealtime', '--value']);
      prochaine = stdout.trim() || null;
    } catch { /* pas de systemd (Mac, tests) */ }
    return { derniere: last.derniere, resultat: last.resultat, prochaine };
  }

  async function deploy(args, caller, action) {
    try {
      const { stdout } = await deps.run('/usr/local/bin/portfolio-deploy', args, { timeout: 15 * 60_000 });
      journal(caller.nom, action, stdout.trim().split('\n').pop());
      return { sortie: stdout.trim() };
    } catch (error) {
      const sortie = `${error.stdout ?? ''}${error.stderr ?? ''}`.trim();
      journal(caller.nom, `${action}-echec`, sortie.split('\n').pop());
      throw new HttpError(500, 'Échec : le site reste sur la version en service.', { sortie });
    }
  }

  // Visites (GoatCounter), mises en cache 5 minutes par durée
  const visitsCache = new Map();
  async function visits(jours) {
    const cached = visitsCache.get(jours);
    if (cached && Date.now() - cached.at < VISITS_CACHE_MS) return cached.data;
    const token = deps.goatcounter();
    if (!token || !site.audience?.goatcounter) throw new HttpError(503, 'Statistiques indisponibles : jeton GoatCounter absent.');
    const base = new URL(site.audience.goatcounter).origin;
    const end = today();
    const start = today(new Date(Date.now() - jours * 24 * 60 * 60_000));
    // `limit` est refusé par stats/total (400) : seulement pour les listes
    const get = async (p, limit = true) => {
      const res = await deps.fetch(`${base}/api/v0/stats/${p}?start=${start}&end=${end}${limit ? '&limit=10' : ''}`, {
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new HttpError(503, `GoatCounter a répondu ${res.status}.`);
      return res.json();
    };
    // Appels l'un après l'autre : en parallèle, GoatCounter répond 429
    const total = await get('total', false);
    const hits = await get('hits');
    const refs = await get('toprefs');
    const data = {
      jours,
      total: total.total ?? 0,
      pages: (hits.hits ?? []).map((h) => ({ chemin: h.path, vues: h.count ?? 0 })),
      provenance: (refs.stats ?? []).map((r) => ({ source: r.name || '(direct)', vues: r.count ?? 0 })),
    };
    visitsCache.set(jours, { at: Date.now(), data });
    return data;
  }

  // Appel à l'IA : une panne devient une erreur 502 lisible. Première ligne
  // seulement : la suite peut contenir la réponse de l'IA.
  async function ai(fn) {
    try {
      return await fn();
    } catch (error) {
      throw new HttpError(502, `IA indisponible : ${String(error.message).split('\n')[0]}`);
    }
  }

  const brouillon = (id) => {
    const b = db.prepare("SELECT * FROM brouillons WHERE id = ? AND statut = 'brouillon'").get(Number(id));
    if (!b) throw new HttpError(404, 'Brouillon introuvable, publié ou abandonné.');
    return b;
  };

  // --- Routes ----------------------------------------------------------------------------
  // [méthode, motif, portée requise, gestionnaire(req, params, caller)]
  const routes = [
    ['GET', /^\/api\/etat$/, 'lecture', async () => {
      let sha = null;
      let version = null;
      try {
        sha = fs.readFileSync(path.join(current, 'health.txt'), 'utf8').trim();
        version = path.basename(fs.realpathSync(current));
      } catch { /* aucune version en ligne (tests, première installation) */ }
      return {
        site: { sha, version },
        collecte: await collecteState(),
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

    ['DELETE', /^\/api\/veille\/([\w-]+)\/actualites\/([\w-]+)$/, 'veille', async (req, [sujet, id], caller) => {
      topic(sujet);
      const done = await deps.commitContent({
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

    ['POST', /^\/api\/veille\/collecte$/, 'veille', async (req, _p, caller) => {
      await deps.run('systemctl', ['start', '--no-block', 'veille.service']); // autorisé par la règle polkit
      journal(caller.nom, 'collecte');
      return { lancee: true };
    }],

    ['POST', /^\/api\/syntheses$/, 'veille', async (req, _p, caller) => {
      const { sujet, ids, avis } = await readJson(req);
      topic(sujet, 400);
      if (typeof avis !== 'string' || avis.trim().length < MIN_AVIS) throw new HttpError(400, `Avis trop court (${MIN_AVIS} caractères au moins).`);
      if (avis.length > MAX_AVIS) throw new HttpError(400, `Avis trop long (${MAX_AVIS} caractères au plus).`);
      if (!Array.isArray(ids) || ids.length === 0 || ids.length > 10) throw new HttpError(400, 'Choisir de 1 à 10 actualités.');
      const items = readNews(sujet).actualites.filter((a) => ids.includes(a.id));
      if (items.length !== new Set(ids).size) throw new HttpError(400, 'Actualité introuvable dans ce sujet.');
      const { titre, texte } = await ai(() => deps.writeDraft({ sujet, items, avis: avis.trim() }));
      const r = db.prepare('INSERT INTO brouillons (sujet, actualites, avis, titre, texte, auteur) VALUES (?, ?, ?, ?, ?, ?)')
        .run(sujet, JSON.stringify(items), avis.trim(), titre, texte, caller.nom);
      journal(caller.nom, 'brouillon', `${sujet} #${r.lastInsertRowid}`);
      return { id: Number(r.lastInsertRowid), sujet, titre, texte, sources: items.map(({ titre: t, source, url }) => ({ titre: t, source, url })) };
    }],

    ['POST', /^\/api\/syntheses\/(\d+)\/reformuler$/, 'veille', async (req, [id], caller) => {
      const b = brouillon(id);
      const { texte } = await readJson(req);
      if (typeof texte !== 'string' || !texte.trim()) throw new HttpError(400, 'Passage vide.');
      if (texte.length > MAX_REPHRASE) throw new HttpError(400, `Passage trop long (${MAX_REPHRASE} caractères au plus).`);
      const proposition = await ai(() => deps.rephrase(texte.trim(), topic(b.sujet)));
      journal(caller.nom, 'reformulation', `#${b.id}`);
      return { texte: proposition };
    }],

    ['POST', /^\/api\/syntheses\/(\d+)\/publier$/, 'veille', async (req, [id], caller) => {
      const b = brouillon(id);
      const body = await readJson(req);
      // Version retouchée (facultative) : mêmes vérifications que le texte de l'IA
      let titre;
      let texte;
      try {
        ({ titre, texte } = checkDraft({ titre: body.titre ?? b.titre, texte: body.texte ?? b.texte }));
      } catch (error) {
        throw new HttpError(400, `Version retouchée refusée : ${error.message.replace("proposé par l'IA ", '')}`);
      }
      const titrePublie = `${shortDate(today())} - ${titre}`;
      const done = await deps.commitContent({
        edits: [{
          file: `content/veille/${b.sujet}/syntheses.md`,
          edit: (src) => insertSynthesis(src, { titre: titrePublie, texte: withSources(texte, JSON.parse(b.actualites)) }),
        }],
        message: `veille(${b.sujet}): nouvelle synthèse « ${titrePublie} »`,
        author: authorOf(caller),
      });
      db.prepare("UPDATE brouillons SET statut = 'publie', titre = ?, texte = ? WHERE id = ?").run(titre, texte, b.id);
      journal(caller.nom, 'publication-synthese', titrePublie);
      return { publie: true, sha: done?.sha ?? null };
    }],

    ['DELETE', /^\/api\/syntheses\/(\d+)$/, 'veille', async (req, [id], caller) => {
      const b = brouillon(id);
      db.prepare("UPDATE brouillons SET statut = 'abandonne' WHERE id = ?").run(b.id);
      journal(caller.nom, 'brouillon-abandonne', `#${b.id}`);
      return { abandonne: true };
    }],

    ['POST', /^\/api\/publier$/, 'publication', async (req, _p, caller) => deploy([], caller, 'publication')],
    ['POST', /^\/api\/retour-arriere$/, 'publication', async (req, _p, caller) => deploy(['--rollback'], caller, 'retour-arriere')],

    ['GET', /^\/api\/visites$/, 'lecture', async (req) => {
      const jours = Number(new URL(req.url, 'http://x').searchParams.get('jours') ?? 30);
      if (![7, 30, 90].includes(jours)) throw new HttpError(400, 'jours : 7, 30 ou 90.');
      return visits(jours);
    }],

    ['GET', /^\/api\/journal$/, 'lecture', async () =>
      db.prepare('SELECT quand, qui, action, detail FROM journal ORDER BY id DESC LIMIT 50').all()],
  ];

  // --- Mini-interface de secours (fichiers statiques, sans données) ---------------------
  const STATIC = { '/': ['index.html', 'text/html; charset=utf-8'], '/ui.js': ['ui.js', 'text/javascript; charset=utf-8'], '/ui.css': ['ui.css', 'text/css; charset=utf-8'] };
  const SECURITY = {
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': 'no-store',
  };

  const send = (res, status, data) => {
    res.writeHead(status, { ...SECURITY, 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(data));
  };

  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'GET' && STATIC[url.pathname]) {
      const [file, type] = STATIC[url.pathname];
      res.writeHead(200, { ...SECURITY, 'Content-Type': type });
      return res.end(fs.readFileSync(path.join(UI, file)));
    }

    const route = routes.find(([m, re]) => m === req.method && re.test(url.pathname));
    if (!route) return send(res, 404, { erreur: 'Route inconnue.' });
    const caller = authenticate(req);
    if (!caller) return send(res, 401, { erreur: 'Jeton manquant ou invalide.' });
    if (!caller.portees.includes(route[2]) && !caller.portees.includes('admin')) return send(res, 403, { erreur: `Portée « ${route[2]} » requise.` });
    if (!allowed(caller.nom)) return send(res, 429, { erreur: 'Trop de requêtes (60 par minute).' });
    try {
      const params = route[1].exec(url.pathname).slice(1);
      send(res, 200, await route[3](req, params, caller));
    } catch (error) {
      const status = error.status ?? 500;
      // Détail d'une erreur inattendue dans journalctl seulement (première ligne :
      // la suite peut contenir une réponse de l'IA ou un texte de Rémi)
      if (!(error instanceof HttpError)) console.error(`Erreur : ${String(error.message).split('\n')[0]}`);
      const message = error instanceof HttpError ? error.message : 'Erreur interne (voir le journal du pilote).';
      send(res, status, { erreur: message, ...(error.extra ?? {}) });
    }
  });
}

async function readJson(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new HttpError(413, 'Corps trop gros (64 Ko au plus).');
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (data === null || typeof data !== 'object' || Array.isArray(data)) throw new Error();
    return data;
  } catch {
    throw new HttpError(400, 'JSON illisible (objet attendu).');
  }
}

// --- Lancement ------------------------------------------------------------------------
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { commitContent, AUTEURS } = await import('../scripts/lib/git-lock.mjs');
  const { openMailbox } = await import('../scripts/lib/mailbox.mjs');
  const { writeDraft } = await import('../scripts/veille-mail.mjs');
  const { rephrase } = await import('../scripts/reformuler.mjs');
  const { credential } = await import('../scripts/lib/credentials.mjs');
  const run = promisify(execFile);
  const dbFile = process.env.PILOT_DB ?? '/var/lib/portfolio/pilot.db';
  const server = createPilot({
    db: openPilotDb(dbFile),
    deps: {
      work: process.env.PORTFOLIO_WORK ?? '/srv/portfolio/work',
      current: process.env.PORTFOLIO_CURRENT ?? '/srv/portfolio/current',
      veilleState: '/var/lib/portfolio/veille-derniere.json',
      mailbox: openMailbox(dbFile),
      writeDraft,
      rephrase,
      commitContent,
      auteurs: AUTEURS,
      run: (cmd, args, opts = {}) => run(cmd, args, { maxBuffer: 4 * 1024 * 1024, ...opts }),
      goatcounter: () => credential('goatcounter'),
      fetch,
    },
  });
  const host = process.env.PILOT_HOST ?? '127.0.0.1';
  const port = Number(process.env.PILOT_PORT ?? 3100);
  server.listen(port, host, () => console.log(`Pilote : http://${host}:${port}`));
}
