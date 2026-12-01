# Plan : le portfolio sur le homelab, sans GitHub Pages ni GitHub Actions

Les noms et chemins sont fixés dans `DECISIONS.md`. Les vérifications de chaque phase sont dans `TESTS.md`. 🔒 = accord explicite de Rémi nécessaire avant d'agir.

## Architecture cible

```
                     Internet                                   Tailscale (privé)
                        │                                              │
          remim.me ─► Cloudflare (DNS, HTTPS, cache)        Mac · iPhone · Hermès · Hermes Dashboard
                        │ tunnel (connexion sortante)                  │
┌───────────────────────┼──────────────────────────────────────────────┼────────────┐
│ CT « portfolio »      ▼   Debian 13, non privilégié                  ▼            │
│                                                                                   │
│  cloudflared ─► nginx 127.0.0.1:8080 ─► /srv/portfolio/current ─► releases/<v>/   │
│                                                                                   │
│  tailscale serve ─► portfolio-pilot 127.0.0.1:3100 (API + mini-interface)         │
│                         │ écrit dans work/, commit, push ─┐                      │
│                         │ appelle l'IA (scripts/ia.mjs)    │                      │
│  git push (Mac) ─────────────────────────────────────────► repo.git ─ post-receive│
│  veille.timer (lundi 7 h) ─► portfolio-veille ─ commit, push ┘     └► portfolio-  │
│  veille-mail.timer (10 min) ─► SMTP / IMAP Gmail                        deploy    │
│  portfolio-backup.timer (nuit) ─► /var/backups/portfolio (2nd disque) + miroir    │
└───────────────────────────────────────────────────────────────────────────────────┘
```

---

## Phase 1 : un seul code, dans le dépôt
**Où** : sur le Mac, dans le clone de `moreauremi/moreauremi.github.io`, branche `homelab`.
**But** : le nouveau site remplace RémiOS. Les scripts de veille sont gardés, débarrassés de GitHub, et le build devient vérifiable.

1. `git tag remios-final` sur `main` (archive de RémiOS), puis `git switch -c homelab`.
2. Retirer le front RémiOS : `src/` (sauf `src/utils/dates.js`, `html.js`, `tags.js`, à **déplacer** dans `scripts/lib/`, et mettre à jour les imports de `veille.mjs` et `veille-mail.mjs`), `plugins/`, `index.html`, `vite.config.js`, `reference/`, les tests du front (`site.test.js`, `pages-statiques.test.js`, `browser.js`), `eslint`/`stylelint` s'ils ne servent plus.
3. Copier depuis `portfolio/` : `build.mjs`, `dev.mjs`, `src/` (`styles.css`, `main.js`), `public/fonts/`, `content/accueil.js`, `content/fiches.js`, `CLAUDE.md`, `docs/homelab/`. **Ne pas** écraser `content/` du dépôt : il est plus à jour (veille du lundi).
4. `package.json` : scripts `dev`, `build`, `check`, `veille` ; dépendances `marked`, `gray-matter` ; outils de contrôle (`html-validate`). Node `>=24`.
5. Corrections du site (voir DECISIONS, « Site ») :
   - `theme-init.js` externe ;
   - assets avec empreinte ;
   - `style="--i:N"` → classes ;
   - `robots.txt` avec `Disallow: /docs/cv-remi-moreau.pdf` ;
   - `sitemap.xml` (FR et EN, `hreflang`) ;
   - JSON-LD schema.org `Person` sur l'accueil ;
   - mentions légales mises à jour (hébergeur, Cloudflare, journaux).
6. `npm run check` = build, puis :
   - liens et ancres internes ;
   - `html-validate` sur `dist/**/*.html` ;
   - aucun `[À COMPLÉTER]` dans `dist/` hors mode brouillon ;
   - `node --test test/*.test.js` (tests des scripts).

   Le contrôle des liens existe déjà sous forme de script ponctuel (voir JOURNAL) : en faire `scripts/check-links.mjs`.
7. Découpler les scripts de GitHub (sans changer leur logique) :
   - `scripts/lib/mailbox.mjs` (exemple : `examples/lib/mailbox.example.mjs`) remplace les versions brouillons ;
   - `scripts/lib/git-lock.mjs` (exemple fourni) remplace l'API Contents (`saveFile`) et la relance de `deploy.yml` ;
   - `scripts/lib/notify.mjs` (e-mail + Hermès) remplace les issues de `rappel-syntheses.mjs` ;
   - `veille-mail.mjs` reçoit deux modes : `--relais` (envoi SMTP des e-mails prêts, puis lecture IMAP des réponses, puis traitement) et `--annonce` (inchangé, mais vers la boîte aux lettres locale).
8. Adapter `test/veille-mail.test.js` et `test/rappel.test.js` aux nouvelles dépendances (boîte aux lettres en mémoire).
9. Ne **pas** supprimer `.github/workflows/` ni `apps-script/` ici : RémiOS reste en ligne jusqu'à la phase 4. La branche `homelab` n'est pas fusionnée dans `main` avant la bascule.

**Fichiers** : `build.mjs`, `dev.mjs`, `src/*`, `scripts/lib/*`, `scripts/veille*.mjs`, `scripts/rappel-syntheses.mjs`, `scripts/check-links.mjs`, `package.json`, `content/accueil.js`, `content/fiches.js`, `content/site.config.js` (mentions légales), `test/*`, `CLAUDE.md`, `docs/homelab/*`.
**Fini quand** : `TESTS.md` § Phase 1 est au vert sur le Mac.

---

## Phase 2 : le conteneur 🔒
**Où** : hôte Proxmox (création), puis dans le CT.

1. 🔒 Lire la configuration du CT de dashu (`/etc/pve/lxc/<id>.conf`), puis créer le CT `portfolio` (`examples/proxmox/create-ct.sh`) avec les mêmes réglages tun/nesting. Ajouter le point de montage des sauvegardes sur le second disque.
2. Dans le CT : `examples/lxc/bootstrap.sh` (paquets, Node 24, nginx, git, sqlite3, polkitd, Tailscale, cloudflared, Copilot CLI, utilisateur `portfolio`, dossiers, dépôt nu).
3. Joindre le tailnet : `tailscale up --ssh=false --hostname=portfolio`. Rémi valide l'appareil dans sa console Tailscale.
4. SSH : `authorized_keys` de `portfolio` (`examples/ssh/authorized_keys.example`). Le Mac n'a que `git-shell`. `sshd` n'écoute que sur l'IP Tailscale, si c'est compatible avec l'accès d'administration de Rémi.
5. nginx : `examples/nginx/portfolio.conf` et `security-headers.conf` dans `/etc/nginx/`. Supprimer le site par défaut. Journaux sans IP complète, rotation 14 jours.
6. Règle polkit (`examples/lxc/polkit-portfolio.rules`), et `portfolio` dans le groupe `systemd-journal`.
7. Copier les configurations finales dans `deploy/` du dépôt : `deploy/` est la référence versionnée de ce qui tourne sur le serveur.

**Fini quand** : `TESTS.md` § Phase 2.

---

## Phase 3 : publier par `git push`
1. Installer `deploy/bin/portfolio-deploy` dans `/usr/local/bin/`, et le hook `deploy/git/post-receive` dans `repo.git/hooks/`, exécutable, propriétaire `portfolio`.
2. Sur le Mac : `git remote add homelab portfolio@portfolio:/srv/portfolio/repo.git`, puis `git push homelab homelab:main`. Le CT a sa propre branche `main`, qui reçoit la branche `homelab` du Mac.
3. Initialiser `/srv/portfolio/work` : `git clone /srv/portfolio/repo.git work`, et `git config user.name/user.email` par défaut « Veille automatique ».
4. Vérifier le retour arrière : pousser un commit qui casse volontairement le build, constater que le site reste servi, puis annuler le commit.

**Fini quand** : `TESTS.md` § Phase 3.

---

## Phase 4 : mise en ligne publique 🔒
1. 🔒 Ajouter remim.me à Cloudflare (offre gratuite), recopier les enregistrements existants (`www`, `dashboard`), puis changer les serveurs de noms chez Namecheap. Attendre l'état « Active ». Le site reste sur GitHub Pages pendant ce temps : rien ne casse.
2. 🔒 Créer le tunnel `portfolio`, avec la même méthode que dashu, et la route `preview.remim.me` → `http://127.0.0.1:8080` (`examples/cloudflared/config.yml`). Installer le service cloudflared.
3. Réglages Cloudflare :
   - « Always Use HTTPS », HSTS (6 mois au début) ;
   - règle de cache : `/assets/*` en cache long, HTML en cache court (`s-maxage` 600) ;
   - redirection `www` → apex.
4. Audits sur `https://preview.remim.me` : Lighthouse (mobile et ordinateur), axe, en-têtes, CSP sans erreur en console, formulaire (envoi réel 🔒 : c'est un vrai e-mail vers Rémi), GoatCounter **non** compté sur `preview`.
5. 🔒 **Bascule** : router `remim.me` et `www.remim.me` vers le tunnel, et retirer les enregistrements A de GitHub Pages. Vérifier depuis la 4G (pas seulement depuis la maison : le DNS de la box peut garder une ancienne réponse en cache, déjà vu avec dashu).
6. 🔒 Désactiver GitHub Pages et retirer le fichier `CNAME`. Fusionner la branche `homelab` dans `main` sur GitHub **uniquement après** la coupure d'Actions (phase 8, étape 1). En attendant, `main` du CT est la référence.

**Fini quand** : `TESTS.md` § Phase 4.

---

## Phase 5 : la veille dans le conteneur
1. 🔒 Rémi dépose le jeton de l'IA : `/etc/portfolio/credentials/ia-cle` (root, 0600). Ne jamais l'afficher.
2. Installer `deploy/bin/portfolio-veille`, ainsi que `deploy/systemd/veille.service` et `veille.timer`.
3. Lancer une collecte à la main (`systemctl start veille.service`). Vérifier :
   - le commit « veille: actualités du … » ;
   - la publication ;
   - l'annonce préparée dans la boîte aux lettres ;
   - le rappel des synthèses.
4. Activer la minuterie : `systemctl enable --now veille.timer`.
5. 🔒 Désactiver la minuterie de `veille.yml` sur GitHub et `collect()` dans Apps Script, pour éviter **deux** collectes concurrentes. Faire le tout le même jour.

**Fini quand** : `TESTS.md` § Phase 5, et une collecte du lundi passée toute seule.

---

## Phase 6 : l'API pilote et le tableau de bord
1. `pilot/` dans le dépôt, à partir de `examples/pilot/server.example.mjs` et du contrat `api/pilot.openapi.yaml`.
   - Implémenter toutes les routes du contrat. Les écritures passent par `scripts/lib/git-lock.mjs`, et chaque commit a son auteur.
   - Reformulation : reprendre les consignes de `reformuler.mjs` (`rephrase`).
   - Visites : API GoatCounter, avec un jeton en credential `goatcounter`.
   - Mini-interface de secours, servie par le pilote en HTML et htmx local : état, actualités à traiter, éditeur de synthèse, bouton « publier ».
2. Jetons : `pilot/tokens.mjs` (exemple fourni). Créer `dashu` (lecture, veille, publication) et `hermes` (lecture, veille).
3. `deploy/systemd/portfolio-pilot.service`, puis `tailscale serve --bg --https=443 http://127.0.0.1:3100`.
4. **Module « Portfolio » dans Hermes Dashboard** : suivre `examples/dashu/module-portfolio.md`. Dans le dépôt de dashu, sur une branche, avec une PR. 🔒 Le déploiement sur le serveur de dashu se fait avec son `dashu-update` habituel, après accord.

**Fini quand** : `TESTS.md` § Phase 6.

---

## Phase 7 : Hermès et les e-mails
1. 🔒 Rémi dépose le mot de passe d'application Gmail : `/etc/portfolio/credentials/smtp`, au format `utilisateur:motdepasse`.
2. `veille-mail.mjs --relais` + `deploy/systemd/veille-mail.service` et `.timer` (toutes les 10 minutes). Le relais :
   - n'envoie que les échanges à l'étape `a-envoyer` ;
   - ne lit que les réponses de `remimoreau2006@gmail.com`, dans le fil qu'il a ouvert (`In-Reply-To`/`References`), avec `dkim=pass` dans `Authentication-Results` ;
   - ignore tout le reste.
3. Essai complet : `node scripts/veille-mail.mjs --annonce --essai`, réponse « 1 : mon avis… », e-mail de relecture, réponse « ok », puis synthèse publiée.
4. 🔒 Supprimer le projet Apps Script, après au moins un cycle réussi par le CT.
5. **Hermès** : adapter `examples/hermes/tools.json` à la façon dont Hermès appelle des outils (à demander à Rémi). Lui donner le jeton `hermes`. Notifications (collecte faite, échec, rappel) par `scripts/lib/notify.mjs`, selon le canal d'Hermès.
6. **Admin SSH d'Hermès** : `deploy/bin/portfolio-admin` + ligne `authorized_keys` à commande forcée (`from=` sur la plage Tailscale).

**Fini quand** : `TESTS.md` § Phase 7.

---

## Phase 8 : exploitation, et sortie de GitHub
1. 🔒 **Couper GitHub Actions** dans les réglages du dépôt, puis supprimer `.github/workflows/` dans un commit. Fusionner `homelab` dans `main` (sur GitHub, ce n'est plus qu'un miroir).
2. Miroir : clé de déploiement GitHub (écriture) dédiée au CT. `portfolio-backup` pousse `--mirror` chaque nuit.
3. Sauvegardes : `deploy/bin/portfolio-backup` + minuterie (3 h 45, après celle de dashu). 🔒 `vzdump` hebdomadaire du CT sur l'hôte.
4. 🔒 **Restauration réelle** : CT neuf (numéro temporaire), restaurer depuis le bundle et la base, publier, comparer, puis supprimer le CT de test.
5. Surveillance : `/health.txt` surveillé (Uptime Kuma si installé), alerte Hermès si une publication ou une collecte échoue deux fois de suite.
6. 🔒 Retirer `dashboard.remim.me` (DNS), archiver le dépôt `veille-syntheses`, révoquer les jetons GitHub du tableau de bord et d'Apps Script.
7. Documentation :
   - `README.md` réécrit (installation, exploitation, restauration) ;
   - `RUNBOOK.md` à jour ;
   - fiche `portfolio-remios` remplacée par une fiche « Portfolio auto-hébergé » (FR et EN, et `fiches.js`), une réalisation E5 : déploiement, sauvegarde, sécurité, continuité.

**Fini quand** : `TESTS.md` § Phase 8.

---

## Suivi

- [x] Phase 1 : un seul code (1er décembre 2026, branche `homelab`, non poussée)
- [x] Phase 2 : le conteneur (1er décembre 2026, CT 102 sur « pve »)
- [x] Phase 3 : publier par git push (1er décembre 2026)
- [x] Phase 4 : mise en ligne publique (1er décembre 2026 ; GitHub Pages coupé en phase 8)
- [x] Phase 5 : la veille dans le conteneur (1er décembre 2026 ; à confirmer par la collecte du lundi 7 décembre)
- [ ] Phase 6 : API pilote et tableau de bord
- [ ] Phase 7 : Hermès et e-mails
- [ ] Phase 8 : exploitation et sortie de GitHub
