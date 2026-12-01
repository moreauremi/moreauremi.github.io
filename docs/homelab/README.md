# Kit « portfolio sur le homelab »

Tout ce qu'il faut pour qu'une instance Claude (ou Rémi) héberge le portfolio sur le homelab, sans GitHub Pages ni GitHub Actions. Commencer par `../../CLAUDE.md`.

| Fichier | Contenu |
|---|---|
| `CONTEXT.md` | l'existant : nouveau site, RémiOS, scripts de veille et leurs liens avec GitHub, homelab, dashu, Hermès ; **ce qu'il faut demander à Rémi** |
| `DECISIONS.md` | décisions validées par Rémi, et choix techniques qui en découlent (noms, chemins, ports) |
| `PLAN.md` | les 8 phases : tâches, fichiers touchés, critère « fini quand », points d'accord ; suivi à cocher |
| `TESTS.md` | les vérifications de chaque phase, avec les commandes et les résultats attendus |
| `RUNBOOK.md` | exploitation : publier, revenir en arrière, relancer la veille, sauvegarder, restaurer, gérer les jetons |
| `JOURNAL.md` | journal de bord à tenir pendant l'exécution |
| `api/pilot.openapi.yaml` | contrat de l'API pilote (tableau de bord, Hermès) |
| `examples/` | configurations et scripts d'exemple, à copier dans `deploy/` et adapter |

## Les exemples

```
examples/
  proxmox/create-ct.sh            création du conteneur (sur l'hôte Proxmox, avec accord)
  lxc/bootstrap.sh                paquets, utilisateur, dossiers (dans le conteneur)
  lxc/polkit-portfolio.rules      l'utilisateur portfolio peut lancer veille et redémarrer le pilote, rien d'autre
  nginx/portfolio.conf            service du site (127.0.0.1:8080)
  nginx/security-headers.conf     en-têtes de sécurité, CSP mise à jour pour ce site
  cloudflared/config.yml          tunnel : remim.me, www, preview
  systemd/                        pilote, veille (+ minuterie), veille-mail (+ minuterie), sauvegarde (+ minuterie)
  git/post-receive                hook du dépôt nu : publie à chaque push sur main
  bin/portfolio-deploy            build, contrôles, bascule atomique, vérification, retour arrière
  bin/portfolio-veille            collecte du lundi → commit → push (→ publication) → annonce → rappel
  bin/portfolio-backup            bundle git + base du pilote → second disque (+ miroir GitHub)
  bin/portfolio-admin             commande forcée SSH pour Hermès (6 actions)
  ssh/authorized_keys.example     Mac : git seulement ; Hermès : portfolio-admin seulement
  lib/mailbox.example.mjs         boîte aux lettres locale (remplace les versions brouillons GitHub)
  lib/git-lock.example.mjs        écriture de fichiers + commit + push, sous verrou partagé
  lib/notify.example.mjs          prévenir Rémi : e-mail (SMTP) et Hermès (webhook à adapter)
  pilot/server.example.mjs        squelette de l'API pilote (node:http, node:sqlite, jetons à portée)
  pilot/tokens.example.mjs        créer, lister, révoquer un jeton
  hermes/tools.json               outils exposés à Hermès (schémas JSON)
  hermes/conversations.md         exemples d'échanges avec Hermès, et règles de confirmation
  dashu/module-portfolio.md       cahier des charges du module « Portfolio » dans Hermes Dashboard
  site/robots.txt                 CV hors des moteurs de recherche
```

Les exemples donnent la forme attendue. Ils ne sont **pas testés tels quels** sur le serveur : à vérifier pendant l'exécution, et à corriger dans `deploy/`.
