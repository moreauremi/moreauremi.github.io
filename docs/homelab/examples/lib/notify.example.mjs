// =============================================================================
// scripts/lib/notify.mjs (exemple) — prévenir Rémi (e-mail, et Hermès)
// -----------------------------------------------------------------------------
// Remplace les issues GitHub de rappel-syntheses.mjs et l'e-mail d'échec des
// workflows. Deux canaux, chacun facultatif :
//   - e-mail par SMTP (Gmail, mot de passe d'application : credential « smtp »,
//     « utilisateur:motdepasse ») ;
//   - Hermès : HERMES_WEBHOOK (URL d'un webhook côté Hermès, par Tailscale) —
//     À ADAPTER selon la façon dont Hermès reçoit des messages (à demander à Rémi).
//
//   node scripts/lib/notify.mjs --echec "La veille du 07/12 a échoué."
// =============================================================================

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import nodemailer from 'nodemailer'; // dépendance à ajouter (phase 1)
import site from '../../content/site.config.js';

const TO = site.contact.email;

function smtpCredentials() {
  const dir = process.env.CREDENTIALS_DIRECTORY;
  if (!dir || !fs.existsSync(path.join(dir, 'smtp'))) return null;
  const [user, ...rest] = fs.readFileSync(path.join(dir, 'smtp'), 'utf8').trim().split(':');
  return { user, pass: rest.join(':') };
}

export async function notify({ titre, texte, lien = null }) {
  const results = [];
  const auth = smtpCredentials();
  if (auth) {
    const transport = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth });
    await transport.sendMail({ from: `Portfolio <${auth.user}>`, to: TO, subject: titre, text: lien ? `${texte}\n\n${lien}` : texte });
    results.push('e-mail');
  }
  if (process.env.HERMES_WEBHOOK) {
    const res = await fetch(process.env.HERMES_WEBHOOK, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: 'portfolio', titre, texte, lien }),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) results.push('hermès');
  }
  return results;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--echec');
  const texte = i >= 0 ? process.argv[i + 1] : process.argv.slice(2).join(' ');
  notify({ titre: 'Portfolio : échec', texte })
    .then((canaux) => console.log(`Prévenu par : ${canaux.join(', ') || 'aucun canal configuré'}`))
    .catch((error) => { console.error(error.message); process.exitCode = 1; });
}
