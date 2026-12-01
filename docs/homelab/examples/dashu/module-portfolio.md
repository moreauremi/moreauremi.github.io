# Cahier des charges : module « Portfolio » dans Hermes Dashboard (dashu)

À réaliser dans le dépôt `github.com/moreauremi/dashu` (Rust, axum, htmx, SQLite), **sur une branche, avec une PR**, en suivant les conventions de dashu : `SPEC.md` (une section par évolution, écrite avant le code), `STATUS.md` (critères vérifiés), tests. Le déploiement sur le serveur de dashu passe par `dashu-update`, avec l'accord de Rémi.

**Avant d'écrire une ligne** : lire comment dashu organise son dashboard modulaire (widgets, réglages d'un espace, barre de commandes) et s'y conformer. Ce document dit **quoi** faire, pas **où** dans le code de dashu.

## Principe

- dashu **ne contient aucune logique du portfolio** : c'est un client de l'API pilote (`docs/homelab/api/pilot.openapi.yaml`).
- Les appels partent du **serveur** de dashu, jamais du navigateur. Le jeton `dashu` (portées `lecture`, `veille`, `publication`) est rangé côté serveur, comme ses autres secrets, et n'apparaît jamais dans une page.
- dashu joint le pilote par Tailscale (`https://portfolio.<tailnet>.ts.net`). L'adresse et le jeton se règlent dans Réglages › Instance (administrateur) ou dans le fichier de configuration.
- Si le pilote ne répond pas, le module affiche « Portfolio injoignable » sans bloquer le reste du dashboard. Délai de 5 s ; état mis en cache 60 s.

## 1. Widget du dashboard (espace Taff ou École, au choix de Rémi)

```
┌ Portfolio ─────────────────────────────── remim.me ↗ ┐
│ En ligne · version du 7 déc. 10:15                  │
│ Veille : lundi 7 h 09 ✓ · prochaine lundi 14 déc.   │
│                                                     │
│ Cybersécurité        14 à traiter · synthèse 17 nov │
│ IA                   18 à traiter · aucune synthèse │
│ Facturation          3 à traiter · synthèse 9 nov   │
│                                                     │
│ 412 visites (30 j)   [Écrire une synthèse]          │
└─────────────────────────────────────────────────────┘
```
- Données : `GET /api/etat` et `GET /api/visites?jours=30`.
- Un sujet sans synthèse depuis plus de 21 jours est mis en avant (même règle que `rappel-syntheses.mjs`).

## 2. Page « Synthèses »

```
Sujet : [Cybersécurité ▾]                    [Relancer la collecte]

À traiter (14)                               Ma synthèse
☑ 1  Frigos piratés… · UnderNews · 30 nov    Avis (mon texte) :
☐ 2  Bulletin CERTFR-2026-ACT-050 · CERT-FR  ┌──────────────────────────┐
☑ 3  4HTTP2SHELL : faille dans Cacti…        │                          │
☐ 4  WP Rocket : faille critique…  [Retirer] └──────────────────────────┘
                                             [Préparer le brouillon]

                                             Brouillon n° 12 (modifiable)
                                             Titre : […]
                                             Texte : […]   [Reformuler la sélection]
                                             Sources : 1, 3
                                             [Publier]   [Abandonner]
```

| Action | Appel |
|---|---|
| Liste « à traiter » | `GET /api/veille/{sujet}/actualites?a_traiter=true` |
| Retirer (hors sujet), avec confirmation | `DELETE /api/veille/{sujet}/actualites/{id}` |
| Préparer le brouillon | `POST /api/syntheses` `{ sujet, ids, avis }` |
| Reformuler la sélection | `POST /api/syntheses/{id}/reformuler` `{ texte }` |
| Publier, avec confirmation | `POST /api/syntheses/{id}/publier` `{ titre?, texte? }` |
| Relancer la collecte | `POST /api/veille/collecte` |

Navigation en htmx comme le reste de dashu. Utilisable au clavier, et sur iPhone en application.

## 3. Barre de commandes

- « Portfolio : écrire une synthèse » ouvre la page.
- « Portfolio : republier le site » : confirmation, puis `POST /api/publier`.
- « Portfolio : revenir à la version précédente » : confirmation, puis `POST /api/retour-arriere`.

## Critères d'acceptation

1. Le widget affiche l'état réel : on le compare à `ssh portfolio@portfolio etat`.
2. Une synthèse écrite depuis l'iPhone est en ligne sur remim.me/veille moins de 2 minutes après « Publier », et son commit porte l'auteur « Tableau de bord ».
3. Le jeton n'apparaît ni dans le HTML, ni dans les réponses, ni dans les journaux de dashu (test automatique).
4. Pilote arrêté : le dashboard s'affiche quand même, et le widget dit « Portfolio injoignable » (test automatique avec un faux serveur).
5. Les actions qui publient ou retirent demandent une confirmation.
6. Les tests existants de dashu passent toujours, et Lighthouse mobile du dashboard reste ≥ 95.
