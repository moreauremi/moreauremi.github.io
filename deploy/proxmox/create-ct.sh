#!/usr/bin/env bash
# =============================================================================
# Création du conteneur « portfolio » sur l'hôte Proxmox (nœud « pve »)
# -----------------------------------------------------------------------------
# À lancer en root SUR L'HÔTE. Aligné sur le CT de dashu (101) et d'hermes (100) :
#   - réseau : vmbr0 en DHCP, comme eux. Le CT n'a besoin d'aucune adresse fixe :
#     on le joint par Tailscale (portfolio.tailb0920f.ts.net), et Cloudflare
#     par un tunnel sortant. (L'exemple prévoyait une IP fixe : inutile ici.)
#   - racine sur local-lvm, comme dashu ; sauvegardes sur ssd2 (second disque) ;
#   - mêmes lignes TUN que dashu, pour Tailscale dans un CT non privilégié.
# Revenir en arrière : pct stop 102 && pct destroy 102 (aucun autre CT touché).
# =============================================================================
set -euo pipefail

CTID=${CTID:-102}
STORAGE=${STORAGE:-local-lvm}
BACKUPS=${BACKUPS:-ssd2}
TEMPLATE=${TEMPLATE:-local:vztmpl/debian-13-standard_13.6-1_amd64.tar.zst}
BRIDGE=${BRIDGE:-vmbr0}

# Garde-fou : ne jamais écraser un CT ou une VM qui existe déjà
if pct status "$CTID" >/dev/null 2>&1 || qm status "$CTID" >/dev/null 2>&1; then
  echo "Le numéro $CTID est déjà pris : rien n'est fait." >&2
  exit 1
fi

pct create "$CTID" "$TEMPLATE" \
  --hostname portfolio \
  --unprivileged 1 \
  --features nesting=1 \
  --cores 2 --memory 1024 --swap 512 \
  --rootfs "$STORAGE:8" \
  --net0 "name=eth0,bridge=$BRIDGE,ip=dhcp,type=veth" \
  --ostype debian \
  --timezone Europe/Paris \
  --onboot 1

# Sauvegardes sur le second disque : volume de 5 Go monté dans le CT.
# backup=0 : la sauvegarde vzdump du CT n'embarque pas ses propres sauvegardes.
pct set "$CTID" --mp0 "$BACKUPS:5,mp=/var/backups/portfolio,backup=0"

# Tailscale dans un CT non privilégié : accès au périphérique TUN (comme dashu)
cat >> "/etc/pve/lxc/$CTID.conf" <<'CONF'
lxc.cgroup2.devices.allow: c 10:200 rwm
lxc.mount.entry: /dev/net/tun dev/net/tun none bind,create=file
CONF

pct start "$CTID"
echo "CT $CTID créé et démarré. Suite : deploy/lxc/bootstrap.sh dans le CT."
