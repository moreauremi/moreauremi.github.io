# deploy/ — ce qui tourne sur le serveur

Référence versionnée des configurations du CT « portfolio » (CT 102 sur le nœud
Proxmox « pve »). Toute modification faite sur le serveur est recopiée ici, et
inversement. Les exemples d'origine sont dans `docs/homelab/examples/` ; les
écarts sont notés dans `docs/homelab/JOURNAL.md`.

| Fichier | Sur le serveur |
|---|---|
| `proxmox/create-ct.sh` | lancé une fois sur l'hôte (création du CT 102) |
| `lxc/bootstrap.sh` | lancé une fois dans le CT (`pct exec 102 -- bash -s < …`) |
| `lxc/polkit-portfolio.rules` | `/etc/polkit-1/rules.d/50-portfolio.rules` |
| `nginx/portfolio.conf` | `/etc/nginx/sites-available/portfolio.conf` (lien dans `sites-enabled/`) |
| `nginx/portfolio-security-headers.conf` | `/etc/nginx/snippets/portfolio-security-headers.conf` |
| `ssh/sshd-portfolio.conf` | `/etc/ssh/sshd_config.d/10-portfolio.conf` (`ssh.socket` désactivé) |
| `ssh/sysctl-portfolio.conf` | `/etc/sysctl.d/90-portfolio.conf` |
| `ssh/authorized_keys.example` | modèle de `/var/lib/portfolio/.ssh/authorized_keys` (clés réelles non versionnées) |
