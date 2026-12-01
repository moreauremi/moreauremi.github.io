#!/usr/bin/env bash
# =============================================================================
# Préparation du CT « portfolio » (exemple), à lancer en root DANS le CT
# -----------------------------------------------------------------------------
# Installe : nginx, git, sqlite3, polkitd, Node 24, Tailscale, cloudflared,
# Copilot CLI. Crée l'utilisateur « portfolio », les dossiers et le dépôt nu.
# Méthodes d'installation officielles (dépôts NodeSource, Tailscale, Cloudflare) :
# relire les scripts téléchargés avant de les lancer.
# =============================================================================
set -euo pipefail

apt-get update
apt-get -y full-upgrade
apt-get -y install ca-certificates curl gnupg git nginx sqlite3 rsync polkitd \
  unattended-upgrades logrotate

# Node 24 (dépôt NodeSource)
curl -fsSL https://deb.nodesource.com/setup_24.x -o /tmp/nodesource.sh
bash /tmp/nodesource.sh
apt-get -y install nodejs

# Tailscale
curl -fsSL https://tailscale.com/install.sh -o /tmp/tailscale.sh
sh /tmp/tailscale.sh

# cloudflared (dépôt Cloudflare)
install -d -m 0755 /usr/share/keyrings
curl -fsSL https://pkg.cloudflare.com/cloudflare-main.gpg -o /usr/share/keyrings/cloudflare-main.gpg
echo 'deb [signed-by=/usr/share/keyrings/cloudflare-main.gpg] https://pkg.cloudflare.com/cloudflared any main' \
  > /etc/apt/sources.list.d/cloudflared.list
apt-get update && apt-get -y install cloudflared

# Copilot CLI : l'IA de la veille (même version que les workflows actuels)
npm install -g @github/copilot@1.0.94

# Utilisateur des services : connexion SSH limitée par authorized_keys
useradd --system --create-home --home-dir /var/lib/portfolio --shell /bin/bash portfolio
usermod -aG systemd-journal portfolio

# Dossiers (voir DECISIONS.md)
install -d -o portfolio -g portfolio -m 0755 /srv/portfolio /srv/portfolio/releases
install -d -o portfolio -g portfolio -m 0750 /var/lib/portfolio/locks
install -d -o root -g root -m 0700 /etc/portfolio/credentials
chown portfolio:portfolio /var/backups/portfolio

# Dépôt nu : la source de vérité
sudo -u portfolio git init --bare --initial-branch=main /srv/portfolio/repo.git

# Identité des commits faits sur le serveur (la veille et le pilote la précisent)
sudo -u portfolio git config --global user.name "Veille automatique"
sudo -u portfolio git config --global user.email "veille@remim.me"
sudo -u portfolio git config --global pull.rebase true

# nginx : retirer le site par défaut
rm -f /etc/nginx/sites-enabled/default

echo "Fait. Suite : tailscale up --hostname=portfolio, authorized_keys, nginx (deploy/nginx)."
