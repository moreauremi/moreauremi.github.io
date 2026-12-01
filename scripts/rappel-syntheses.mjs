// =============================================================================
// Rappel de régularité des synthèses de veille
// -----------------------------------------------------------------------------
// Lancé chaque lundi après la collecte (portfolio-veille). Pour chaque sujet
// de veille, la date de la dernière synthèse est lue dans son titre
// (« 19/01/2027 - … », format du tableau de bord). Si un sujet n'a aucune
// synthèse, ou rien depuis 21 jours, je suis prévenu (scripts/lib/notify.mjs :
// e-mail, et Hermès). Chaque lundi tant qu'un sujet reste en retard.
// (Dans RémiOS, une issue GitHub jouait ce rôle.)
//
// `node scripts/rappel-syntheses.mjs --essai` : affiche seulement le bilan.
// =============================================================================

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const MAX_DAYS = 21; // au-delà, le sujet est en retard
const TITLE = 'Veille : synthèses à écrire';
const DAY = 24 * 60 * 60 * 1000;

// Texte de syntheses.md → date (AAAA-MM-JJ) de la synthèse la plus récente,
// d'après les titres « ## JJ/MM/AAAA … » hors commentaires ; null si aucune
export function lastSynthesisDate(markdown) {
  const visible = markdown.replace(/<!--[\s\S]*?-->/g, '');
  const dates = [...visible.matchAll(/^## .*?(\d{2})\/(\d{2})\/(\d{4})/gm)].map(([, d, m, y]) => `${y}-${m}-${d}`);
  return dates.sort().at(-1) ?? null;
}

// Bilan d'un sujet : { nom, derniere, jours, enRetard }
export function topicStatus(nom, markdown, today = new Date()) {
  const derniere = lastSynthesisDate(markdown);
  const jours = derniere ? Math.floor((Date.parse(today.toISOString().slice(0, 10)) - Date.parse(derniere)) / DAY) : null;
  return { nom, derniere, jours, enRetard: jours === null || jours > MAX_DAYS };
}

// Message de rappel : un sujet par ligne, ceux en retard d'abord
export function reminderText(statuses) {
  const line = (s) =>
    s.derniere
      ? `- ${s.enRetard ? '⚠️' : '✅'} ${s.nom} : dernière synthèse il y a ${s.jours} jour${s.jours > 1 ? 's' : ''} (${s.derniere.split('-').reverse().join('/')})`
      : `- ⚠️ ${s.nom} : aucune synthèse pour l'instant`;
  return [
    `Une veille régulière se voit à l'oral : au moins une synthèse par sujet toutes les ${MAX_DAYS / 7} semaines.`,
    '',
    ...[...statuses].sort((a, b) => Number(b.enRetard) - Number(a.enRetard)).map(line),
    '',
    'À écrire depuis le tableau de bord, ou en répondant à l\'e-mail de veille du lundi. Ce rappel revient chaque lundi tant qu\'un sujet est en retard.',
  ].join('\n');
}

async function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const { default: site } = await import(pathToFileURL(path.join(root, 'content/site.config.js')).href);
  const statuses = site.veille.sujets.map((s) => {
    const file = path.join(root, 'content/veille', s.id, 'syntheses.md');
    return topicStatus(s.nom, fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '');
  });
  for (const s of statuses) console.log(`${s.enRetard ? '! ' : '  '}${s.nom} : ${s.derniere ?? 'aucune synthèse'}${s.jours !== null ? ` (il y a ${s.jours} j)` : ''}`);
  const late = statuses.filter((s) => s.enRetard);
  if (process.argv.includes('--essai')) return;

  if (!late.length) return console.log('Tous les sujets sont à jour.');
  const { notify } = await import('./lib/notify.mjs');
  const canaux = await notify({ titre: TITLE, texte: reminderText(statuses) });
  console.log(`Rappel envoyé (${canaux.join(', ') || 'aucun canal configuré'}) : ${late.map((s) => s.nom).join(', ')}.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`Rappel des synthèses : ${error.message}`);
    process.exit(1);
  });
}
