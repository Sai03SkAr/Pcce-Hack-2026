#!/bin/bash
# Sets up a live Pedhi server on a fresh Ubuntu 24.04 machine. Safe to run again: it keeps the data and the settings.
#   sudo bash /opt/pedhi/deploy/setup.sh pedhi.example.in
set -euo pipefail
DOMAIN=${1:?Give the domain name, e.g. setup.sh pedhi.example.in}
[ "$(id -u)" = 0 ] || { echo "Run this as root (sudo)."; exit 1; }
ROOT=$(cd "$(dirname "$0")/.." && pwd); APP=$ROOT/pedhi
export DEBIAN_FRONTEND=noninteractive
say() { echo; echo "== $*"; }

say "Installing what Pedhi needs"
apt-get update -q
apt-get install -yq git curl ca-certificates caddy sqlite3 rclone ufw unattended-upgrades cron >/dev/null
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  curl -fsSL https://deb.nodesource.com/setup_24.x | bash - >/dev/null
  apt-get install -yq nodejs >/dev/null
fi
echo "node $(node -v), $(caddy version | cut -d' ' -f1)"

say "Opening only the web and SSH ports"
ufw allow OpenSSH >/dev/null; ufw allow 80 >/dev/null; ufw allow 443 >/dev/null; ufw --force enable >/dev/null

id pedhi >/dev/null 2>&1 || adduser --system --group --home /var/lib/pedhi pedhi >/dev/null
install -d -o pedhi -g pedhi -m 700 /var/lib/pedhi

if [ ! -f /etc/pedhi.env ]; then
  say "Settings (press Enter to skip any)"
  read -rp "Your mobile number, to see the Pilot shops page: " ADMIN || true
  read -rp "Number shops can call for help: " SUPPORT || true
  read -rsp "Groq key for the AI (hidden while you paste): " GROQ || true; echo
  INVITE=pedhi-$(tr -dc 'a-z0-9' </dev/urandom | head -c 6 || true)
  umask 077
  cat > /etc/pedhi.env <<ENV
PEDHI_DEMO=off
DATABASE_URL=file:/var/lib/pedhi/pedhi.db
PUBLIC_URL=https://$DOMAIN
CRON_SECRET=$(openssl rand -hex 32)
PEDHI_INVITE=$INVITE
PEDHI_ADMIN="${ADMIN:-}"
PEDHI_SUPPORT="${SUPPORT:-}"
GROQ_API_KEY="${GROQ:-}"
ENV
  umask 022
fi

say "Building Pedhi (this takes the longest)"
cd "$APP"
npm ci --no-audit --no-fund --no-update-notifier --loglevel=error
npm run build >/tmp/pedhi-build.log 2>&1 || { tail -30 /tmp/pedhi-build.log; exit 1; }
chown -R pedhi:pedhi .next

say "Starting it, now and after every reboot"
cat > /etc/systemd/system/pedhi.service <<UNIT
[Unit]
Description=Pedhi
After=network-online.target
Wants=network-online.target

[Service]
User=pedhi
WorkingDirectory=$APP
EnvironmentFile=/etc/pedhi.env
Environment=NODE_ENV=production
ExecStart=$APP/node_modules/.bin/next start -H 127.0.0.1 -p 3100
Restart=always
RestartSec=2
NoNewPrivileges=true
ProtectSystem=full
PrivateTmp=true

[Install]
WantedBy=multi-user.target
UNIT
cat > /etc/caddy/Caddyfile <<CADDY
$DOMAIN {
	encode gzip
	header Strict-Transport-Security "max-age=31536000"
	reverse_proxy 127.0.0.1:3100
}
CADDY
install -m 755 "$ROOT/deploy/pedhi-backup" /usr/local/bin/pedhi-backup
install -m 755 "$ROOT/deploy/pedhi-restore" /usr/local/bin/pedhi-restore
install -m 755 "$ROOT/deploy/pedhi-update" /usr/local/bin/pedhi-update
sed -i "s#^ROOT=.*#ROOT=$ROOT#" /usr/local/bin/pedhi-update
echo '5 * * * * root /usr/local/bin/pedhi-backup >>/var/log/pedhi-backup.log 2>&1' > /etc/cron.d/pedhi
systemctl daemon-reload
systemctl enable -q pedhi caddy
systemctl restart pedhi
systemctl reload-or-restart caddy

for _ in $(seq 60); do curl -fs -o /dev/null http://127.0.0.1:3100/login && break; sleep 1; done
curl -fs -o /dev/null http://127.0.0.1:3100/login || { echo "Pedhi did not start. See: journalctl -u pedhi -n 50"; exit 1; }
pedhi-backup

. /etc/pedhi.env
say "Pedhi is running"
echo "Address:      https://$DOMAIN"
echo "Invite code:  ${PEDHI_INVITE:-none, anyone can sign up}"
echo "Next: sign up with the mobile number you gave above, then open https://$DOMAIN/admin"
rclone listremotes | grep -q '^r2:$' || echo "Still to do: backups are only on this server. Connect Cloudflare R2 (guide, step 5)."
