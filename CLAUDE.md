# CLAUDE.md — Portfolio de Rémi Moreau (remim.me)

Ce fichier s'adresse à l'instance Claude qui reprend ce projet. Lis-le en entier avant d'agir.

## Ta mission

Héberger le portfolio de Rémi sur son **homelab Proxmox**, dans un **nouveau conteneur LXC**, avec :
- la **veille technologique** (collecte du lundi, résumés IA, synthèses, e-mails) qui tourne dans ce conteneur ;
- une **API pilote** et un **module « Portfolio » dans Hermes Dashboard** pour tout piloter, aussi depuis **Hermès**, l'agent IA de Rémi ;
- **plus aucun usage de GitHub Pages ni de GitHub Actions**. GitHub reste seulement un miroir du code.

Le plan détaillé, avec les phases, les tâches et les critères « fini quand », est dans `docs/homelab/PLAN.md`. Tu l'exécutes **une phase à la fois**, dans l'ordre.

## À lire, dans cet ordre

1. `docs/homelab/README.md` : carte du kit.
2. `docs/homelab/CONTEXT.md` : l'existant (site, RémiOS, scripts de veille, homelab, dashu, Hermès), et les **informations à demander à Rémi**.
3. `docs/homelab/DECISIONS.md` : les décisions déjà prises. Ne les remets pas en question sans raison nouvelle.
4. `docs/homelab/PLAN.md` : ce qu'il faut faire.
5. `docs/homelab/TESTS.md` : comment prouver que chaque phase est finie.
6. `docs/homelab/examples/` : configurations et scripts d'exemple, à adapter (ils ne sont pas testés tels quels).
7. `docs/homelab/RUNBOOK.md` : l'exploitation courante, à tenir à jour.

## Règles

### Demander l'accord de Rémi avant
Pour chacun de ces gestes, décris ce que tu vas faire, ce qui change et comment revenir en arrière, puis attends un « oui » explicite :
- toute commande sur l'**hôte Proxmox** (création ou modification de CT, stockage, `pct`, `vzdump`) ;
- tout changement **DNS** (serveurs de noms de remim.me, enregistrements Cloudflare), toute création de **tunnel** ;
- la **bascule de remim.me** vers le homelab, la **désactivation de GitHub Pages** et la suppression des workflows, du projet Apps Script ou de `dashboard.remim.me` ;
- la **révocation de jetons** et tout changement dans les comptes de Rémi (GitHub, Cloudflare, Google, Namecheap) ;
- toute modification du **conteneur de dashu** ou de son code. Fais une sauvegarde avant, et ne touche jamais à ses données.

### Secrets
- Aucun secret dans le dépôt, les journaux, les messages de commit ou tes réponses : jeton IA, mot de passe d'application Gmail, jetons de l'API pilote, identifiants du tunnel.
- Sur le serveur, ils vont dans `/etc/portfolio/credentials/` (root, `0600`) et sont transmis aux services par `LoadCredential=`.
- Ne tape jamais un secret toi-même : Rémi le saisit. Tu peux préparer la commande qui le demande sans l'afficher.

### Style du projet (à respecter)
- **Tout en français** : textes du site, commentaires, messages de commit, documentation. Le site a aussi une version anglaise (`/en/`) : tout texte visible ajouté doit l'être dans les deux langues (champs `en`, fichiers `.en.md`).
- **Commentaires qui expliquent le pourquoi**, en tête de fichier et devant chaque bloc non évident, comme dans le reste du dépôt.
- **Messages de commit** au format du dépôt : `veille: actualités du 30/11/2026`, `homelab: publication par git push (post-receive)`, `pilote: API des synthèses`.
- **Aucun script, police ni image chargé depuis un autre site.** Seules exceptions : Web3Forms (formulaire) et GoatCounter (audience). La CSP le garantit, ne l'affaiblis pas.
- **Le contenu reste dans `content/`**, au format actuel, partagé avec RémiOS : Markdown, `site.config.js`, `accueil.js`, `fiches.js`. Le repère `[À COMPLÉTER]` n'est jamais publié.
- **Accessibilité** : navigation au clavier, contrastes AA, `prefers-reduced-motion` respecté, dans les deux thèmes.

### Méthode
- Petites étapes, **un commit par étape cohérente**, sur une branche `homelab` jusqu'à la bascule.
- Avant de dire « fini » : lance les vérifications de `TESTS.md` pour la phase et **montre les résultats**. Ne prétends jamais qu'une chose marche sans l'avoir vérifiée.
- Coche les tâches dans la section « Suivi » de `PLAN.md`, et note dans `docs/homelab/JOURNAL.md` ce qui a été fait, vérifié ou laissé de côté.
- Si un exemple de `examples/` ne marche pas tel quel, corrige ta copie dans `deploy/` et note la différence dans le journal.
- En cas de doute sur un choix qui engage Rémi, pose-lui **une** question claire avec ta recommandation.

## Carte du dépôt (après la phase 1)

```
build.mjs              générateur : content/ → dist/ (FR à la racine, EN sous /en/)
dev.mjs                serveur de développement (http://localhost:4321, rechargement auto)
src/styles.css         mise en forme (thème sombre par défaut, clair sur html[data-theme='light'])
src/main.js            trame de points, carrousels, filtres, onglets, formulaire, GoatCounter, thème
src/theme-init.js      thème posé avant l'affichage (externe : CSP sans script en ligne)
content/               TOUT le contenu (partagé avec RémiOS, même format)
  site.config.js       identité, contact, compétences, certifications, veille (sujets, flux, IA)
  accueil.js           textes propres au site (accueil, parcours, réalisations mises en avant)
  fiches.js            pages courtes des réalisations (projet, architecture, stack et pourquoi)
  realisations/*.md    fiches complètes (titres, dates, résumés, compétences) + .en.md
  pages/*.md           présentation, alternance, veille (+ .en.md)
  veille/<sujet>/      sujet.md, syntheses.md, actualites.json
scripts/               veille.mjs, veille-mail.mjs, rappel-syntheses.mjs, reformuler.mjs, ia.mjs
  lib/                 mailbox, git-lock, mail (SMTP/IMAP), notify, credentials, dates, html, tags
  check-*.mjs          contrôles de dist/ (liens et ancres ; CSP, [À COMPLÉTER], empreintes)
test/                  tests des scripts (node --test)
pilot/                 API pilote (Node, node:sqlite), créée en phase 6
deploy/                configurations du serveur (nginx, systemd, scripts) versionnées
docs/homelab/          ce kit : plan, contexte, décisions, tests, exploitation, exemples
```

## Commandes utiles

```bash
npm install            # dépendances (build : marked, gray-matter ; e-mails : nodemailer, imapflow, mailparser)
npm run dev            # site local, http://localhost:4321
npm run build          # dist/
npm run check          # build + contrôles (liens, HTML, CSP, [À COMPLÉTER], tests) : lancé avant chaque publication
DRAFTS=1 npm run dev   # brouillons et repères visibles
```

Sur le serveur, les noms et chemins sont fixés dans `DECISIONS.md` (utilisateur `portfolio`, `/srv/portfolio`, services `portfolio-*` et `veille*`). Garde-les identiques partout.
