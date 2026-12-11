# Exploitation courante

À tenir à jour pendant et après l'exécution du plan. Les commandes « CT » se lancent dans le conteneur : `pct enter 102` sur l'hôte Proxmox `pve`. Le SSH du CT n'accepte que l'utilisateur `portfolio` (git et commandes forcées), par Tailscale : pas de shell d'administration par SSH.

## Publier

| Situation | Commande |
|---|---|
| Après une modification sur le Mac | `git push homelab homelab:main` jusqu'à la bascule (phase 4), puis `git push homelab main` ; la sortie de la publication s'affiche dans le terminal (`[publication] En ligne : …`), en une dizaine de secondes |
| Publier une branche préparée par Claude sur GitHub | sur le Mac, dans le dépôt : `bash scripts/publier-branche.sh claude/<branche>` (récupère le serveur, fusionne la branche dans main, demande confirmation, pousse, vérifie `health.txt`) |
| Publier une branche GitHub depuis le CT (sans le Mac) | CT : `curl -fsSL https://raw.githubusercontent.com/moreauremi/moreauremi.github.io/<branche>/deploy/bin/publier-depuis-github \| bash -s -- <branche>` (même trajet, confirmation, puis vérification de `health.txt`) |
| Republier sans changement | CT : `runuser -u portfolio -- /usr/local/bin/portfolio-deploy` · Hermès : `ssh portfolio@portfolio publier` |
| Revenir à la version précédente | CT : `runuser -u portfolio -- /usr/local/bin/portfolio-deploy --rollback` · Hermès : `retour-arriere` |
| Voir la version en ligne | `curl -s https://remim.me/health.txt` ; CT : `readlink /srv/portfolio/current` |
| Suivre une publication | `journalctl -t portfolio-deploy -f` |

Dans le CT, `sudo` n'est pas installé : on passe par `runuser -u portfolio -- …`, avec le chemin complet des commandes de `/usr/local/bin` (absent du `PATH` de `pct exec`).

⚠ Avant de modifier sur le Mac : `git pull homelab main`. La veille et le tableau de bord commitent sur le serveur. Si `git push` est refusé : `git pull --rebase homelab main`, puis `git push`.

## Veille

| Situation | Commande |
|---|---|
| Relancer la collecte | `runuser -u portfolio -- systemctl start veille.service` (ou bouton du tableau de bord) |
| Journal de la collecte | `journalctl -u veille -n 200` |
| Prochaine collecte | `systemctl list-timers veille.timer` |
| Vérifier les flux sans IA | `cd /srv/portfolio/work && runuser -u portfolio -- node scripts/veille.mjs --sans-ia` |
| Recevoir un e-mail d'essai | `runuser -u portfolio -- node scripts/veille-mail.mjs --annonce --essai` |
| Échanges e-mail en cours | `sqlite3 /var/lib/portfolio/pilot.db 'select id, semaine, etape from echanges'` |
| Ajouter un sujet | `content/site.config.js` (`veille.sujets`) + `content/veille/<id>/` (`sujet.md`, `sujet.en.md`, `syntheses.md`, `actualites.json` vide) ; mettre à jour l'`enum` des sujets dans `api/pilot.openapi.yaml` et `examples/hermes/tools.json` |

## Pilote et jetons

| Situation | Commande |
|---|---|
| État du pilote | `systemctl status portfolio-pilot` ; `journalctl -u portfolio-pilot -n 100` |
| Créer un jeton | `cd /srv/portfolio/work && runuser -u portfolio -- node pilot/tokens.mjs creer <nom> lecture,veille` (affiché une fois) |
| Lister, révoquer | `… tokens.mjs liste` ; `… tokens.mjs revoquer <nom>` |
| Adresse sur le tailnet | `https://portfolio.tailb0920f.ts.net` (`tailscale serve status`) ; mini-interface de secours à la racine |
| Activer les visites (GoatCounter) | déposer `/etc/portfolio/credentials/goatcounter` (jeton API en lecture, comme les autres secrets), décommenter `LoadCredential=goatcounter` dans `portfolio-pilot.service`, puis `systemctl daemon-reload && systemctl restart portfolio-pilot` |

## Secrets

Rangés dans `/etc/portfolio/credentials/` (root, 0600). Rémi les saisit lui-même, sans qu'ils s'affichent :

```bash
install -m 600 /dev/null /etc/portfolio/credentials/ia-cle
read -rs -p 'Jeton : ' v && printf '%s' "$v" > /etc/portfolio/credentials/ia-cle; unset v; echo
systemctl restart portfolio-pilot
```

| Fichier | Contenu | Utilisé par |
|---|---|---|
| `ia-cle` | jeton Copilot (ou clé de l'API) | veille, veille-mail, pilote |
| `smtp` | `adresse@gmail.com:motdepasse-application` | veille-mail, notify, pilote |
| `goatcounter` | jeton API GoatCounter (lecture) | pilote |

## Sauvegarder et restaurer

- **Chaque nuit, à 3 h 45** : `portfolio-backup` écrit `repo-<date>.bundle` et `pilot-<date>.db` dans `/var/backups/portfolio` (second disque), gardés 14 jours, puis pousse le miroir GitHub.
- **Chaque semaine** : `vzdump` du CT sur l'hôte. Il contient aussi les secrets.

**Restaurer** sur un CT neuf :
1. Créer le CT (`create-ct.sh`), puis `bootstrap.sh`.
2. `git clone --mirror /var/backups/portfolio/repo-<date>.bundle /srv/portfolio/repo.git`, puis remettre le hook `post-receive` et `chown -R portfolio:`.
3. `sqlite3 /var/backups/portfolio/pilot-<date>.db ".backup '/var/lib/portfolio/pilot.db'"`.
4. Reposer les secrets, la configuration nginx, cloudflared, les unités systemd (copies dans `deploy/`).
5. `git clone /srv/portfolio/repo.git /srv/portfolio/work`, puis `runuser -u portfolio -- /usr/local/bin/portfolio-deploy`.
6. Vérifier : `health.txt`, `/api/etat`, une collecte `--sans-ia`.

## Incidents

| Symptôme | Piste |
|---|---|
| remim.me injoignable, homelab éteint ou box coupée | Cloudflare sert le HTML en cache quelques minutes. Rallumer, puis `systemctl status cloudflared nginx`. **Jour de l'épreuve** : avoir la vue jury en PDF (`/jury/` › Imprimer) et une copie locale de `dist/`. |
| remim.me marche en 4G mais pas à la maison | cache DNS de la box (déjà vu avec dashu) : utiliser les DNS de Tailscale ou attendre l'expiration |
| Publication refusée | `journalctl -t portfolio-deploy` : en général `npm run check` (lien cassé, `[À COMPLÉTER]`, HTML) |
| Collecte en échec | `journalctl -u veille` : IA indisponible (réessayer), jeton expiré (`ia-cle`), flux mort (le retirer de `site.config.js`) |
| E-mails de veille absents | `journalctl -u veille-mail` : mot de passe d'application révoqué, ou quota Gmail |
| Pilote qui ne démarre pas après une publication | `journalctl -u portfolio-pilot` ; revenir en arrière si le code du pilote est en cause |
| Verrou git bloqué | `ls -la /var/lib/portfolio/locks/` : `git.d` de plus de 10 min est repris tout seul ; sinon, le retirer à la main après avoir vérifié qu'aucun `git` ne tourne |
