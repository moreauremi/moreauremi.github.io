// =============================================================================
// scripts/lib/mailbox.mjs — boîte aux lettres des échanges de veille
// -----------------------------------------------------------------------------
// Remplace les versions (releases) brouillons GitHub de RémiOS, qui servaient
// de boîte aux lettres entre la veille du lundi, le relais Gmail et le
// traitement de mes réponses. Un échange = un état JSON (format dans
// docs/homelab/CONTEXT.md, « Format d'un échange »), rangé dans la base du
// pilote (SQLite intégré à Node 24 : aucun module à installer).
//
// Utilisé par : veille-mail.mjs (--annonce, --relais) et le pilote (vue d'ensemble).
// =============================================================================

import { DatabaseSync } from 'node:sqlite';

export function openMailbox(file = process.env.PILOT_DB ?? '/var/lib/portfolio/pilot.db') {
  const db = new DatabaseSync(file);
  // Base partagée avec le pilote et le relais : en cas d'écriture simultanée,
  // attendre jusqu'à 5 s plutôt qu'échouer (« database is locked »).
  db.exec('PRAGMA busy_timeout = 5000');
  db.exec(`
    CREATE TABLE IF NOT EXISTS echanges (
      id       INTEGER PRIMARY KEY AUTOINCREMENT,
      semaine  TEXT NOT NULL,                       -- AAAA-MM-JJ de la collecte
      etape    TEXT NOT NULL,                       -- a-envoyer | attente | travail
      etat     TEXT NOT NULL,                       -- l'échange complet, en JSON
      cree_le  TEXT NOT NULL DEFAULT (datetime('now')),
      maj_le   TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS echanges_etape ON echanges (etape);
  `);

  const read = (row) => (row ? { id: row.id, ...JSON.parse(row.etat) } : null);

  return {
    // Nouvel échange (lundi) → son numéro
    create(state) {
      const r = db
        .prepare('INSERT INTO echanges (semaine, etape, etat) VALUES (?, ?, ?)')
        .run(state.semaine, state.etape ?? 'a-envoyer', JSON.stringify(state));
      return Number(r.lastInsertRowid);
    },

    get(id) {
      return read(db.prepare('SELECT * FROM echanges WHERE id = ?').get(id));
    },

    // Échanges en cours, éventuellement à une étape donnée
    list({ etape } = {}) {
      const rows = etape
        ? db.prepare('SELECT * FROM echanges WHERE etape = ? ORDER BY id').all(etape)
        : db.prepare('SELECT * FROM echanges ORDER BY id').all();
      return rows.map(read);
    },

    // Enregistre le nouvel état (sans le numéro, qui n'est pas dans le JSON)
    save(id, state) {
      const { id: _ignore, ...rest } = state;
      db.prepare("UPDATE echanges SET etape = ?, etat = ?, maj_le = datetime('now') WHERE id = ?")
        .run(rest.etape, JSON.stringify(rest), id);
    },

    // Échange terminé (fin) ou abandonné
    close(id) {
      db.prepare('DELETE FROM echanges WHERE id = ?').run(id);
    },

    // Échanges sans réponse depuis plus de `days` jours (KEEP_DAYS = 21 dans veille-mail.mjs)
    purgeOlderThan(days) {
      return db.prepare(`DELETE FROM echanges WHERE maj_le < datetime('now', ?)`).run(`-${days} days`).changes;
    },
  };
}

// Pour les tests (test/veille-mail.test.js) : même interface, en mémoire
export function memoryMailbox() {
  const items = new Map();
  let next = 1;
  return {
    create(state) { const id = next++; items.set(id, structuredClone(state)); return id; },
    get(id) { return items.has(id) ? { id, ...structuredClone(items.get(id)) } : null; },
    list({ etape } = {}) { return [...items].filter(([, s]) => !etape || s.etape === etape).map(([id, s]) => ({ id, ...structuredClone(s) })); },
    save(id, state) { const { id: _ignore, ...rest } = state; items.set(id, structuredClone(rest)); },
    close(id) { items.delete(id); },
    purgeOlderThan() { return 0; },
  };
}
