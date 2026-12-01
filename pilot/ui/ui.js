// =============================================================================
// Mini-interface de secours du pilote (voir index.html)
// -----------------------------------------------------------------------------
// Tout passe par l'API du pilote, avec le jeton saisi (sessionStorage). Le
// texte venu de l'API (titres, résumés, journal) est inséré avec textContent,
// jamais en HTML : un titre d'actualité ne peut pas injecter de balise.
// Les actions qui publient, retirent ou reviennent en arrière demandent une
// confirmation.
// =============================================================================

const $ = (id) => document.getElementById(id);
const KEY = 'pilote-jeton';
let token = null;
let draftId = null;
try { token = sessionStorage.getItem(KEY); } catch { /* stockage refusé : reconnexion à chaque fois */ }

function status(message, kind = '') {
  $('statut').textContent = message;
  $('statut').className = kind;
}

async function api(method, path, body) {
  const res = await fetch(path, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) logout();
  if (!res.ok) throw new Error(data.erreur ?? `Erreur ${res.status}`);
  return data;
}

// Bouton occupé pendant l'appel ; le message de résultat va dans #statut
async function busy(button, label, fn) {
  button.disabled = true;
  status(`${label}…`);
  try {
    const result = await fn();
    return result;
  } catch (error) {
    status(error.message, 'erreur');
    return undefined;
  } finally {
    button.disabled = false;
  }
}

const el = (tag, text, cls) => {
  const e = document.createElement(tag);
  if (text != null) e.textContent = text;
  if (cls) e.className = cls;
  return e;
};
const frDate = (iso) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : 'aucune');
const daysSince = (iso) => (iso ? Math.floor((Date.now() - Date.parse(`${iso}T12:00:00`)) / 86_400_000) : null);

// --- État ----------------------------------------------------------------------------
async function loadState() {
  const etat = await api('GET', '/api/etat');
  const dl = $('etat');
  dl.replaceChildren();
  const row = (dt, dd, cls) => { dl.append(el('dt', dt), el('dd', dd, cls)); };
  row('En ligne', etat.site.version ?? 'inconnue');
  row('Dernière collecte', `${etat.collecte.derniere ?? '—'} (${etat.collecte.resultat ?? '—'})`);
  row('Prochaine collecte', etat.collecte.prochaine ?? '—');
  for (const s of etat.sujets) {
    const jours = daysSince(s.derniereSynthese);
    row(s.nom, `${s.aTraiter} à traiter · synthèse ${frDate(s.derniereSynthese)}`, jours === null || jours > 21 ? 'retard' : '');
  }
  row('Échanges e-mail', String(etat.echangesEmail));
  const select = $('sujet');
  if (!select.options.length) {
    for (const s of etat.sujets) select.append(new Option(s.nom, s.id));
    await loadNews();
  }
}

async function loadNews() {
  const sujet = $('sujet').value;
  const list = $('actualites');
  list.replaceChildren();
  const items = await api('GET', `/api/veille/${encodeURIComponent(sujet)}/actualites?a_traiter=true`);
  if (!items.length) list.append(el('li', 'Aucune actualité à traiter.'));
  for (const a of items) {
    const li = el('li');
    const box = el('input');
    box.type = 'checkbox';
    box.value = a.id;
    box.id = `a-${a.id}`;
    const label = el('label');
    label.htmlFor = box.id;
    label.append(el('span', `${a.n}. ${a.titre}`), el('br'), el('span', `${a.source} · ${frDate(a.date)}`, 'meta'));
    const remove = el('button', 'Retirer', 'secondaire');
    remove.type = 'button';
    remove.setAttribute('aria-label', `Retirer « ${a.titre} » (hors sujet)`);
    remove.addEventListener('click', () => removeNews(sujet, a, remove));
    li.append(box, label, remove);
    list.append(li);
  }
}

async function loadJournal() {
  const items = await api('GET', '/api/journal');
  $('journal').replaceChildren(...items.slice(0, 20).map((j) => el('li', `${j.quand} · ${j.qui} · ${j.action}${j.detail ? ` · ${j.detail}` : ''}`)));
}

async function refresh() {
  await Promise.all([loadState(), loadJournal()]).catch((e) => status(e.message, 'erreur'));
}

// --- Actions ---------------------------------------------------------------------------
async function removeNews(sujet, a, button) {
  if (!confirm(`Retirer « ${a.titre} » ? Un commit sera fait et le site republié.`)) return;
  const r = await busy(button, 'Retrait', () => api('DELETE', `/api/veille/${encodeURIComponent(sujet)}/actualites/${encodeURIComponent(a.id)}`));
  if (r) { status('Actualité retirée.', 'ok'); await loadNews(); await loadJournal(); }
}

function showDraft(d) {
  draftId = d.id;
  $('brouillon-id').textContent = d.id;
  $('titre').value = d.titre;
  $('texte').value = d.texte;
  $('brouillon').hidden = false;
  $('titre').focus();
}

async function prepare() {
  const ids = [...document.querySelectorAll('#actualites input:checked')].map((b) => b.value);
  if (!ids.length) return status('Choisir au moins une actualité.', 'erreur');
  const d = await busy($('preparer'), "Rédaction par l'IA (jusqu'à une minute)", () => api('POST', '/api/syntheses', { sujet: $('sujet').value, ids, avis: $('avis').value }));
  if (d) { showDraft(d); status('Brouillon prêt : relire, retoucher, puis publier.', 'ok'); }
}

async function rephrase() {
  const t = $('texte');
  const [start, end] = [t.selectionStart, t.selectionEnd];
  if (start === end) return status('Sélectionner le passage à reformuler.', 'erreur');
  const r = await busy($('reformuler'), 'Reformulation', () => api('POST', `/api/syntheses/${draftId}/reformuler`, { texte: t.value.slice(start, end) }));
  if (r && confirm(`Remplacer le passage par :\n\n${r.texte}`)) {
    t.setRangeText(r.texte, start, end, 'select');
    status('Passage remplacé.', 'ok');
  }
}

async function publish() {
  if (!confirm(`Publier « ${$('titre').value} » sur remim.me ?`)) return;
  const r = await busy($('publier'), 'Publication', () => api('POST', `/api/syntheses/${draftId}/publier`, { titre: $('titre').value, texte: $('texte').value }));
  if (r) {
    $('brouillon').hidden = true;
    $('avis').value = '';
    status(`Publiée${r.sha ? ` (commit ${r.sha.slice(0, 7)})` : ' (déjà présente)'} : le site est à jour dans une minute.`, 'ok');
    await refresh();
    await loadNews();
  }
}

async function abandon() {
  if (!confirm('Abandonner ce brouillon ?')) return;
  const r = await busy($('abandonner'), 'Abandon', () => api('DELETE', `/api/syntheses/${draftId}`));
  if (r) { $('brouillon').hidden = true; status('Brouillon abandonné.', 'ok'); }
}

async function action(button, question, label, path) {
  if (question && !confirm(question)) return;
  const r = await busy(button, label, () => api('POST', path));
  if (r) { status(r.sortie?.split('\n').pop() ?? 'Fait.', 'ok'); await refresh(); }
}

// --- Connexion ----------------------------------------------------------------------------
function logout() {
  token = null;
  try { sessionStorage.removeItem(KEY); } catch { /* rien */ }
  $('app').hidden = true;
  $('connexion').hidden = false;
}

async function start() {
  $('connexion').hidden = true;
  $('app').hidden = false;
  status('');
  await refresh();
}

$('form-jeton').addEventListener('submit', async (e) => {
  e.preventDefault();
  token = $('jeton').value.trim();
  $('jeton').value = '';
  try { sessionStorage.setItem(KEY, token); } catch { /* rien */ }
  await start();
});
$('deconnexion').addEventListener('click', logout);
$('sujet').addEventListener('change', () => loadNews().catch((e) => status(e.message, 'erreur')));
$('preparer').addEventListener('click', prepare);
$('reformuler').addEventListener('click', rephrase);
$('publier').addEventListener('click', publish);
$('abandonner').addEventListener('click', abandon);
$('collecte').addEventListener('click', () => action($('collecte'), null, 'Lancement de la collecte', '/api/veille/collecte'));
$('republier').addEventListener('click', () => action($('republier'), 'Republier le site maintenant ?', 'Publication (jusqu\'à quelques minutes)', '/api/publier'));
$('retour').addEventListener('click', () => action($('retour'), 'Revenir à la version précédente du site ?', 'Retour arrière', '/api/retour-arriere'));

if (token) start();
