// =============================================================================
// pilot/tokens.mjs (exemple) — gérer les jetons de l'API pilote
// -----------------------------------------------------------------------------
//   sudo -u portfolio node pilot/tokens.mjs creer hermes lecture,veille
//   sudo -u portfolio node pilot/tokens.mjs creer dashu lecture,veille,publication
//   sudo -u portfolio node pilot/tokens.mjs liste
//   sudo -u portfolio node pilot/tokens.mjs revoquer hermes
//
// Le jeton (32 octets aléatoires) n'est affiché qu'UNE fois, à la création :
// seule son empreinte SHA-256 est gardée. Le copier directement là où il sert
// (configuration de dashu, secrets d'Hermès), jamais dans un fichier du dépôt.
// =============================================================================

import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const PORTEES = ['lecture', 'veille', 'publication', 'admin'];
const db = new DatabaseSync(process.env.PILOT_DB ?? '/var/lib/portfolio/pilot.db');
db.exec(`CREATE TABLE IF NOT EXISTS jetons (
  nom TEXT PRIMARY KEY, empreinte TEXT NOT NULL UNIQUE, portees TEXT NOT NULL,
  cree_le TEXT NOT NULL DEFAULT (datetime('now')), revoque_le TEXT
)`);

const [commande, nom, portees] = process.argv.slice(2);
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

if (commande === 'creer' && /^[a-z0-9-]{2,30}$/.test(nom ?? '')) {
  const liste = (portees ?? 'lecture').split(',');
  const inconnues = liste.filter((p) => !PORTEES.includes(p));
  if (inconnues.length) throw new Error(`Portées inconnues : ${inconnues.join(', ')} (possibles : ${PORTEES.join(', ')})`);
  const jeton = crypto.randomBytes(32).toString('base64url');
  db.prepare('INSERT OR REPLACE INTO jetons (nom, empreinte, portees, revoque_le) VALUES (?, ?, ?, NULL)').run(nom, sha256(jeton), liste.join(','));
  console.log(`Jeton « ${nom} » (${liste.join(', ')}) — affiché une seule fois :\n${jeton}`);
} else if (commande === 'liste') {
  console.table(db.prepare('SELECT nom, portees, cree_le, revoque_le FROM jetons ORDER BY nom').all());
} else if (commande === 'revoquer' && nom) {
  const r = db.prepare("UPDATE jetons SET revoque_le = datetime('now') WHERE nom = ? AND revoque_le IS NULL").run(nom);
  console.log(r.changes ? `Jeton « ${nom} » révoqué.` : `Aucun jeton actif « ${nom} ».`);
} else {
  console.log('Usage : tokens.mjs creer <nom> <portées> | liste | revoquer <nom>');
  process.exitCode = 2;
}
