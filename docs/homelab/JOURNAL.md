# Journal de bord

Une entrée par session de travail : date, phase, ce qui a été fait, ce qui a été **vérifié** (avec la commande), ce qui reste ou a été laissé de côté, les écarts avec les exemples.

## Modèle

```
## AAAA-MM-JJ — Phase N : titre
Fait :
- …
Vérifié :
- `commande` → résultat
Écarts / à reprendre :
- …
Accords de Rémi obtenus :
- …
```

---

## 2026-12-01 — Préparation du kit
Fait :
- Nouveau site (dossier `portfolio/`) : FR/EN, thèmes clair/sombre, vue jury, synthèses, formulaire Web3Forms, GoatCounter, pages courtes des réalisations (`content/fiches.js`).
- Kit `docs/homelab/` et `CLAUDE.md` rédigés.
Vérifié :
- 37 pages construites, 0 lien interne cassé, rendu vérifié sur ordinateur et mobile (375 px), dans les deux thèmes.
- Exemples : syntaxe des scripts shell (`bash -n`), des modules JS (`node --check`), de `tools.json` et de l'OpenAPI (11 routes).
- En bac à sable (Node 24, dépôt nu de test) : `mailbox` (création, changement d'étape, liste), `git-lock` (commit d'auteur « Hermès » poussé dans le dépôt nu ; écriture hors de `content/` refusée), `tokens` (création, liste).
- Non testés : tout ce qui touche au serveur (Proxmox, systemd, nginx, cloudflared, polkit, Tailscale), `server.example.mjs` en fonctionnement, `notify` (SMTP).
Reste :
- Tout le plan, à partir de la phase 1.

## 2026-12-01 — Phase 1 : un seul code
Fait :
- `original/` n'était pas un dépôt git (copie sans `.git`) : avec l'accord de Rémi, `moreauremi/moreauremi.github.io` cloné dans `portfoliov4/moreauremi.github.io`. Comparé à `original/` : seules différences, les deux synthèses du 01/12/2026, présentes dans le clone (plus récent). Rien de perdu.
- Tag `remios-final` sur `main` (9028293), branche `homelab`. **Ni le tag ni la branche ne sont poussés** sur GitHub.
- Front RémiOS retiré (Vite, `src/`, `plugins/`, `reference/`, `index.html`, pages 403/404/503, eslint, stylelint, tests du front). `dates.js`, `html.js`, `tags.js` déplacés dans `scripts/lib/` ; polices dans `public/fonts/`.
- Nouveau site copié depuis `portfolio/` ; `content/` du dépôt gardé, plus `accueil.js` et `fiches.js`.
- Corrections du site : `assets/theme-init.<hash>.js` externe, assets avec empreinte, classes `.d1` à `.d3`, `robots.txt`, `sitemap.xml` (32 adresses FR/EN, hreflang), JSON-LD `Person`, mentions légales (auto-hébergement, Cloudflare, journaux aux IP tronquées sur 14 jours).
- `npm run check` = build + `scripts/check-links.mjs` + `scripts/check-dist.mjs` + `html-validate` + `node --test`.
- Scripts sans GitHub : `scripts/lib/{mailbox,git-lock,mail,notify,credentials}.mjs` ; `veille-mail.mjs --annonce [--essai]` et `--relais` ; `rappel-syntheses.mjs` passe par `notify` ; `reformuler.mjs` devient un module pour le pilote.
Vérifié (sur le Mac, Node 24.21) :
- `npm ci && npm run check` → code de sortie 0 : 10 réalisations FR et EN, 956 liens internes (0 erreur), 118 fichiers, 3 assets avec empreinte, `html-validate` sans erreur, 17 tests au vert. Contre-épreuve : un lien cassé, une ancre absente, un `[À COMPLÉTER]` et un `style=` ajoutés à la main dans `dist/` sont tous détectés (code 1).
- `grep -rn "api.github.com\|releases\|/issues\|workflow" scripts/ --include='*.mjs'` → 2 lignes, des commentaires d'historique (`notify.mjs`, `mailbox.mjs`).
- `grep -rn "src/utils" scripts/` → rien.
- `node scripts/veille.mjs --sans-ia --sujet cybersecurite` → flux lus, candidats affichés, aucun fichier modifié.
- `dist/robots.txt` et `dist/sitemap.xml` présents, `cv-remi-moreau` : 1 ; 0 page avec un `<script>` en ligne ; 0 `style="` dans `dist/index.html` ; `dist/assets/` : `main.<hash>.js`, `styles.<hash>.css`, `theme-init.<hash>.js`.
- `git-lock` sur un dépôt nu de test : commit d'auteur « Veille automatique » poussé ; doublon → rien ; écriture hors de `content/` refusée ; verrou rendu.
- Navigateur (`npm run dev`, qui envoie maintenant la même CSP que nginx) : `/`, `/realisations/dashu/`, `/veille/`, `/jury/`, `/en/`, mentions légales FR et EN en 200 ; aucune erreur dans la console (donc aucune violation de CSP) ; bascule clair/sombre mémorisée et reprise au chargement par `theme-init.js` ; `.d1` donne bien `--i: 1`.
Écarts / à reprendre :
- Le volet navigateur était masqué pendant la vérification : les animations d'apparition y restent figées en cours de route. Même comportement sur le site de décembre (`portfolio/dist`) servi à côté : ce n'est pas une régression. Le rendu final, à l'œil, reste à confirmer par Rémi (`npm run dev`), comme Lighthouse et axe (phase 4).
- Docker (`Dockerfile`, `docker-compose.yml`, `docker/`) retiré dès la phase 1 (décision D2) : il construisait avec Vite, qui n'existe plus. Sa CSP est déjà reprise dans `examples/nginx/`.
- Classes `.d1` à `.d3` (et non `.d4`) : les décalages vont de 0 à 3, 0 = sans classe.
- Contrôles en deux scripts : `check-links.mjs` (liens, ancres, redirections) et `check-dist.mjs` (`[À COMPLÉTER]`, scripts, styles et `on…=` en ligne, empreintes, robots, sitemap).
- `mail.mjs` ajouté (pas d'exemple) : `nodemailer`, `imapflow` et **`mailparser`** (décodage des e-mails reçus), en `dependencies`, chargés seulement à l'usage.
- `credentials.mjs` : les scripts lisent eux-mêmes le credential `ia-cle` (et `smtp`), car l'exemple `veille-mail.service` ne fait pas l'`export VEILLE_IA_CLE` de `portfolio-veille`. Sur le Mac : `VEILLE_IA_CLE`, `VEILLE_SMTP`, `PILOT_DB`.
- Synthèse publiée par e-mail : auteur « Veille automatique » (l'exemple de `git-lock` proposait « Tableau de bord »).
- Lien du tableau de bord dans les e-mails : variable `PORTFOLIO_TABLEAU_DE_BORD` (adresse Tailscale, connue en phase 6) ; sans elle, le texte dit « module Portfolio ».
- **À vérifier en phase 7** : le relais envoie depuis le compte de Rémi vers lui-même. Il faut s'assurer que Gmail ajoute bien `Authentication-Results: … dkim=pass` sur ces réponses (message de soi à soi) ; sinon, adapter `acceptReply()` (par exemple, en se fiant au fil + à l'adresse pour les messages reçus par IMAP du même compte).
- Non testés : SMTP et IMAP réels, `notify` (aucun secret sur le Mac), `--relais` de bout en bout.
- `build.mjs` écrit encore `CNAME` (GitHub Pages) : à retirer en phase 4, étape 6. `.github/workflows/` et `apps-script/` gardés (étape 9). Le `README.md` décrit encore RémiOS : réécrit en phase 8.
Accords de Rémi obtenus :
- Cloner le dépôt à côté de `original/` et y travailler.

