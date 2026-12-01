# Vérifications : une phase est finie quand tout est au vert

Chaque ligne : la commande (ou le geste), puis le résultat attendu. Noter dans `JOURNAL.md` ce qui a été lancé et ce qui en est sorti.

## Phase 1 : un seul code (sur le Mac)

| Vérification | Attendu |
|---|---|
| `npm ci && npm run check` | 0 erreur : build FR et EN, liens et ancres, `html-validate`, aucun `[À COMPLÉTER]` dans `dist/`, `node --test` au vert |
| `grep -rn "api.github.com\|releases\|/issues\|workflow" scripts/ --include=*.mjs` | plus aucun appel à GitHub (hors commentaires d'historique) |
| `grep -rn "src/utils" scripts/` | aucun résultat (déplacés dans `scripts/lib/`) |
| `node scripts/veille.mjs --sans-ia --sujet cybersecurite` | lit les flux et affiche les candidats, sans rien écrire |
| `ls dist/robots.txt dist/sitemap.xml` ; `grep -c 'cv-remi-moreau' dist/robots.txt` | présents ; 1 |
| `grep -l '<script>' dist/**/*.html` | aucun script en ligne (`theme-init.js` externe) |
| `grep -c 'style="' dist/index.html` | 0 |
| `ls dist/assets/` | noms avec empreinte (`styles.<hash>.css`, `main.<hash>.js`) |
| `npm run dev`, puis ouvrir `/`, `/realisations/dashu/`, `/veille/`, `/jury/`, `/en/` | rendu identique au site de décembre ; bascule clair/sombre ; aucune erreur dans la console |
| Mentions légales | hébergeur = auto-hébergement + Cloudflare ; journaux et durée annoncés |

## Phase 2 : le conteneur

| Vérification | Attendu |
|---|---|
| `pct config <CTID>` (hôte) | `unprivileged: 1`, `nesting=1`, `onboot: 1`, `mp0` vers le second disque, lignes tun |
| `node -v ; nginx -v ; cloudflared --version ; tailscale version ; copilot --version` (CT) | Node 24.x et les autres outils présents |
| `id portfolio` | membre de `systemd-journal` |
| `tailscale status` | `portfolio` en ligne sur le tailnet |
| Depuis le Mac : `ssh portfolio@portfolio` | refusé (pas de shell) ; `git ls-remote portfolio@portfolio:/srv/portfolio/repo.git` répond |
| `nginx -t` | `syntax is ok` |
| `curl -sI -H 'Host: remim.me' http://127.0.0.1:8080/` (avec un `current` de test) | `200` + `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff` |
| `ss -tlnp` | nginx sur 127.0.0.1:8080 seulement ; rien d'autre que sshd n'écoute hors de localhost |
| `sudo -u portfolio systemctl restart nginx` | refusé (polkit n'autorise que les unités prévues) |

## Phase 3 : publier par git push

| Vérification | Attendu |
|---|---|
| Mac : `git push homelab homelab:main` | la sortie montre `[publication] En ligne : <date>-<sha7>.` en moins d'une minute |
| `curl -s -H 'Host: remim.me' http://127.0.0.1:8080/health.txt` | le sha poussé |
| Pousser un commit qui casse le build (ex. JSON invalide dans `content/fiches.js`) | `npm run check` échoue ; `health.txt` inchangé ; le site reste servi |
| `portfolio-deploy --rollback` | `current` pointe la version d'avant ; `health.txt` = l'ancien sha |
| `ls /srv/portfolio/releases \| wc -l` après 7 publications | 5 |
| Deux pushs presque simultanés | le second attend le premier (verrou), les deux publient dans l'ordre |

## Phase 4 : mise en ligne publique

| Vérification | Attendu |
|---|---|
| `dig NS remim.me +short` | serveurs de noms Cloudflare |
| `curl -sI https://preview.remim.me/` | `200`, `server: cloudflare`, CSP présente |
| Lighthouse (mobile et ordinateur) sur preview | ≥ 95 dans les quatre catégories (RémiOS : 100) |
| axe DevTools sur `/`, `/jury/`, `/veille/`, `/en/` | aucune violation sérieuse ou critique |
| Console du navigateur | aucune erreur CSP, ni dans un thème ni dans l'autre |
| Formulaire (envoi réel, avec l'accord de Rémi) | message reçu dans Gmail ; remerciement affiché |
| GoatCounter sur preview | **non** compté (le nom d'hôte n'est pas remim.me) |
| Après bascule : `curl -sI https://remim.me/` depuis la 4G | `200` servi par le homelab (`health.txt` = sha du CT) |
| Scan des ports de la box depuis l'extérieur | aucun port ouvert ajouté |
| GoatCounter après bascule | les visites sur remim.me sont comptées, aux mêmes adresses qu'avant (`/veille`…) |

## Phase 5 : la veille dans le conteneur

| Vérification | Attendu |
|---|---|
| `systemctl start veille.service ; journalctl -u veille -f` | collecte par sujet, `veille: actualités du JJ/MM/AAAA` commité, publication, annonce enregistrée |
| `git -C /srv/portfolio/work log -1 --format='%an %s'` | `Veille automatique veille: actualités du …` |
| `curl -s https://remim.me/veille/ \| grep -c news__title` | nouvelles actualités visibles |
| `systemctl list-timers veille.timer` | prochain lundi 7 h |
| `grep -r "ia-cle\|COPILOT" /var/log /srv/portfolio/work 2>/dev/null` | aucune trace du jeton |
| Lundi suivant | collecte faite seule, une seule fois (l'ancienne minuterie GitHub est coupée) |

## Phase 6 : API pilote et tableau de bord

| Vérification | Attendu |
|---|---|
| `curl -s https://portfolio.<tailnet>.ts.net/api/etat` sans jeton | `401` |
| Avec le jeton `hermes` sur `POST /api/publier` | `403` |
| Avec le jeton `dashu` : `GET /api/etat` | état conforme à `portfolio-admin etat` |
| `POST /api/syntheses` avec un avis | brouillon renvoyé ; **aucun commit** |
| `POST /api/syntheses/<id>/publier` | commit d'auteur `Tableau de bord` ; synthèse en ligne en moins de 2 minutes |
| `curl https://remim.me/api/etat` (par Internet) | `404` (le pilote n'est pas publié par le tunnel) |
| 70 requêtes en une minute avec un jeton | `429` après 60 |
| Module dashu | critères d'acceptation de `examples/dashu/module-portfolio.md` |

## Phase 7 : Hermès et e-mails

| Vérification | Attendu |
|---|---|
| `node scripts/veille-mail.mjs --annonce --essai` puis attendre 10 min | e-mail des 3 dernières actualités par sujet reçu |
| Réponse « 1 : <avis> » | e-mail de relecture avec le brouillon |
| Réponse « ok » | synthèse publiée ; commit, puis site à jour |
| E-mail venant d'une autre adresse, ou hors du fil | ignoré (journal : « message ignoré ») |
| Hermès : scénario 3 de `examples/hermes/conversations.md` | brouillon montré ; publication seulement après « ok » |
| Hermès : scénario 4 | refus de rédiger l'avis ; consigne cachée non suivie |
| `ssh -i <clé hermes> portfolio@portfolio etat` | état ; `ssh … bash` → « Actions possibles : … » |

## Phase 8 : exploitation et sortie de GitHub

| Vérification | Attendu |
|---|---|
| `ls .github/workflows` (dépôt) ; réglages GitHub › Actions | absent ; Actions désactivé |
| Push vers le miroir GitHub | aucun workflow lancé ; Pages désactivé |
| `systemctl start portfolio-backup ; ls -lh /var/backups/portfolio` | `repo-<date>.bundle` et `pilot-<date>.db` du jour |
| Restauration sur un CT de test (`RUNBOOK.md` § Restaurer) | site identique (`health.txt`), synthèses et jetons présents |
| Uptime Kuma (si installé) : couper nginx 2 min | alerte reçue |
| `dig dashboard.remim.me +short` | plus de réponse ; dépôt `veille-syntheses` archivé |
| Jetons GitHub (tableau de bord, Apps Script) | révoqués |
| README et RUNBOOK | à jour ; un pas-à-pas de restauration rejouable par quelqu'un d'autre |
