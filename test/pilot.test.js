// API pilote (pilot/server.mjs) : `npm run check`
// Le pilote tourne sur un port libre, avec une base SQLite temporaire et des
// dépendances simulées (IA, commits, systemctl, GoatCounter) : aucun réseau,
// aucune écriture dans le dépôt. Le contenu lu est celui de content/.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import site from '../content/site.config.js';
import { memoryMailbox } from '../scripts/lib/mailbox.mjs';
import { createPilot, openPilotDb, sha256 } from '../pilot/server.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pilote-'));
const CURRENT = path.join(TMP, 'current');
fs.mkdirSync(CURRENT);
fs.writeFileSync(path.join(CURRENT, 'health.txt'), 'abc1234def\n');
fs.writeFileSync(path.join(TMP, 'veille-derniere.json'), '{"derniere":"2026-11-30 07:09:31","resultat":"success"}\n');

const db = openPilotDb(path.join(TMP, 'pilot.db'));
const TOKENS = { dashu: 'd'.repeat(43), hermes: 'h'.repeat(43), lecteur: 'l'.repeat(43), ancien: 'a'.repeat(43) };
const addToken = (nom, portees, revoque = null) =>
  db.prepare('INSERT INTO jetons (nom, empreinte, portees, revoque_le) VALUES (?, ?, ?, ?)').run(nom, sha256(TOKENS[nom]), portees, revoque);
addToken('dashu', 'lecture,veille,publication');
addToken('hermes', 'lecture,veille');
addToken('lecteur', 'lecture');
addToken('ancien', 'admin', '2026-11-01');

// Fausses dépendances : chaque appel est noté pour être vérifié
const calls = { commits: [], deploy: [], systemctl: [], ai: [] };
let deployFails = false;
let goatToken = null;
const deps = {
  work: ROOT,
  current: CURRENT,
  veilleState: path.join(TMP, 'veille-derniere.json'),
  mailbox: memoryMailbox(),
  auteurs: { pilote: { name: 'Tableau de bord', email: 'pilote@remim.me' }, hermes: { name: 'Hermès', email: 'hermes@remim.me' } },
  writeDraft: async (req) => (calls.ai.push(req), { titre: 'Titre proposé', texte: `Synthèse mise en forme : ${req.avis}` }),
  rephrase: async (texte) => (calls.ai.push({ texte }), `Reformulé : ${texte}`),
  // Applique la modification au fichier du dépôt, en mémoire seulement
  commitContent: async ({ edits, message, author }) => {
    const [{ file, edit }] = edits;
    const after = edit(fs.readFileSync(path.join(ROOT, file), 'utf8'));
    if (after === null) return null;
    calls.commits.push({ file, message, author: author.name, after });
    return { sha: 'f00dcafe1234567' };
  },
  run: async (cmd, args) => {
    if (cmd === 'systemctl') {
      calls.systemctl.push(args);
      return { stdout: 'Mon 2026-12-07 07:00:00 CET\n' };
    }
    calls.deploy.push(args);
    if (deployFails) throw Object.assign(new Error('code 1'), { stdout: 'Publication de f00dcaf…\nÉchec de la publication de f00dcaf : le site reste sur 20261201-x.\n' });
    return { stdout: args[0] === '--rollback' ? 'Retour arrière : b → a.\n' : 'Publication de f00dcaf…\nEn ligne : 20261201-120000-f00dcaf.\n' };
  },
  goatcounter: () => goatToken,
  fetch: async (url) => (assert.equal(url.includes('/total') && url.includes('limit='), false, 'pas de limit sur stats/total'), {
    ok: true,
    json: async () => (url.includes('/total') ? { total: 412 } : url.includes('/hits') ? { hits: [{ path: '/', count: 160 }, { path: '/jury', count: 41 }] } : { stats: [{ name: 'linkedin.com', count: 37 }, { name: '', count: 5 }] }),
  }),
};

const server = createPilot({ db, deps });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.close(); fs.rmSync(TMP, { recursive: true, force: true }); });

const call = async (method, p, { token, body, raw } = {}) => {
  const res = await fetch(BASE + p, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${TOKENS[token] ?? token}` } : {}), ...(body || raw ? { 'Content-Type': 'application/json' } : {}) },
    body: raw ?? (body ? JSON.stringify(body) : undefined),
  });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data, headers: res.headers };
};

const SUJET = site.veille.sujets[0].id;
const news = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/veille', SUJET, 'actualites.json'), 'utf8')).actualites;
const AVIS = "Pour une PME industrielle, ces affaires montrent qu'une faille informatique a des conséquences bien réelles.";

test('authentification : sans jeton, jeton inconnu ou révoqué → 401 ; route inconnue → 404', async () => {
  assert.equal((await call('GET', '/api/etat')).status, 401);
  assert.equal((await call('GET', '/api/etat', { token: 'x'.repeat(43) })).status, 401);
  assert.equal((await call('GET', '/api/etat', { token: 'ancien' })).status, 401);
  assert.equal((await call('GET', '/api/inconnue', { token: 'dashu' })).status, 404);
});

test('portées : Hermès ne publie pas le site, un lecteur ne retire rien', async () => {
  assert.equal((await call('POST', '/api/publier', { token: 'hermes' })).status, 403);
  assert.equal((await call('POST', '/api/retour-arriere', { token: 'hermes' })).status, 403);
  assert.equal((await call('POST', '/api/veille/collecte', { token: 'lecteur' })).status, 403);
  assert.equal(calls.deploy.length, 0);
});

test('état : version en ligne, collecte, sujets à traiter, échanges e-mail', async () => {
  const { status, data } = await call('GET', '/api/etat', { token: 'dashu' });
  assert.equal(status, 200);
  assert.equal(data.site.sha, 'abc1234def');
  assert.deepEqual(data.collecte, { derniere: '2026-11-30 07:09:31', resultat: 'success', prochaine: 'Mon 2026-12-07 07:00:00 CET' });
  assert.deepEqual(data.sujets.map((s) => s.id), site.veille.sujets.map((s) => s.id));
  for (const s of data.sujets) assert.ok(Number.isInteger(s.aTraiter));
  assert.equal(data.echangesEmail, 0);
});

test('actualités : numérotées, les plus récentes d’abord, 30 au plus ; sujet inconnu → 404', async () => {
  const { data } = await call('GET', `/api/veille/${SUJET}/actualites`, { token: 'lecteur' });
  assert.ok(data.length > 0 && data.length <= 30);
  assert.equal(data[0].n, 1);
  for (let i = 1; i < data.length; i++) assert.ok(data[i - 1].date >= data[i].date);
  const todo = await call('GET', `/api/veille/${SUJET}/actualites?a_traiter=true`, { token: 'lecteur' });
  assert.ok(todo.data.length <= data.length);
  assert.equal((await call('GET', '/api/veille/inconnu/actualites', { token: 'lecteur' })).status, 404);
});

test('brouillon puis publication : aucun commit avant « publier », auteur selon le jeton', async () => {
  assert.equal((await call('POST', '/api/syntheses', { token: 'dashu', body: { sujet: SUJET, ids: [news[0].id], avis: 'trop court' } })).status, 400);
  assert.equal((await call('POST', '/api/syntheses', { token: 'dashu', body: { sujet: SUJET, ids: ['inconnue'], avis: AVIS } })).status, 400);
  assert.equal((await call('POST', '/api/syntheses', { token: 'dashu', body: { sujet: 'inconnu', ids: [news[0].id], avis: AVIS } })).status, 400);

  const draft = await call('POST', '/api/syntheses', { token: 'dashu', body: { sujet: SUJET, ids: [news[0].id, news[1].id], avis: AVIS } });
  assert.equal(draft.status, 200);
  assert.equal(draft.data.titre, 'Titre proposé');
  assert.equal(draft.data.sources.length, 2);
  assert.equal(calls.commits.length, 0, 'rien de commité au stade du brouillon');
  assert.equal(calls.ai.at(-1).items.length, 2);

  const pub = await call('POST', `/api/syntheses/${draft.data.id}/publier`, { token: 'dashu', body: { titre: 'Titre retouché' } });
  assert.equal(pub.status, 200);
  assert.deepEqual(pub.data, { publie: true, sha: 'f00dcafe1234567' });
  const commit = calls.commits.at(-1);
  assert.equal(commit.author, 'Tableau de bord');
  assert.match(commit.message, new RegExp(`^veille\\(${SUJET}\\): nouvelle synthèse « \\d{2}/\\d{2}/\\d{4} - Titre retouché »$`));
  assert.match(commit.after, /## \d{2}\/\d{2}\/\d{4} - Titre retouché\n\nSynthèse mise en forme :[\s\S]*\*\*Sources\*\*/);
  assert.equal((await call('POST', `/api/syntheses/${draft.data.id}/publier`, { token: 'dashu' })).status, 404, 'déjà publié');

  const byHermes = await call('POST', '/api/syntheses', { token: 'hermes', body: { sujet: SUJET, ids: [news[2].id], avis: AVIS } });
  await call('POST', `/api/syntheses/${byHermes.data.id}/publier`, { token: 'hermes' });
  assert.equal(calls.commits.at(-1).author, 'Hermès');
});

test('brouillon : version retouchée invalide refusée, abandon, reformulation bornée', async () => {
  const d = await call('POST', '/api/syntheses', { token: 'dashu', body: { sujet: SUJET, ids: [news[0].id], avis: AVIS } });
  assert.equal((await call('POST', `/api/syntheses/${d.data.id}/publier`, { token: 'dashu', body: { texte: 'court' } })).status, 400);
  assert.equal((await call('POST', `/api/syntheses/${d.data.id}/reformuler`, { token: 'dashu', body: { texte: 'x'.repeat(4001) } })).status, 400);
  const r = await call('POST', `/api/syntheses/${d.data.id}/reformuler`, { token: 'dashu', body: { texte: 'Un passage.' } });
  assert.deepEqual(r.data, { texte: 'Reformulé : Un passage.' });
  assert.equal((await call('DELETE', `/api/syntheses/${d.data.id}`, { token: 'dashu' })).status, 200);
  assert.equal((await call('POST', `/api/syntheses/${d.data.id}/publier`, { token: 'dashu' })).status, 404, 'abandonné');
});

test("IA en panne → 502 lisible, sans la suite du message d'erreur", async () => {
  const saved = deps.writeDraft;
  deps.writeDraft = async () => { throw new Error('Copilot CLI a échoué (code 1).\nréponse privée'); };
  const r = await call('POST', '/api/syntheses', { token: 'dashu', body: { sujet: SUJET, ids: [news[0].id], avis: AVIS } });
  deps.writeDraft = saved;
  assert.equal(r.status, 502);
  assert.equal(r.data.erreur, 'IA indisponible : Copilot CLI a échoué (code 1).');
});

test('retrait d’une actualité : commit dédié ; actualité inconnue → 404', async () => {
  assert.equal((await call('DELETE', `/api/veille/${SUJET}/actualites/inconnue`, { token: 'dashu' })).status, 404);
  const r = await call('DELETE', `/api/veille/${SUJET}/actualites/${news[0].id}`, { token: 'dashu' });
  assert.equal(r.status, 200);
  assert.equal(calls.commits.at(-1).message, `veille(${SUJET}): actualité ${news[0].id} retirée (hors sujet)`);
  assert.ok(!JSON.parse(calls.commits.at(-1).after).actualites.some((a) => a.id === news[0].id));
});

test('collecte, publication, retour arrière ; échec de publication → 500 avec la sortie', async () => {
  assert.deepEqual((await call('POST', '/api/veille/collecte', { token: 'dashu' })).data, { lancee: true });
  assert.deepEqual(calls.systemctl.at(-1), ['start', '--no-block', 'veille.service']);
  assert.match((await call('POST', '/api/publier', { token: 'dashu' })).data.sortie, /En ligne/);
  assert.deepEqual(calls.deploy.at(-1), []);
  await call('POST', '/api/retour-arriere', { token: 'dashu' });
  assert.deepEqual(calls.deploy.at(-1), ['--rollback']);
  deployFails = true;
  const failed = await call('POST', '/api/publier', { token: 'dashu' });
  deployFails = false;
  assert.equal(failed.status, 500);
  assert.match(failed.data.sortie, /le site reste sur/);
});

test('visites : 503 sans jeton GoatCounter, sinon totaux, pages et provenance', async () => {
  assert.equal((await call('GET', '/api/visites', { token: 'lecteur' })).status, 503);
  goatToken = 'jeton-goatcounter';
  assert.equal((await call('GET', '/api/visites?jours=12', { token: 'lecteur' })).status, 400);
  const { data } = await call('GET', '/api/visites?jours=30', { token: 'lecteur' });
  assert.deepEqual(data, { jours: 30, total: 412, pages: [{ chemin: '/', vues: 160 }, { chemin: '/jury', vues: 41 }], provenance: [{ source: 'linkedin.com', vues: 37 }, { source: '(direct)', vues: 5 }] });
});

test('corps trop gros → 413 ; JSON illisible → 400', async () => {
  assert.equal((await call('POST', '/api/syntheses', { token: 'hermes', raw: `{"avis":"${'x'.repeat(70_000)}"}` })).status, 413);
  assert.equal((await call('POST', '/api/syntheses', { token: 'hermes', raw: '{pas du json' })).status, 400);
});

test('journal : les opérations récentes, sans contenu de synthèse', async () => {
  const { data } = await call('GET', '/api/journal', { token: 'lecteur' });
  assert.ok(data.some((j) => j.action === 'publication-synthese' && j.qui === 'dashu'));
  assert.ok(!JSON.stringify(data).includes(AVIS));
});

test('mini-interface : servie sans jeton, avec une CSP stricte ; aucune donnée dans la page', async () => {
  const page = await call('GET', '/');
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-security-policy'), /script-src 'self';/);
  assert.match(page.data, /<title>Pilote du portfolio<\/title>/);
  assert.equal((await call('GET', '/ui.js')).status, 200);
});

test('limite : 60 requêtes par minute et par jeton, puis 429', async () => {
  TOKENS.rafale = 'r'.repeat(43);
  addToken('rafale', 'lecture');
  const statuses = [];
  for (let i = 0; i < 70; i++) statuses.push((await call('GET', '/api/journal', { token: 'rafale' })).status);
  assert.equal(statuses.filter((s) => s === 200).length, 60);
  assert.equal(statuses.at(-1), 429);
});
