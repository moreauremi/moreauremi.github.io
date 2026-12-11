#!/usr/bin/env bash
# =============================================================================
# publier-branche.sh — met en ligne sur remim.me une branche préparée sur GitHub
#
# Pourquoi : les sessions Claude dans le cloud poussent leur travail sur GitHub
# (une branche claude/…), mais seul le Mac, par Tailscale, peut pousser vers le
# homelab qui publie le site. Ce script fait tout le trajet en une commande :
#   1. récupère sur main ce que le serveur a commité (veille, tableau de bord) ;
#   2. récupère la branche sur GitHub et la fusionne dans main ;
#   3. montre ce qui va partir et demande confirmation ;
#   4. pousse vers le homelab (le hook post-receive lance npm run check, puis
#      publie ; si un contrôle échoue, l'ancienne version reste en ligne) ;
#   5. vérifie que remim.me sert bien la nouvelle version.
#
# Usage, depuis le dossier du dépôt sur le Mac :
#   bash scripts/publier-branche.sh claude/nom-de-la-branche
# ou, si le script n'est pas encore sur le Mac :
#   git fetch origin <branche> && git show FETCH_HEAD:scripts/publier-branche.sh | bash -s -- <branche>
#
# Compatible avec le bash 3.2 de macOS (pas de mapfile ni de ${var,,}).
# =============================================================================
set -euo pipefail

BRANCHE="${1:-}"
GITHUB_URL='https://github.com/moreauremi/moreauremi.github.io.git'
# PUBLIER_SITE et PUBLIER_OUI ne servent qu'aux essais du script
SITE="${PUBLIER_SITE:-https://remim.me}"

info()  { printf '\033[1m==>\033[0m %s\n' "$*"; }
arret() { printf '\033[31mArrêt :\033[0m %s\n' "$*" >&2; exit 1; }

[ -n "$BRANCHE" ] || arret "donne le nom de la branche, par exemple : bash scripts/publier-branche.sh claude/gifted-brahmagupta-e2xy6t"

# --- Vérifications avant de toucher à quoi que ce soit ----------------------

git rev-parse --is-inside-work-tree >/dev/null 2>&1 \
  || arret "lance le script depuis le dossier du portfolio."
cd "$(git rev-parse --show-toplevel)"

git remote get-url homelab >/dev/null 2>&1 \
  || arret "aucun remote « homelab » dans ce dépôt (voir docs/homelab/RUNBOOK.md)."

# Des modifications non commitées seraient emportées dans la fusion ou perdues
# au changement de branche : on préfère s'arrêter et laisser Rémi décider.
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  git status --short --untracked-files=no
  arret "des fichiers sont modifiés sans être commités. Commite-les ou mets-les de côté (git stash), puis relance."
fi

# GitHub : le remote qui pointe vers le dépôt, sinon l'adresse directe
SOURCE="$GITHUB_URL"
for r in $(git remote); do
  case "$(git remote get-url "$r")" in
    *moreauremi/moreauremi.github.io*) SOURCE="$r"; break ;;
  esac
done

BRANCHE_DEPART="$(git symbolic-ref --quiet --short HEAD || git rev-parse HEAD)"

# --- 1. main à jour avec le serveur ----------------------------------------

info "Passage sur main et récupération de ce que le serveur a commité"
git checkout --quiet main
git fetch --quiet homelab main
if ! git merge --ff-only --quiet FETCH_HEAD 2>/dev/null; then
  # main local et main du serveur ont chacun des commits : la règle du RUNBOOK
  # est de rejouer les commits locaux par-dessus ceux du serveur.
  info "main local a des commits absents du serveur : rebase sur homelab/main"
  git rebase --quiet FETCH_HEAD || { git rebase --abort; arret "le rebase de main sur le serveur a échoué ; rien n'a été poussé."; }
fi
AVANT="$(git rev-parse HEAD)"
# Version du serveur, gardée de côté : le fetch suivant écrase FETCH_HEAD.
SERVEUR="$(git rev-parse FETCH_HEAD)"

# --- 2. Fusion de la branche GitHub -----------------------------------------

info "Récupération de $BRANCHE sur GitHub"
git fetch --quiet "$SOURCE" "$BRANCHE" || arret "branche « $BRANCHE » introuvable sur GitHub."

if git merge-base --is-ancestor FETCH_HEAD HEAD; then
  info "Cette branche est déjà dans main : rien de nouveau à fusionner."
else
  info "Fusion dans main"
  if ! git merge --no-edit --quiet FETCH_HEAD; then
    git merge --abort || true
    git checkout --quiet "$BRANCHE_DEPART" || true
    arret "conflit pendant la fusion ; main est revenu à son état d'avant, rien n'a été poussé. Colle la sortie à Claude."
  fi
fi

# --- 3. Ce qui va partir, et confirmation -----------------------------------

if [ "$(git rev-parse HEAD)" = "$SERVEUR" ]; then
  info "main est identique à ce qui tourne sur le serveur : rien à publier."
  git checkout --quiet "$BRANCHE_DEPART"
  exit 0
fi
echo
echo "Commits qui vont partir vers le homelab :"
git log --oneline --no-merges "$SERVEUR"..HEAD
echo
# stdin peut être le script lui-même (git show … | bash -s) : on lit au clavier.
printf 'Publier sur %s ? [o/N] ' "$SITE"
if [ "${PUBLIER_OUI:-}" = 1 ]; then REPONSE=o; echo o; else read -r REPONSE </dev/tty; fi
case "$REPONSE" in
  o|O|oui|Oui|OUI) ;;
  *)
    info "Publication annulée. La fusion reste sur main en local (git reset --hard $AVANT pour l'annuler)."
    exit 0 ;;
esac

# --- 4. Publication ---------------------------------------------------------

info "Envoi vers le homelab (contrôles puis mise en ligne, une dizaine de secondes)"
git push homelab main || arret "le serveur a refusé la publication (souvent npm run check). L'ancienne version reste en ligne. Détails : journalctl -t portfolio-deploy"

# --- 5. Vérification en ligne -----------------------------------------------

ATTENDU="$(git rev-parse HEAD)"
info "Vérification de $SITE/health.txt"
EN_LIGNE=''
for _ in 1 2 3 4 5 6; do
  EN_LIGNE="$(curl -fsS "$SITE/health.txt" 2>/dev/null | head -n 1 || true)"
  [ "$EN_LIGNE" = "$ATTENDU" ] && break
  sleep 5
done

git checkout --quiet "$BRANCHE_DEPART" 2>/dev/null || true

if [ "$EN_LIGNE" = "$ATTENDU" ]; then
  info "En ligne : $SITE sert la version ${ATTENDU:0:7}."
else
  printf '\033[33mAttention :\033[0m le push est passé, mais %s/health.txt indique « %s » au lieu de %s.\n' "$SITE" "${EN_LIGNE:-rien}" "${ATTENDU:0:7}"
  echo "Le cache Cloudflare peut avoir un temps de retard ; sinon : journalctl -t portfolio-deploy"
fi
