#!/bin/bash
# Keeps a public https link to Pedhi (port 3100) and tells Meta about it.
# Free tunnel links die without warning, so when the link stops answering this starts a new one and re-registers it.
cd "$(dirname "$0")/.."
set -a; source .env.local; set +a
APP=${META_APP_ID:?set META_APP_ID in .env.local}
LOG=${TMPDIR:-/tmp}/pedhi-tunnel.log
CF=$(command -v cloudflared || echo /opt/homebrew/bin/cloudflared)
# the Mac's DNS can cache "not found" for a brand-new tunnel name, so local checks go straight to Cloudflare
check() {
  local u="$1/api/whatsapp?hub.mode=subscribe&hub.verify_token=$WHATSAPP_VERIFY_TOKEN&hub.challenge=ok"
  curl -sf -m 15 -o /dev/null "$u" || curl -sf -m 15 -o /dev/null --resolve "${1#https://}:443:104.16.230.132" "$u"
}
while true; do
  "$CF" tunnel --no-autoupdate --protocol http2 --url http://localhost:3100 > "$LOG" 2>&1 &
  PID=$!; URL=""
  for _ in $(seq 40); do URL=$(grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' "$LOG" | head -1); [ -n "$URL" ] && break; sleep 1; done
  for _ in $(seq 30); do check "$URL" && break; sleep 2; done
  echo "$(date '+%H:%M:%S') link: $URL"
  curl -s -X POST "https://graph.facebook.com/v23.0/$APP/subscriptions" -d object=whatsapp_business_account \
    -d "callback_url=$URL/api/whatsapp" -d "verify_token=$WHATSAPP_VERIFY_TOKEN" -d fields=messages -d "access_token=$APP|$WHATSAPP_APP_SECRET"; echo
  fails=0
  # a new link means new addresses on the phones, so only give up on this one after ~3 minutes of failures in a row
  while kill -0 $PID 2>/dev/null && [ $fails -lt 6 ]; do sleep 30; if check "$URL"; then fails=0; else fails=$((fails+1)); fi; done
  echo "$(date '+%H:%M:%S') link died, starting a new one"; kill $PID 2>/dev/null
done
