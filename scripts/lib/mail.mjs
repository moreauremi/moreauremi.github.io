// =============================================================================
// E-mails de la veille : envoi par SMTP, lecture des réponses par IMAP (Gmail)
// -----------------------------------------------------------------------------
// Remplace le relais Apps Script de RémiOS (apps-script/veille-mail.js), qui
// lisait la boîte Gmail depuis le compte Google. Ici, le conteneur se connecte
// à Gmail avec un mot de passe d'application (credential « smtp »,
// « adresse:motdepasse »), le même pour l'envoi et la lecture.
//
// nodemailer, imapflow et mailparser ne sont chargés qu'au premier envoi ou à
// la première lecture : les tests et les autres scripts n'en ont pas besoin.
// =============================================================================

import { credential } from './credentials.mjs';

const SMTP = { host: 'smtp.gmail.com', port: 465, secure: true };
const IMAP = { host: 'imap.gmail.com', port: 993, secure: true };

// « adresse:motdepasse » → { user, pass } ; null si le secret n'est pas déposé
export function mailAccount() {
  const raw = process.env.VEILLE_SMTP || credential('smtp');
  if (!raw || !raw.includes(':')) return null;
  const [user, ...rest] = raw.split(':');
  return { user: user.trim(), pass: rest.join(':').trim() };
}

function account() {
  const auth = mailAccount();
  if (!auth) throw new Error('compte e-mail absent (credential « smtp » : adresse:motdepasse-application).');
  return auth;
}

// Envoie un e-mail → son Message-ID (pour reconnaître les réponses dans le fil).
// inReplyTo / references : l'e-mail reste dans le fil ouvert par le premier envoi.
export async function sendMail({ to, subject, text, html, inReplyTo, references }) {
  const { default: nodemailer } = await import('nodemailer');
  const auth = account();
  const transport = nodemailer.createTransport({ ...SMTP, auth });
  const info = await transport.sendMail({
    from: { name: 'Portfolio · veille', address: auth.user },
    to,
    subject,
    text,
    ...(html ? { html } : {}),
    ...(inReplyTo ? { inReplyTo, references } : {}),
  });
  return info.messageId;
}

// Messages de la boîte de réception reçus depuis `since` (Date) et venant de
// `from` → [{ messageId, inReplyTo, references[], date, from, authResults[], text }].
// Le tri (fil, signature DKIM) est fait par l'appelant : voir acceptReply() dans
// veille-mail.mjs, testée sans réseau.
export async function fetchMessages({ from, since }) {
  const { ImapFlow } = await import('imapflow');
  const { simpleParser } = await import('mailparser');
  const client = new ImapFlow({ ...IMAP, auth: account(), logger: false });
  await client.connect();
  const out = [];
  const lock = await client.getMailboxLock('INBOX');
  try {
    const uids = await client.search({ from, since }, { uid: true });
    if (uids?.length) {
      for await (const msg of client.fetch(uids, { source: true }, { uid: true })) {
        const parsed = await simpleParser(msg.source);
        const header = (name) => {
          const v = parsed.headers.get(name);
          return v == null ? [] : (Array.isArray(v) ? v : [v]).map(String);
        };
        out.push({
          messageId: parsed.messageId ?? null,
          inReplyTo: parsed.inReplyTo ?? null,
          references: [parsed.references ?? []].flat(),
          date: parsed.date ?? null,
          from: parsed.from?.value?.[0]?.address?.toLowerCase() ?? '',
          authResults: header('authentication-results'),
          text: parsed.text ?? '',
        });
      }
    }
  } finally {
    lock.release();
    await client.logout();
  }
  return out;
}
