# Décisions

## Validées par Rémi (1er décembre 2026)

| N° | Décision | Conséquence |
|---|---|---|
| D1 | **Le nouveau site remplace RémiOS sur remim.me**, après un test sur `preview.remim.me` | le front RémiOS est retiré du dépôt ; un tag git `remios-final` garde l'historique |
| D2 | **Hébergement dans un nouveau CT LXC** sur le Proxmox, comme dashu (pas de Docker) | nginx + Node installés directement, services systemd durcis |
| D3 | **Plus de GitHub Pages ni de GitHub Actions.** GitHub reste un **miroir** du code (lien « code source », sauvegarde hors site) | Actions coupé dans les réglages du dépôt, workflows supprimés, miroir poussé par le serveur |
| D4 | **IA de la veille : Copilot CLI**, comme aujourd'hui (abonnement Copilot) ; passer à une API reste possible (`veille.ia.fournisseur: 'api'`) | Copilot CLI installé dans le CT |
| D5 | **Tableau de bord = module « Portfolio » dans Hermes Dashboard**, avec une mini-interface de secours servie par le pilote | toute la logique est dans l'API pilote ; dashu n'en est qu'un client |
| D6 | **Veille par e-mail gardée** (SMTP + IMAP depuis le CT), **et Hermès en plus** | Apps Script supprimé ; même logique, autre transport |
| D7 | **Tableau de bord et API joignables par Tailscale seulement**, jamais publics | `tailscale serve`, aucune route publique vers le pilote |

## Choix techniques (fixés pour que tout soit cohérent)

### Noms et chemins (à garder partout)

| Élément | Valeur |
|---|---|
| CT | nom d'hôte `portfolio`, Debian 13, non privilégié, `nesting=1`, 2 vCPU, 1 Go RAM, 8 Go disque, démarrage auto |
| Utilisateur des services | `portfolio` (maison : `/var/lib/portfolio`) ; nginx tourne en `www-data` |
| Dépôt nu (source de vérité) | `/srv/portfolio/repo.git` |
| Copie de travail (veille, pilote, commits) | `/srv/portfolio/work` (branche `main`) |
| Copie de build (publication) | `/srv/portfolio/build` (commit précis, détachée) |
| Versions construites | `/srv/portfolio/releases/<AAAAMMJJ-HHMMSS>-<sha7>/`, 5 gardées |
| Version en service | lien `/srv/portfolio/current` |
| État du pilote | `/var/lib/portfolio/pilot.db` (SQLite, `node:sqlite`) |
| Verrous | `/var/lib/portfolio/locks/` (`deploy.lock` par flock ; `git.d` par mkdir, partagé Node/bash) |
| Secrets | `/etc/portfolio/credentials/` (root, 0600), transmis par `LoadCredential=` |
| Sauvegardes | `/var/backups/portfolio` = volume monté depuis le second disque (LVM-thin) |
| nginx | `127.0.0.1:8080` |
| API pilote | `127.0.0.1:3100`, publiée par `tailscale serve` en `https://portfolio.<tailnet>.ts.net` |
| Remote git sur le Mac | `homelab` → `portfolio@portfolio:/srv/portfolio/repo.git` (par Tailscale) |
| Fuseau | `Europe/Paris` |
| Hôte Proxmox | nœud `pve` (Tailscale `100.81.161.44`), Proxmox VE 9.2 |
| Numéro du CT | **102** (100 = hermes, 101 = dashu, VM 200 = projet-bts) |
| Réseau du CT | `vmbr0` en **DHCP**, comme dashu et hermes : aucune IP fixe nécessaire (tout passe par Tailscale et le tunnel sortant) |
| Stockages | racine sur `local-lvm` (8 Go), sauvegardes sur `ssd2` (5 Go, `mp0`) |
| Tailscale | nœud `portfolio` = `100.90.185.89` / `fd7a:115c:a1e0::c748:b95a`, tailnet `tailb0920f.ts.net` (MagicDNS actif) |
| SSH du CT | écoute **seulement** sur les adresses Tailscale ; utilisateur `portfolio` seul, par clé ; administration par `pct enter 102` |
| Cloudflare (remim.me) | DNS chez Cloudflare (NS `joyce`/`ryan`), domaine toujours chez Namecheap ; tunnel `portfolio` géré depuis le tableau de bord (routes `remim.me`, `www`, `preview` → `http://127.0.0.1:8080`) ; SSL **Full**, *Always Use HTTPS*, HSTS 6 mois sans sous-domaines ni preload ; redirection 301 `www` → apex ; MX et TXT de Namecheap gardés |

### Publication
- **Chaque modification de `main` passe par un push vers `repo.git`** (depuis le Mac, le pilote ou la veille). Le hook `post-receive` lance `portfolio-deploy`. Il n'existe qu'un seul chemin de publication.
- `portfolio-deploy` construit dans un nouveau dossier, lance `npm run check`, écrit `health.txt` (le sha), bascule `current` de façon atomique (`ln -sfn` puis `mv -T`), vérifie que nginx sert bien le nouveau sha, et revient tout seul à la version précédente sinon.
- Après une publication réussie, il redémarre `portfolio-pilot` si `pilot/`, `scripts/` ou `content/site.config.js` ont changé (autorisé par la règle polkit).

### Code
- **API pilote en Node 24**, sans framework (`node:http`), base `node:sqlite`. Elle réutilise directement `scripts/ia.mjs` et la logique de `veille-mail.mjs`. Les envois d'e-mails passent par `nodemailer`, la lecture par `imapflow`.
- **Chaque écriture de contenu = un commit** sur `main`, avec un auteur explicite : `Tableau de bord <pilote@remim.me>`, `Hermès <hermes@remim.me>`, `Veille automatique <veille@remim.me>`.
- **Jetons du pilote** : aléatoires (32 octets), seule l'empreinte SHA-256 est stockée, avec des portées `lecture`, `veille`, `publication`, `admin`. Hermès reçoit `lecture` + `veille`. Le module de dashu reçoit `lecture` + `veille` + `publication`.
- **Publication d'une synthèse par Hermès** : toujours en deux temps. Le brouillon est montré à Rémi, puis publié seulement après son « ok » explicite.

### Site (corrections de la phase 1)
- Le script de thème en ligne passe dans `/assets/theme-init.js`, chargé sans `defer` dans `<head>` : pas de flash, et une CSP sans `unsafe-inline` pour les scripts.
- Les assets prennent une **empreinte** dans leur nom (`styles.<hash8>.css`, `main.<hash8>.js`), pour un cache long (`immutable`).
- `style="--i:N"` est remplacé par des classes `.d1` à `.d4`. La CSP peut alors garder `style-src 'self'` strict.
- **Mentions légales** : l'hébergeur devient « auto-hébergé par Rémi Moreau (Nantes) », plus Cloudflare comme intermédiaire technique (CDN et tunnel), avec un lien vers sa politique de confidentialité.
- **Journaux nginx** : adresses IP tronquées (ou journalisation coupée) et rotation sur 14 jours, à dire dans les mentions légales.
