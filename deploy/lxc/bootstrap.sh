#!/usr/bin/env bash
# =============================================================================
# Préparation du CT « portfolio », à lancer en root DANS le CT (Debian 13)
#   hôte : pct exec 102 -- bash -s < deploy/lxc/bootstrap.sh
# -----------------------------------------------------------------------------
# Installe : nginx, git, sqlite3, polkitd, Node 24, Tailscale, cloudflared,
# Copilot CLI. Crée l'utilisateur « portfolio », les dossiers et le dépôt nu.
# Différence avec l'exemple : aucun script d'installation téléchargé puis
# exécuté ; les dépôts APT officiels (NodeSource, Tailscale, Cloudflare) sont
# ajoutés directement, avec leur clé de signature. Relançable sans risque.
# =============================================================================
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

apt-get update
apt-get -y full-upgrade
apt-get -y install ca-certificates curl gnupg git nginx sqlite3 rsync polkitd \
  unattended-upgrades logrotate openssh-server

install -d -m 0755 /etc/apt/keyrings

# Node 24 (dépôt NodeSource)
curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key | gpg --dearmor --yes -o /etc/apt/keyrings/nodesource.gpg
echo 'deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_24.x nodistro main' \
  > /etc/apt/sources.list.d/nodesource.list

# Tailscale (dépôt officiel, Debian 13 « trixie »)
curl -fsSL https://pkgs.tailscale.com/stable/debian/trixie.noarmor.gpg -o /etc/apt/keyrings/tailscale.gpg
echo 'deb [signed-by=/etc/apt/keyrings/tailscale.gpg] https://pkgs.tailscale.com/stable/debian trixie main' \
  > /etc/apt/sources.list.d/tailscale.list

# cloudflared (dépôt Cloudflare)
curl -fsSL https://pkg.cloudflare.com/cloudflare-main.gpg -o /etc/apt/keyrings/cloudflare-main.gpg
echo 'deb [signed-by=/etc/apt/keyrings/cloudflare-main.gpg] https://pkg.cloudflare.com/cloudflared any main' \
  > /etc/apt/sources.list.d/cloudflared.list

apt-get update
apt-get -y install nodejs tailscale cloudflared

# Copilot CLI : l'IA de la veille (même version que les workflows de RémiOS)
npm install -g --no-audit --no-fund @github/copilot@1.0.94

# Utilisateur des services : connexion SSH limitée par authorized_keys
if ! id portfolio >/dev/null 2>&1; then
  useradd --system --create-home --home-dir /var/lib/portfolio --shell /bin/bash portfolio
fi
usermod -aG systemd-journal portfolio

# Dossiers (voir docs/homelab/DECISIONS.md)
install -d -o portfolio -g portfolio -m 0755 /srv/portfolio /srv/portfolio/releases
install -d -o portfolio -g portfolio -m 0750 /var/lib/portfolio /var/lib/portfolio/locks
install -d -o root -g root -m 0700 /etc/portfolio /etc/portfolio/credentials
chown portfolio:portfolio /var/backups/portfolio

# Dépôt nu : la source de vérité
# (runuser plutôt que sudo : sudo n'est pas installé, et n'a pas à l'être)
if [ ! -d /srv/portfolio/repo.git ]; then
  runuser -u portfolio -- git init -q --bare --initial-branch=main /srv/portfolio/repo.git
fi

# Identité des commits faits sur le serveur (la veille et le pilote la précisent)
runuser -u portfolio -- git config --global user.name "Veille automatique"
runuser -u portfolio -- git config --global user.email "veille@remim.me"
runuser -u portfolio -- git config --global pull.rebase true

# nginx : retirer le site par défaut
rm -f /etc/nginx/sites-enabled/default

# Mises à jour de sécurité automatiques (comme dashu)
systemctl enable --now unattended-upgrades >/dev/null 2>&1 || true

echo "Fait. Suite : tailscale up --hostname=portfolio, SSH, nginx (deploy/)."
