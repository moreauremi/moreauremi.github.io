// =============================================================================
// scripts/lib/notify.mjs — prévenir Rémi (e-mail, et Hermès)
// -----------------------------------------------------------------------------
// Remplace les issues GitHub de rappel-syntheses.mjs et l'e-mail d'échec des
// workflows. Deux canaux, chacun facultatif :
//   - e-mail par SMTP (Gmail, mot de passe d'application : credential « smtp ») ;
//   - Hermès : HERMES_WEBHOOK (URL d'un webhook côté Hermès, par Tailscale).
//     À ADAPTER en phase 7, selon la façon dont Hermès reçoit des messages.
// Sans aucun canal configuré (sur le Mac), le message est seulement affiché.
//
//   node scripts/lib/notify.mjs --echec "La veille du 07/12 a échoué."
// =============================================================================

import { fileURLToPath } from 'node:url';
import site from '../../content/site.config.js';
import { mailAccount, sendMail } from './mail.mjs';

// → liste des canaux utilisés (« e-mail », « hermès »)
export async function notify({ titre, texte, lien = null }) {
  const results = [];
  if (mailAccount()) {
    await sendMail({ to: site.contact.email, subject: titre, text: lien ? `${texte}\n\n${lien}` : texte });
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
  if (!results.length) console.log(`[notification non envoyée, aucun canal configuré] ${titre} : ${texte}`);
  return results;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--echec');
  const texte = i >= 0 ? process.argv[i + 1] : process.argv.slice(2).join(' ');
  notify({ titre: 'Portfolio : échec', texte })
    .then((canaux) => console.log(`Prévenu par : ${canaux.join(', ') || 'aucun canal configuré'}`))
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    });
}
