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

## 2026-12-01 — Phase 2 : le conteneur
Fait :
- Accès : clé `~/.ssh/claude_pve` du Mac, `root@100.81.161.44` (nœud Tailscale `pve`). Première tentative sur `100.87.60.74`, qui est la VM « projet-bts » (refusée, rien de fait).
- Inventaire en lecture : Proxmox VE 9.2, CT 100 hermes et 101 dashu (vmbr0, DHCP, mêmes lignes TUN), VM 200 projet-bts (vmbr1 isolé) ; stockages `local-lvm` et `ssd2` (LVM-thin, second disque) ; modèle `debian-13-standard_13.6-1`.
- CT 102 « portfolio » créé (`deploy/proxmox/create-ct.sh`) : non privilégié, nesting, 2 vCPU, 1 Go, 8 Go sur `local-lvm`, `mp0` 5 Go sur `ssd2` → `/var/backups/portfolio`, TUN, démarrage auto. Aucun autre CT ni VM touché.
- `deploy/lxc/bootstrap.sh` : Node 24.23, nginx 1.26.3, git, sqlite3, polkitd, Tailscale 1.104.7, cloudflared 2026.11.2, Copilot CLI 1.0.94 ; utilisateur `portfolio` (groupe `systemd-journal`), dossiers, dépôt nu `/srv/portfolio/repo.git`, identité git « Veille automatique ».
- Tailscale : `tailscale up --hostname=portfolio --ssh=false`, appareil validé par Rémi → `100.90.185.89`.
- SSH : `sshd` sur les adresses Tailscale seulement, `ssh.socket` désactivé, root et mots de passe refusés, `AllowUsers portfolio` ; clé du Mac (`remi-mac`) en `restrict,from=… ,command="git-shell …"`.
- nginx : `deploy/nginx/` installés, site par défaut retiré ; version de test (`releases/00000000-000000-test`, build local, `health.txt` = `test-ea0072f`) pointée par `current`, en attendant la phase 3.
- polkit : `deploy/lxc/polkit-portfolio.rules`.
Vérifié :
- `pct config 102` → `unprivileged: 1`, `nesting=1`, `onboot: 1`, `mp0: ssd2:…`, lignes TUN.
- Versions (ci-dessus) ; `id portfolio` → membre de `systemd-journal` ; `tailscale status` → `portfolio` en ligne.
- Mac : `ssh portfolio@portfolio` → `fatal: unrecognized command ''` (pas de shell) ; `ssh portfolio@portfolio id` → refusé ; `git ls-remote portfolio@portfolio:/srv/portfolio/repo.git` → code 0 (dépôt vide).
- `nginx -t` → ok ; `curl -sI -H 'Host: remim.me' http://127.0.0.1:8080/` → `200`, CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff` ; assets `immutable` 1 an ; 404 et `/.git/` → 404 ; journal d'accès : `203.0.113.57` enregistré `203.0.113.0`.
- `ss -tlnp` → nginx sur `127.0.0.1:8080` ; hors localhost, seulement sshd (adresses Tailscale) et les ports de `tailscaled` sur `tailscale0`. Depuis le LAN (hôte pve) : ports 22, 80, 8080 du CT (`192.168.1.28`) fermés.
- polkit : `runuser -u portfolio -- systemctl restart nginx` → « Interactive authentication required » ; avec une unité `veille.service` temporaire (supprimée ensuite) : `start` autorisé, `stop` refusé.
- `pct reboot 102` → ssh, nginx, tailscaled actifs, aucune unité en échec, sshd de nouveau sur les adresses Tailscale.
Écarts / à reprendre :
- Réseau en DHCP (comme dashu et hermes) au lieu d'une IP fixe : rien ne s'adresse au CT par son IP locale.
- Bootstrap : dépôts APT signés ajoutés directement, au lieu d'exécuter les scripts d'installation téléchargés ; `runuser` au lieu de `sudo` (absent du modèle Debian).
- `sshd` limité à Tailscale : adresses fixes dans `sshd-portfolio.conf` + `ip_nonlocal_bind=1` (sinon sshd échoue au démarrage si tailscaled n'a pas encore son adresse) ; `ssh.socket` désactivé (avec lui, `ListenAddress` est ignoré). Si l'adresse Tailscale du nœud change, mettre à jour ce fichier.
- `from=` de la clé du Mac étendu à la plage IPv6 de Tailscale (`fd7a:115c:a1e0::/48`), MagicDNS résolvant aussi en IPv6.
- `authorized_keys` : seulement le modèle dans `deploy/` ; la clé d'Hermès viendra en phase 7.
- Rotation des journaux : celle de Debian (`daily`, `rotate 14`) suffit, pas de fichier ajouté.
- Avertissements de locale (perl) dans le CT : sans effet ; installer `locales` plus tard si besoin.
- Version de test dans `/srv/portfolio/releases/00000000-000000-test` : sera remplacée par la première vraie publication (phase 3), puis supprimée par la rotation des versions.
Accords de Rémi obtenus :
- Connexion root à `pve` avec la clé `claude_pve`, et création du conteneur (« sans rien casser »).
- sshd du CT limité à Tailscale.
- Validation de l'appareil `portfolio` dans la console Tailscale (faite par Rémi).

## 2026-12-01 — Phase 3 : publier par git push
Fait :
- `deploy/bin/portfolio-deploy` → `/usr/local/bin/` (root, 0755) ; `deploy/git/post-receive` → `repo.git/hooks/` (portfolio, 0755).
- Mac : remote `homelab` = `portfolio@portfolio:/srv/portfolio/repo.git` ; `git push homelab homelab:main`.
- `/srv/portfolio/work` cloné depuis `repo.git` (identité par défaut « Veille automatique », config globale de `portfolio`) ; tenu à jour par le hook.
- `build.mjs` : un `content/fiches.js` présent mais invalide arrête maintenant le build (avant, l'erreur était avalée et les pages courtes disparaissaient sans un mot).
Vérifié :
- Premier push → `[publication] En ligne : 20261201-120457-ac303d5.` en 7 s (npm ci + check + bascule + vérification).
- `curl -s -H 'Host: remim.me' http://127.0.0.1:8080/health.txt` → le sha poussé ; `work` au même commit.
- Commit cassé poussé (`7addd79`, fiches.js invalide) → `Échec de la publication de 7addd79 : le site reste sur 20261201-120529-aaf915f.` ; `health.txt` inchangé, site en 200 ; annulé par un `git revert` (`fb34463`), republié.
- `portfolio-deploy --rollback` → `current` = version précédente, `health.txt` = ancien sha (`aaf915f`) ; republication ensuite.
- Deux publications lancées à 0,3 s d'écart → la seconde commence 30 ms après la fin de la première (verrou), les deux en ligne dans l'ordre.
- Après 7 publications et plus : 5 versions dans `releases/`, celle en service gardée, la version de test de la phase 2 supprimée.
Écarts / à reprendre :
- `portfolio-deploy`, par rapport à l'exemple : message « Échec de la publication de <sha> : le site reste sur <version> » (trap ERR avant la bascule) ; redémarrage du pilote seulement si `portfolio-pilot.service` existe et si l'ancienne version est un commit connu (sinon `set -e` faisait échouer une publication réussie).
- RUNBOOK : `sudo` n'existe pas dans le CT → `runuser -u portfolio -- /usr/local/bin/…` (le `PATH` de `pct exec` n'a pas `/usr/local/bin`).
- Deux commits de test dans l'historique (`test: build cassé volontairement…` et son annulation), comme le prévoit le plan (« annuler le commit »).
- Piège rencontré sur le Mac : le serveur `npm run dev` resté lancé reconstruit `dist/` à chaque modification de `content/`, en pleine exécution de `npm run check` → échecs aléatoires. Arrêter `npm run dev` avant `npm run check`.
- Le test « deux pushs presque simultanés » est fait par deux `portfolio-deploy` simultanés dans le CT : deux pushs vers `main` depuis le même Mac ne peuvent pas être concurrents (le second serait refusé, non fast-forward). Le verrou est le même.
- La branche `main` du CT a maintenant de l'avance sur GitHub : c'est voulu (le CT est la référence jusqu'à la phase 8). Rien n'a été poussé sur GitHub.

## 2026-12-01 — Phase 4 : mise en ligne publique (bascule faite, audits à finir)
Fait :
- DNS d'origine relevé avant tout changement : NS Namecheap, 4 A GitHub Pages, CNAME `www` et `dashboard` → `moreauremi.github.io`, **5 MX `eforward1-5.registrar-servers.com`** (redirection e-mail Namecheap), TXT SPF et `google-site-verification`.
- Tunnel de dashu examiné sans afficher de secret : géré depuis le tableau de bord Cloudflare, jeton dans un fichier root 0600, `cloudflared tunnel run --token-file`. Même méthode ici, avec `deploy/cloudflared/cloudflared-portfolio.service` : jeton en credential systemd (`/etc/portfolio/credentials/cloudflared-token`, déposé par Rémi), `DynamicUser=yes`, durcissement systemd. `examples/cloudflared/config.yml` (tunnel géré en local) n'est pas utilisé.
- Rémi : zone `remim.me` ajoutée à Cloudflare (offre Free), enregistrements recopiés, serveurs de noms changés chez Namecheap (`joyce`/`ryan.ns.cloudflare.com`), tunnel `portfolio` créé, jeton déposé, route `preview.remim.me`.
- Rémi a supprimé les 4 A GitHub et le CNAME `www` avant que les routes du tunnel existent : remim.me est resté sans réponse quelques minutes.
- Par le navigateur intégré, Rémi connecté lui-même (Google) : *Always Use HTTPS* activé ; mode SSL/TLS déjà **Full** (inchangé) ; routes du tunnel `remim.me` et `www.remim.me` → `http://127.0.0.1:8080` (enregistrements CNAME vers `df695b64-….cfargotunnel.com` créés par Cloudflare). ⚠ Le formulaire d'ajout de route propose `dashu.dev` par défaut : bien choisir `remim.me`.
Vérifié :
- Tunnel : 4 connexions enregistrées (cdg15, cdg16, mrs06, mrs07), service actif et activé au démarrage ; état « Healthy » dans le tableau de bord.
- `dig @1.1.1.1 remim.me NS` → Cloudflare ; MX et TXT identiques à l'origine.
- `https://preview.remim.me` puis `https://remim.me` : `health.txt` = `d16f5df` (= `main` du CT), `200`, `server: cloudflare`, CSP complète, `X-Frame-Options: DENY`, `nosniff` ; assets `immutable` 1 an ; 404 et `/en/`, `/jury/`, CV en 200 ; `http://remim.me` → 301 vers `https://`.
- Journal nginx : IP des visiteurs tronquée (`31.33.27.0`).
Reste pour finir la phase 4 :
- Vérification en 4G par Rémi ; scan des ports de la box depuis l'extérieur.
- Audits : Lighthouse (mobile, ordinateur), axe, console sans erreur CSP dans les deux thèmes, GoatCounter non compté sur `preview` et compté sur `remim.me`.
- Formulaire : envoi réel (🔒 accord de Rémi).
- Cloudflare : HSTS (6 mois) une fois la bascule confirmée ; règle de cache HTML (`s-maxage` 600) ; redirection `www` → apex (aujourd'hui `www` sert le site en 200, avec la balise canonique vers `remim.me`).
- GitHub Pages et le fichier `CNAME` : en phase 8, après la coupure d'Actions.
Attention :
- **La veille du lundi tourne encore sur GitHub** (`veille.yml`) et commite dans le dépôt GitHub, plus servi : les actualités du lundi 7 décembre n'apparaîtront pas sur remim.me tant que la phase 5 n'est pas faite. À faire avant lundi, ou rapatrier le commit à la main (`git pull` depuis GitHub, puis push vers `homelab`).
Accords de Rémi obtenus :
- Changements Cloudflare et Namecheap (faits par Rémi) ; bascule de remim.me ; dépôt du jeton du tunnel par Rémi.

## 2026-12-01 — Phase 4 : audits sur remim.me
Fait :
- Lighthouse 12.8 (Chrome du Mac, sans interface) et axe-core (via Puppeteer), sur le vrai site : résolution forcée vers Cloudflare (`--host-resolver-rules`), car le cache DNS de macOS donnait encore l'IP de GitHub Pages. Chaque mesure vérifie que la page charge `theme-init.<hash>.js` (donc le homelab). Scripts dans le bac à sable de la session, non versionnés.
- Corrigé : lien de langue `EN`/`FR`, dont le nom accessible (« English version ») ne contenait pas le texte visible (axe, *serious*, `label-content-name-mismatch`, WCAG 2.5.3) → texte masqué « EN – English version » à la place de l'`aria-label` (commit `ceaca74`, publié).
Vérifié :
- Lighthouse (performance, accessibilité, bonnes pratiques, SEO) sur `/`, `/jury/`, `/veille/`, `/en/`, `/realisations/dashu/`, mobile et ordinateur : **100 partout**. Seule exception, un premier passage de l'accueil mobile à 83 (TBT 690 ms, première image d'en-tête via un cache Cloudflare froid) ; deux nouveaux passages : 100 (TBT 20 à 30 ms).
- axe sur `/`, `/jury/`, `/veille/`, `/en/`, thèmes sombre et clair : 0 violation après correction.
- Console, sans rien injecter : aucune erreur de CSP dans aucun des deux thèmes ; seul message, l'échec de la requête GoatCounter bloquée volontairement par le test.
- GoatCounter (requêtes interceptées et bloquées : aucune visite fictive enregistrée ; `navigator.webdriver` masqué, car `main.js` ignore les navigateurs automatisés) : 1 comptage par page sur `remim.me`, 0 sur `preview.remim.me`.
Reste :
- Vérification en 4G par Rémi ; formulaire en envoi réel (🔒) ; HSTS ; redirection `www` → `remim.me` ; règle de cache HTML.
- Scan des ports de la box : aucun port n'a été ouvert ni modifié (le tunnel est sortant) ; non mesuré depuis l'extérieur.
- Formulaire (accord de Rémi pour un envoi réel) : deux essais automatisés depuis remim.me (homelab vérifié), **aucun message parti**. `api.web3forms.com` est derrière la protection anti-robots de Cloudflare : tout client automatisé reçoit un défi (`403`, `cf-mitigated: challenge`, page « Just a moment… »), sans en-tête CORS, d'où l'erreur `No 'Access-Control-Allow-Origin'` côté navigateur. Vérifié sans rien envoyer (requête préalable `OPTIONS`, puis `POST` sans clé, avec un agent de navigateur normal ou headless : défi dans les deux cas). Pas de contournement : le test réel se fait depuis le téléphone de Rémi, en 4G (en même temps que la vérification de la bascule).
- Vérifié par Rémi depuis son téléphone, en données mobiles (5G, Wi-Fi coupé) : remim.me affiche le nouveau site ; formulaire envoyé (« Merci, votre message a bien été envoyé… ») et e-mail reçu dans Gmail.
Reste pour clore la phase 4 : HSTS (6 mois), redirection `www` → `remim.me`, règle de cache HTML. GitHub Pages et le fichier `CNAME` : phase 8.
- Cloudflare (navigateur intégré, Rémi connecté) : **HSTS** activé, `max-age` 6 mois, **sans** `includeSubDomains` ni preload (pour ne pas engager `dashboard` et les futurs sous-domaines) ; « No-Sniff » laissé off (nginx l'envoie déjà). **Redirection** `www` → `remim.me` : règle « Redirect from WWW to root » (`https://www.*` → `https://${1}`, 301, chaîne de requête conservée), déployée malgré l'avertissement « www may not be proxied » (faux : `www` est un enregistrement de tunnel, toujours proxifié).
- Vérifié : `strict-transport-security: max-age=15552000` sur remim.me ; `https://www.remim.me/veille/?x=1` → 301 `https://remim.me/veille/?x=1` ; `http://www…` → https, puis apex ; remim.me et preview en 200.
- Non fait : règle de cache HTML (`s-maxage` 600), facultative (Lighthouse 100 sans elle).
Phase 4 close. GitHub Pages et le fichier `CNAME` : phase 8.

## 2026-12-01 — Phase 5 : la veille dans le conteneur
Fait :
- `deploy/bin/portfolio-veille` → `/usr/local/bin/`, `deploy/systemd/veille.service` et `veille.timer` → `/etc/systemd/system/`.
- Rémi : jeton Copilot à grain fin dédié au conteneur (`portfolio-veille-homelab`, permission « Copilot Requests » seulement), déposé dans `/etc/portfolio/credentials/ia-cle` (root 0600).
- Collecte à la main (`systemctl start veille.service`), puis `systemctl enable --now veille.timer`.
- Mac : branche `homelab` remise au-dessus du commit de veille du CT (`git rebase homelab/main`), puis publiée.
Vérifié :
- Collecte en 1 min 47 (14:00:46 → 14:02:33), résultat `success`, 16,8 s de CPU, 368 Mo au plus haut (le CT en a 1 Go).
- `git -C /srv/portfolio/work log -1` → `Veille automatique <veille@remim.me> | veille: actualités du 01/12/2026` (10 actualités : cybersécurité et IA ; aucune nouvelle en facturation électronique).
- Publication par le hook : `En ligne : 20261201-140222-93a9312` ; `https://remim.me/veille/` affiche les actualités du 1er décembre.
- Annonce : échange 1 (`2026-12-01`, étape `a-envoyer`) dans `/var/lib/portfolio/pilot.db`, en attente du relais (phase 7).
- Rappel : Facturation électronique en retard (22 jours) ; notification affichée seulement (aucun canal avant la phase 7).
- Jeton : 0 occurrence dans `/var/log`, `/srv/portfolio/work`, `/var/lib/portfolio` et le journal systemd.
- `systemctl list-timers veille.timer` → lundi 7 décembre 2026, 07:00 (heure de Paris).
Écarts / à reprendre :
- `veille.service` : `LoadCredential=smtp` commenté jusqu'à la phase 7 (systemd refuse de démarrer si le fichier manque). À réactiver avec le dépôt du mot de passe d'application.
- `portfolio-veille` : efface `veille-nouvelles.json` avant la collecte (sinon une collecte échouée tôt laissait l'annonce renvoyer les actualités de la semaine précédente).
- L'échange 1 sera envoyé par le relais dès la phase 7 : s'il part après lundi, il portera sur les actualités du 1er décembre.
- **Sur le Mac, toujours `git pull --rebase homelab main` avant de modifier** : la veille commite maintenant sur le serveur chaque lundi.
Accords de Rémi obtenus :
- Dépôt du jeton de l'IA (fait par Rémi).
- GitHub (accord de Rémi) : `gh workflow disable` sur « Veille automatique » (`veille.yml`, id 377171098) → `disabled_manually`. Retour arrière : `gh workflow enable 377171098 --repo moreauremi/moreauremi.github.io`. Les autres workflows et GitHub Pages restent actifs jusqu'à la phase 8 ; le secours Apps Script qui relançait ce workflow échouera sans effet (suppression en phase 7).
Phase 5 close (le critère « une collecte du lundi passée toute seule » sera vérifié le lundi 7 décembre).

## 2026-12-01 — Phase 6 : API pilote (le module de dashu reste à faire)
Fait :
- `pilot/server.mjs` : toutes les routes du contrat, plus `collecte.prochaine`, `DELETE /api/syntheses/{id}` (abandon), erreurs 502 (IA) et 503 (GoatCounter) ; contrat mis à jour (12 routes, YAML vérifié). `createPilot({ db, deps })` reçoit IA, commits, systemctl et GoatCounter en paramètre.
- `pilot/tokens.mjs` (schéma de base partagé avec le serveur), `pilot/ui/` (mini-interface de secours : HTML + JavaScript sans dépendance, CSP stricte, confirmations, jeton en sessionStorage).
- `scripts/veille-mail.mjs` exporte `writeDraft` ; `busy_timeout` de 5 s sur la base SQLite partagée (pilote, relais, veille).
- `deploy/systemd/portfolio-pilot.service` installé et activé ; `tailscale serve --bg --https=443 http://127.0.0.1:3100` → `https://portfolio.tailb0920f.ts.net` (certificat Tailscale obtenu au premier appel ; Funnel non activé).
- `portfolio-veille` écrit `/var/lib/portfolio/veille-derniere.json` (date, résultat) : systemd oublie les horaires d'un service oneshot une fois inactif, `/api/etat` renvoyait une dernière collecte vide.
Vérifié :
- `test/pilot.test.js` : 14 tests (401, 403, 404, 413, 429, 502, 503 ; brouillon sans commit ; auteurs « Tableau de bord » et « Hermès » ; publication refusée → 500 avec la sortie ; mini-interface et CSP) ; `npm run check` : 31 tests, aussi au push.
- Mac, par le tailnet : `curl https://portfolio.tailb0920f.ts.net/api/etat` sans jeton → `401`. Internet : `https://remim.me/api/etat` → `404` ; `portfolio.tailb0920f.ts.net` inconnu des DNS publics.
- Dans le CT, jetons d'essai écrits dans des fichiers root 0600, jamais affichés : jeton lecture+veille sur `POST /api/publier` → `403` ; `/api/etat` conforme à `health.txt` et à la minuterie ; `/api/visites` → `503` (pas encore de jeton GoatCounter) ; 70 requêtes → 60 × `200` puis 10 × `429`.
- Brouillon par la vraie IA (facturation électronique, 2 actualités) : 9,8 s, titre et 2 sources, **aucun commit**, puis abandonné ; le journal ne garde que les actions.
- Push modifiant `pilot/` → `Pilote redémarré (code modifié).` (règle polkit).
- Jetons d'essai révoqués (→ `401`) et fichiers effacés (`shred`).
Écarts / à reprendre :
- Pas de publication réelle d'une synthèse par l'API (TESTS § 6) : elle mettrait un texte inventé sur le site public. Le chemin est couvert par les tests ; la première vraie synthèse écrite depuis le tableau de bord le validera (critère 2 du module).
- Mini-interface sans htmx (moins de dépendances à vendre et à tenir à jour).
- Dans le CT, le nom Tailscale du CT lui-même ne répond pas (boucle vers soi) : tests avec jeton faits sur `127.0.0.1:3100`, et le chemin par le tailnet vérifié depuis le Mac.
- `aTraiter` compte les actualités **postérieures** à la date de la dernière synthèse : celles du même jour qu'une synthèse ne sont pas comptées (comme dans l'exemple).
- `LoadCredential=goatcounter` et `smtp` commentés dans `portfolio-pilot.service` jusqu'au dépôt des fichiers.
Reste :
- Jeton GoatCounter (Rémi), puis décommenter la ligne et redémarrer le pilote.
- Jeton `dashu` (créé au moment de configurer dashu) ; module « Portfolio » dans Hermes Dashboard (dépôt `dashu`, branche, PR, déploiement avec accord).
- Module « Portfolio » de Hermes Dashboard : fait dans une session dédiée, PR moreauremi/dashu#103 (CI au vert : fmt, clippy, tests, binaires x86_64 et aarch64 ; 13 tests du module, dont « jeton jamais exposé » et « pilote arrêté → Portfolio injoignable »). Fusionnée dans `v1` (`e801694`) et déjà en service sur le CT 101 (`/etc/dashu/deployed-commit`), canal `v1`, mode binaire. dashu joint le pilote par Tailscale (`401` sans jeton).
- Rémi : jeton `dashu` (lecture, veille, publication) créé dans le CT 102 et saisi dans Réglages › Instance ; jeton GoatCounter déposé (`/etc/portfolio/credentials/goatcounter`).
- `LoadCredential=goatcounter` activé dans `portfolio-pilot.service`. Corrigé, vu en service : `stats/total` refuse `limit` (400), et trois appels simultanés déclenchent la limite de GoatCounter (429) → appels l'un après l'autre (commit `b66f34d`). Vérifié : `/api/visites?jours=30` → 146 visites, pages et provenance ; `jours=7` → 23.
Reste pour clore la phase 6 : critères 1 et 2 du module avec Rémi (widget conforme à l'état réel ; synthèse écrite depuis l'iPhone, en ligne en moins de 2 minutes, commit « Tableau de bord ») ; Lighthouse mobile du dashboard.


## 11 décembre 2026 — vue jury rétablie

- `/jury/` (et `/en/jury/`) redevient une vraie page, à la demande de Rémi, au lieu de renvoyer à l'accueil. Lien « Jury » dans le menu.
- En tête : le tableau de synthèse E5 généré depuis les fiches publiées (réalisation, période, lieu, B1.1 à B1.6, total par compétence), puis la légende des compétences et de leurs savoir-faire, les réalisations, le parcours, la veille, les certifications et le contact. Bouton « Imprimer » (`data-print`, sans script en ligne).
- Vérifié : `npm run check` (948 liens, 0 erreur ; 31 tests), captures sombre, clair et mobile 390 px (plus de débordement horizontal : les textes masqués du tableau sortaient de la zone de défilement), impression A4.
- Pas de colonne « modalité » (seul ou en équipe) du tableau officiel : l'information n'existe pas dans les fiches.
