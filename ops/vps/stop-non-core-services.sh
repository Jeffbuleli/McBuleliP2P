#!/usr/bin/env bash
# Stop auxiliary stacks on 153.75 shared host — keep McBuleli + Africa Insight.
# Data volumes are NOT removed; only containers stop (and optional compose down).
#
# Usage on VPS (review list first):
#   bash /opt/mcbuleli/ops/vps/stop-non-core-services.sh --dry-run
#   bash /opt/mcbuleli/ops/vps/stop-non-core-services.sh --apply
set -euo pipefail

APPLY=0
if [[ "${1:-}" == "--apply" ]]; then
  APPLY=1
elif [[ "${1:-}" == "--dry-run" ]]; then
  APPLY=0
else
  echo "Usage: $0 --dry-run | --apply" >&2
  exit 1
fi

stop_container() {
  local name="$1"
  if docker ps -a --format '{{.Names}}' | grep -qx "$name"; then
    if [[ "$APPLY" -eq 1 ]]; then
      echo "==> stopping $name"
      docker stop "$name" 2>/dev/null || true
    else
      echo "would stop: $name"
    fi
  fi
}

echo "==> McBuleli + Africa Insight are left running"
echo "==> Targets: CyberAlert, Yekola, Patty, Ngemba, other legacy stacks"

for c in $(docker ps --format '{{.Names}}' | grep -E 'cyberalert|yekola|patty|ngemba' || true); do
  stop_container "$c"
done

for dir in /opt/cyberalert /opt/yekola /opt/patty /opt/ngemba; do
  if [[ -d "$dir" ]] && [[ -f "$dir/docker-compose.yml" || -f "$dir/ops/vps/docker-compose.yml" ]]; then
    if [[ "$APPLY" -eq 1 ]]; then
      echo "==> compose stop in $dir (if any running)"
      (cd "$dir" && docker compose stop 2>/dev/null) || true
    else
      echo "would compose stop: $dir"
    fi
  fi
done

if [[ "$APPLY" -eq 1 ]]; then
  docker builder prune -f >/dev/null 2>&1 || true
  echo "==> Done. Active McBuleli/Africa:"
  docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}' | head -20
fi