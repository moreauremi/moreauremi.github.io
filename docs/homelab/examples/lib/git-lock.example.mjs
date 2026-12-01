// =============================================================================
// scripts/lib/git-lock.mjs (exemple) — écrire du contenu, en un commit, sous verrou
// -----------------------------------------------------------------------------
// Remplace l'API Contents de GitHub (saveFile de veille-mail.mjs) et la
// relance de deploy.yml : on modifie les fichiers dans /srv/portfolio/work,
// on fait UN commit avec son auteur, puis on pousse vers repo.git, dont le
// hook post-receive publie le site.
//
// Verrou : un dossier créé de façon atomique (mkdir), partagé avec
// portfolio-veille (bash). Un verrou abandonné depuis plus de 10 minutes
// (processus tué) est repris.
//
// Seuls les fichiers de content/ peuvent être écrits par ce chemin : le pilote
// et Hermès ne modifient jamais le code.
// =============================================================================

import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
const WORK = process.env.PORTFOLIO_WORK ?? '/srv/portfolio/work';
const LOCK = process.env.PORTFOLIO_GIT_LOCK ?? '/var/lib/portfolio/locks/git.d';
const STALE_MS = 10 * 60_000;
const WAIT_MS = 2 * 60_000;

export const AUTEURS = {
  pilote: { name: 'Tableau de bord', email: 'pilote@remim.me' },
  hermes: { name: 'Hermès', email: 'hermes@remim.me' },
  veille: { name: 'Veille automatique', email: 'veille@remim.me' },
};

const git = (...args) => run('git', args, { cwd: WORK, maxBuffer: 10 * 1024 * 1024 });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function withGitLock(fn) {
  const start = Date.now();
  for (;;) {
    try {
      fs.mkdirSync(LOCK);
      break;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      let age = 0;
      try {
        age = Date.now() - fs.statSync(LOCK).mtimeMs;
      } catch {
        continue; // rendu entre-temps : on réessaie tout de suite
      }
      if (age > STALE_MS) {
        fs.rmSync(LOCK, { recursive: true, force: true });
        continue;
      }
      if (Date.now() - start > WAIT_MS) throw new Error('Verrou git occupé depuis 2 minutes (collecte en cours ?).');
      await sleep(1000);
    }
  }
  try {
    return await fn();
  } finally {
    fs.rmSync(LOCK, { recursive: true, force: true });
  }
}

// edits : [{ file: 'content/veille/<sujet>/syntheses.md', edit: (texte) => nouveauTexte | null }]
// → { sha, sortie } (sortie : ce que le hook a affiché pendant la publication), ou null si rien n'a changé
export async function commitContent({ edits, message, author }) {
  for (const { file } of edits) {
    if (!/^content\/[\w./-]+$/.test(file) || file.includes('..')) throw new Error(`Écriture refusée hors de content/ : ${file}`);
  }
  return withGitLock(async () => {
    await git('pull', '-q', '--rebase', 'origin', 'main');
    const changed = [];
    for (const { file, edit } of edits) {
      const abs = path.join(WORK, file);
      const before = fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : '';
      const after = edit(before);
      if (after === null || after === before) continue;
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, after);
      changed.push(file);
    }
    if (changed.length === 0) return null;
    await git('add', '--', ...changed);
    await git('-c', `user.name=${author.name}`, '-c', `user.email=${author.email}`, 'commit', '-q', '-m', message);
    const sha = (await git('rev-parse', 'HEAD')).stdout.trim();
    // Le push déclenche post-receive → portfolio-deploy ; sa sortie arrive sur stderr (« remote: … »)
    const { stderr } = await git('push', 'origin', 'main');
    return { sha, sortie: stderr };
  });
}

// Exemple d'usage (veille-mail.mjs, publishDrafts) :
//   import { insertSynthesis } from '../veille-mail.mjs';
//   await commitContent({
//     edits: [{ file: `content/veille/${b.sujet}/syntheses.md`, edit: (src) => insertSynthesis(src, { titre, texte: b.texte }) }],
//     message: `veille(${b.sujet}): nouvelle synthèse « ${titre} »`,
//     author: AUTEURS.pilote,
//   });
