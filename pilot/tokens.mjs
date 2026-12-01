// =============================================================================
// pilot/tokens.mjs — gérer les jetons de l'API pilote
// -----------------------------------------------------------------------------
// Dans le CT (sudo n'y est pas installé) :
//   cd /srv/portfolio/work
//   runuser -u portfolio -- node pilot/tokens.mjs creer hermes lecture,veille
//   runuser -u portfolio -- node pilot/tokens.mjs creer dashu lecture,veille,publication
//   runuser -u portfolio -- node pilot/tokens.mjs liste
//   runuser -u portfolio -- node pilot/tokens.mjs revoquer hermes
//
// Le jeton (32 octets aléatoires) n'est affiché qu'UNE fois, à la création :
// seule son empreinte SHA-256 est gardée. Le copier directement là où il sert
// (configuration de dashu, secrets d'Hermès), jamais dans un fichier du dépôt.
// Recréer un jeton du même nom remplace (et invalide) l'ancien.
// =============================================================================

import crypto from 'node:crypto';
import { openPilotDb, sha256 } from './server.mjs';

const PORTEES = ['lecture', 'veille', 'publication', 'admin'];
const db = openPilotDb(process.env.PILOT_DB ?? '/var/lib/portfolio/pilot.db');
const [commande, nom, portees] = process.argv.slice(2);

if (commande === 'creer' && /^[a-z0-9-]{2,30}$/.test(nom ?? '')) {
  const liste = [...new Set((portees ?? 'lecture').split(','))];
  const inconnues = liste.filter((p) => !PORTEES.includes(p));
  if (inconnues.length) {
    console.error(`Portées inconnues : ${inconnues.join(', ')} (possibles : ${PORTEES.join(', ')})`);
    process.exit(2);
  }
  const jeton = crypto.randomBytes(32).toString('base64url');
  db.prepare('INSERT OR REPLACE INTO jetons (nom, empreinte, portees, cree_le, revoque_le) VALUES (?, ?, ?, datetime(\'now\'), NULL)')
    .run(nom, sha256(jeton), liste.join(','));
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
