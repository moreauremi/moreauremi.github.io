#!/usr/bin/env bash
# =============================================================================
# Création du conteneur « portfolio » sur l'hôte Proxmox (exemple)
# -----------------------------------------------------------------------------
# À lancer en root SUR L'HÔTE, avec l'accord de Rémi. Avant : lire la
# configuration du CT de dashu (/etc/pve/lxc/<id>.conf) et s'aligner dessus
# (tun pour Tailscale, nesting, options réseau).
#
# Valeurs à adapter (variables d'environnement, ou les valeurs par défaut) :
#   CTID      numéro libre (pct list)
#   STORAGE   stockage de la racine (pvesm status)
#   BACKUPS   stockage LVM-thin du second disque, pour les sauvegardes
#   TEMPLATE  modèle Debian 13 (pveam update ; pveam available --section system | grep debian-13)
#   IP, GW    adresse fixe et passerelle ; BRIDGE : pont réseau
# =============================================================================
set -euo pipefail

CTID=${CTID:?numéro du CT, ex. CTID=121}
STORAGE=${STORAGE:-local-lvm}
BACKUPS=${BACKUPS:?stockage du second disque, ex. BACKUPS=data}
TEMPLATE=${TEMPLATE:?ex. local:vztmpl/debian-13-standard_13.x-1_amd64.tar.zst}
IP=${IP:?ex. 192.168.1.121/24}
GW=${GW:?ex. 192.168.1.1}
BRIDGE=${BRIDGE:-vmbr0}

pct create "$CTID" "$TEMPLATE" \
  --hostname portfolio \
  --unprivileged 1 \
  --features nesting=1 \
  --cores 2 --memory 1024 --swap 512 \
  --rootfs "$STORAGE:8" \
  --net0 "name=eth0,bridge=$BRIDGE,ip=$IP,gw=$GW" \
  --timezone Europe/Paris \
  --onboot 1

# Sauvegardes sur le second disque : volume de 5 Go monté dans le CT
pct set "$CTID" --mp0 "$BACKUPS:5,mp=/var/backups/portfolio,backup=0"

# Tailscale dans un CT non privilégié : accès au périphérique TUN
# (même réglage que le CT de dashu : vérifier qu'il est identique)
cat >> "/etc/pve/lxc/$CTID.conf" <<'EOF'
lxc.cgroup2.devices.allow: c 10:200 rwm
lxc.mount.entry: /dev/net/tun dev/net/tun none bind,create=file
EOF

pct start "$CTID"
echo "CT $CTID créé et démarré. Suite : pct enter $CTID, puis bootstrap.sh."
