// =============================================================================
// Secrets transmis par systemd (LoadCredential=) : un fichier par secret dans
// $CREDENTIALS_DIRECTORY, lisible seulement par le service, jamais dans
// l'environnement des autres processus ni dans les journaux.
//   credential('ia-cle')  → jeton de l'IA de la veille
//   credential('smtp')    → « adresse@gmail.com:motdepasse-application »
// Sur le Mac (essais), une variable d'environnement peut le remplacer : voir
// chaque appelant.
// =============================================================================

import fs from 'node:fs';
import path from 'node:path';

export function credential(name) {
  const dir = process.env.CREDENTIALS_DIRECTORY;
  if (!dir) return null;
  try {
    return fs.readFileSync(path.join(dir, name), 'utf8').trim() || null;
  } catch {
    return null;
  }
}

// Jeton de l'IA : VEILLE_IA_CLE (portfolio-veille l'exporte), sinon le credential
export const iaKey = () => process.env.VEILLE_IA_CLE || credential('ia-cle') || undefined;
