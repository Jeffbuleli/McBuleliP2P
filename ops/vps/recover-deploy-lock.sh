#!/usr/bin/env bash
# Free a stale McBuleli deploy lock when GHA/manual build died (low RAM VPS).
# Usage: bash /opt/mcbuleli/ops/vps/recover-deploy-lock.sh
set -euo pipefail

LOCK="/var/run/mcbuleli-deploy.lock"

if flock -n "$LOCK" true 2>/dev/null; then
  echo "Lock is free — run: bash /opt/mcbuleli/ops/vps/deploy.sh"
  exit 0
fi

echo "Lock busy — checking processes…"
if pgrep -af '/opt/mcbuleli/ops/vps/deploy.sh' >/dev/null || \
   pgrep -af 'docker compose.*build web' >/dev/null || \
   pgrep -af 'next build' >/dev/null; then
  echo "Deploy/build still running. Watch:"
  echo "  tail -f /tmp/mcbuleli-deploy.log /tmp/mcbuleli-deploy-manual.log"
  exit 1
fi

echo "No deploy process — removing orphan lock."
rm -f "$LOCK"
echo "OK — run: bash /opt/mcbuleli/ops/vps/deploy.sh"