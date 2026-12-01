# Contexte : ce qui existe aujourd'hui

## 1. Le nouveau site (ce dossier)

Site statique généré par `build.mjs` (Node, `marked`, `gray-matter`) à partir de `content/`. Refonte de décembre 2026, inspirée de umgbhalla.com, dejan.works et catala.dev, qui remplace l'interface « RémiOS ».

- **Pages** : `/` (accueil), `/realisations/` et une page par réalisation, `/parcours/`, `/veille/`, `/jury/` (vue rapide jury, claire, imprimable), `/mentions-legales/`, `/message-envoye/`, `/404.html`, `/remi.json`. Toutes existent aussi sous `/en/`.
- **Thèmes** : sombre par défaut, clair au choix, mémorisé dans `localStorage.theme`. La vue jury est claire par défaut. Un petit script **en ligne** dans `<head>` pose le thème avant l'affichage : à sortir dans un fichier pour la CSP (phase 1).
- **Assets** : `/assets/styles.css` et `/assets/main.js`, **sans empreinte dans le nom**. Ils ne peuvent donc pas être mis en cache longtemps : à corriger en phase 1.
- **Attributs `style="--i:N"`** en ligne (décalage des apparitions) : à remplacer par des classes, ou à autoriser par `style-src-attr 'unsafe-inline'` dans la CSP (phase 1).
- **Formulaire** : Web3Forms (`site.config.js` → `formulaire.cle`, une clé publique par conception). Envoyé en `fetch` vers `https://api.web3forms.com/submit` ; sans JavaScript, POST classique avec redirection vers `/message-envoye/`.
- **Audience** : GoatCounter (`https://remim.goatcounter.com`), par `sendBeacon` ou une image, uniquement si `location.hostname === 'remim.me'`, sans Do Not Track ni GPC, et sans `localStorage.skipgc = 't'` (`#toggle-goatcounter`).
- **Aucun contrôle automatique** pour l'instant, en dehors d'une vérification de liens faite à la main pendant la refonte. À ajouter en phase 1 (`npm run check`).
- **Pas encore de** `robots.txt`, `sitemap.xml` ni données schema.org (RémiOS les avait).

## 2. Le dépôt actuel : `moreauremi/moreauremi.github.io` (RémiOS)

- Front RémiOS : Vite, `src/` (boot Linux, menu whiptail, terminal), `plugins/` (conversion Markdown, SEO, CSP), `index.html`. **Il sera remplacé** par le nouveau site.
- `content/` : **même format** que celui du nouveau site. Le dossier `portfolio/content/` en est une copie du 1er décembre 2026, plus `accueil.js` et `fiches.js`. La source à jour est **celle du dépôt** : la veille y écrit chaque lundi.
- `test/` : `site.test.js`, `pages-statiques.test.js`, `browser.js` (testent le front RémiOS, à retirer ou réécrire) ; `veille-mail.test.js` et `rappel.test.js` (testent les scripts, **à garder**).
- `Dockerfile`, `docker-compose.yml`, `docker/nginx.conf`, `docker/security-headers.conf` : ancienne option d'hébergement sur le homelab, en Docker. La CSP et les en-têtes sont une bonne base, mais on ne garde pas Docker : décision D2.
- `apps-script/veille-mail.js` : relais Gmail (Google Apps Script), à supprimer en phase 8.
- `README.md` : documentation très complète de RémiOS, à réécrire pour le nouveau fonctionnement.

### Workflows GitHub (à remplacer)

| Fichier | Déclencheur | Rôle |
|---|---|---|
| `.github/workflows/deploy.yml` | **push sur `main`**, à la main | lint, build, tests, publication sur Pages |
| `.github/workflows/veille.yml` | lundi 5 h 17 UTC, à la main (et par Apps Script) | `veille.mjs`, commit, publication, `veille-mail.mjs --annonce`, `rappel-syntheses.mjs` |
| `.github/workflows/veille-mail.yml` | à la main (par Apps Script) | traite ma réponse à l'e-mail de veille |
| `.github/workflows/reformuler.yml` | à la main (par le tableau de bord) | reformule un passage de synthèse |

⚠ Tant que `deploy.yml` existe et qu'Actions est actif sur le dépôt, **tout push vers GitHub relance une publication sur Pages**. Il faut couper Actions (réglages du dépôt) avant d'activer le miroir.

### Scripts de veille et leurs liens avec GitHub (lignes du dépôt au 1er décembre 2026)

| Script | Lien avec GitHub | Remplacement |
|---|---|---|
| `scripts/veille.mjs` | aucun appel à GitHub. Importe `../src/utils/tags.js` (l. 38). Variables : `VEILLE_IA_CLE`, `VEILLE_NOUVELLES` | garder ; déplacer `tags.js` dans `scripts/lib/` |
| `scripts/ia.mjs` | Copilot CLI avec `COPILOT_GITHUB_TOKEN` (l. 67), ou une API au format OpenAI | garder tel quel |
| `scripts/veille-mail.mjs` | `github()` (l. 590) : versions brouillons servant de boîte aux lettres (`announce` l. 663, `cleanUp` l. 689) ; commits par l'API Contents (`saveFile` l. 646) ; relance `deploy.yml` (l. 639). Importe `../src/utils/dates.js` et `html.js` (l. 52-53) | boîte aux lettres locale (`lib/mailbox`), commits locaux (`lib/git-lock`), envoi SMTP et lecture IMAP ajoutés. La logique (`respond`, `parseChoices`, `parseValidation`, `announcement`…) est gardée : elle est testée |
| `scripts/reformuler.mjs` | lit et écrit une version brouillon (l. 91) | remplacé par `POST /api/syntheses/{id}/reformuler` dans le pilote, qui garde les consignes de l'IA (`rephrase`, l. 78) |
| `scripts/rappel-syntheses.mjs` | ouvre, commente ou ferme une issue GitHub (l. 66-95) | garder `lastSynthesisDate`, `topicStatus` ; remplacer l'issue par `lib/notify` (e-mail + Hermès) |

`respond(state, deps)` (`veille-mail.mjs` l. 321) reçoit déjà ses dépendances en paramètre, ce qui facilite le remplacement de GitHub.

### Format d'un échange de veille par e-mail (l'état à stocker)

```json
{
  "etape": "a-envoyer | attente | travail",
  "phase": "choix | validation",
  "semaine": "2026-11-30",
  "actualites": [{ "n": 1, "id": "…", "sujet": "cybersecurite", "titre": "…", "url": "…", "source": "…" }],
  "brouillons": [{ "sujet": "…", "numeros": [1, 3], "avis": "…", "titre": "…", "texte": "…" }],
  "mail": { "objet": "…", "texte": "…", "html": "…" },
  "fil": "identifiant du fil (Message-ID du premier e-mail)",
  "vuLe": "date du dernier message traité",
  "reponse": "texte brut de ma dernière réponse",
  "fin": false
}
```

## 3. Le tableau de bord actuel : `dashboard.remim.me`

Dépôt `moreauremi/veille-syntheses`. Site statique sur GitHub Pages, avec un jeton GitHub limité au dépôt du site. Fonctions à retrouver dans le module Hermes Dashboard :
- **vue d'ensemble** : état de chaque veille (dernière synthèse, actualités à traiter, dernière collecte), résultat de la dernière publication et de la dernière collecte, visites ;
- **synthèses** : écrire, faire reformuler un passage par l'IA, choisir les actualités citées en sources, retirer une actualité hors sujet ;
- **régularité** : ancienneté de la dernière synthèse par sujet, avec un rappel au-delà de 21 jours ;
- **visites** sur 7, 30 ou 90 jours, pages les plus vues, provenance.

## 4. Le homelab

- **Proxmox VE** sur un PC. Un second disque de 465 Go en stockage **LVM-thin** (déjà utilisé par dashu pour ses fichiers et ses sauvegardes).
- **dashu / Hermes Dashboard** (`github.com/moreauremi/dashu`) : binaire Rust + htmx + SQLite, dans un **CT LXC Debian 13**, service systemd durci.
  - Accès : tunnel Cloudflare `app.dashu.dev` (DNS de dashu.dev chez Cloudflare) et Tailscale (`tailscale serve`).
  - API JSON à jetons, connecteur MCP (OAuth), dashboard **modulaire**, barre de commandes, appli iPhone (PWA).
  - Sauvegarde nocturne par minuterie systemd. Scripts `dashu-update` et `dashu-restore`.
  - C'est **le modèle à suivre** pour le nouveau conteneur : regarder sa configuration de CT, ses unités systemd et son tunnel avant de créer les siens.
- **Hermès** : l'agent IA de Rémi, joint par iMessage. Il utilise l'API JSON de dashu (jeton) et un accès **SSH à commande forcée** limité à six actions d'administration. Le même modèle est prévu pour le portfolio.
- **Tailscale** : le Mac, l'iPhone, Hermès et les conteneurs sont sur le même tailnet. MagicDNS est probablement actif (à vérifier).

## 5. Domaine et services

- **remim.me** : domaine chez **Namecheap**, DNS chez Namecheap (A vers GitHub Pages, CNAME `www` et `dashboard`). Passera chez Cloudflare (DNS seulement ; le domaine reste chez Namecheap).
- **Web3Forms** : la clé est dans `site.config.js`. Les messages arrivent sur `remimoreau2006@gmail.com`.
- **GoatCounter** : `https://remim.goatcounter.com`. Les statistiques du tableau de bord passent par son API, avec un jeton GoatCounter à créer.
- **IA de la veille** : GitHub Copilot par Copilot CLI (`@github/copilot@1.0.94`), avec l'abonnement Copilot du compte GitHub (jeton `COPILOT_GITHUB_TOKEN`). Ce n'est **pas** GitHub Actions : ça reste autorisé (décision D4).
- **Gmail** : l'envoi et la lecture des e-mails de veille passeront par SMTP et IMAP, avec un **mot de passe d'application** (compte avec validation en deux étapes).

## 6. À demander à Rémi (avant ou pendant la phase concernée)

| Information | Phase | Remarque |
|---|---|---|
| Chemin de son clone local de `moreauremi.github.io` sur le Mac | 1 | sinon, le cloner |
| Où se trouve ce dossier `portfolio/` | 1 | source du nouveau site et de ce kit |
| Nom du nœud Proxmox, stockages (racine et second disque), template Debian 13 disponible | 2 | `pvesm status`, `pveam list local` |
| Numéro de CT libre, adresse IP fixe, passerelle, pont réseau | 2 | `pct list`, plan d'adressage de la box |
| Numéro du CT de dashu, pour copier sa configuration (tun, nesting) | 2 | `/etc/pve/lxc/<id>.conf` |
| Nom du tailnet et MagicDNS | 2, 6 | adresse `portfolio.<tailnet>.ts.net` |
| Accès au compte Cloudflare (DNS de dashu.dev) et méthode de tunnel utilisée pour dashu (jeton ou fichier d'identifiants) | 4 | faire pareil |
| Accès Namecheap, pour changer les serveurs de noms de remim.me | 4 | ⚠ accord explicite |
| Jeton Copilot (ou choix d'une API) | 5 | Rémi le saisit lui-même sur le serveur |
| Mot de passe d'application Gmail | 7 | idem |
| Jeton API GoatCounter (lecture) | 6 | idem |
| Comment Hermès reçoit des messages et appelle des outils (webhook, sondage, MCP ?) | 7 | adapter `hermes/tools.json` |
| Organisation du code de dashu pour un module de dashboard | 6 | lire le dépôt dashu ; ne rien publier sans accord |
| Garder ou non l'ancien RémiOS accessible quelque part (archive) | 8 | par défaut : tag git `remios-final`, rien en ligne |
