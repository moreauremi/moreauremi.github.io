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
