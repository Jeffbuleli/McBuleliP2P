#!/usr/bin/env bash
# Surveille un deploy McBuleli en cours (build Docker / next build).
# Usage on VPS:
#   bash ops/vps/deploy.sh 2>&1 | tee -a /tmp/mcbuleli-deploy.log &
#   bash ops/vps/watch-deploy.sh /tmp/mcbuleli-deploy.log
#
# Or after manual nohup:
#   bash ops/vps/watch-deploy.sh /tmp/mcbuleli-deploy-manual.log
set -euo pipefail

LOG="${1:-/tmp/mcbuleli-deploy.log}"
INTERVAL="${WATCH_INTERVAL:-60}"
REPO="${MCBULELI_REPO:-/opt/mcbuleli}"

FAIL_RE='failed to solve|did not complete successfully|Module not found|Error:|FATAL|ELIFECYCLE'

echo "==> watch-deploy log=$LOG interval=${INTERVAL}s ($(date -Is))"

while true; do
  if [[ -f "$LOG" ]] && grep -qE "$FAIL_RE" "$LOG"; then
    if ! pgrep -f "node /app/node_modules/.bin/next build" >/dev/null 2>&1; then
      echo ""
      echo "!!! $(date -Is) BUILD/DEPLOY FAILURE (see log tail)"
      tail -25 "$LOG"
      exit 1
    fi
  fi

  if [[ -f "$LOG" ]] && grep -q "DEPLOY_OK" "$LOG"; then
    echo ""
    grep "DEPLOY_OK" "$LOG" | tail -1
    echo "==> $(date -Is) success"
    exit 0
  fi

  BUILD_PID="$(pgrep -f "node /app/node_modules/.bin/next build" | head -1 || true)"
  DEPLOY_N="$(pgrep -cf "bash ops/vps/deploy.sh" || true)"
  HEAD="$(git -C "$REPO" rev-parse --short HEAD 2>/dev/null || echo "?")"
  MEM="$(awk "/MemAvailable:/ {print \$2}" /proc/meminfo 2>/dev/null || echo 0)"

  if [[ -n "$BUILD_PID" ]]; then
    STAT="$(ps -p "$BUILD_PID" -o etime=,pcpu= 2>/dev/null | tr -s " " || echo "?")"
    echo "$(date -Is) HEAD=$HEAD build_pid=$BUILD_PID elapsed/cpu=$STAT MemAvail_kB=$MEM deploy_procs=$DEPLOY_N"
  elif [[ "${DEPLOY_N:-0}" -gt 0 ]]; then
    echo "$(date -Is) HEAD=$HEAD deploy running (compose/restart) MemAvail_kB=$MEM"
  else
    echo "$(date -Is) HEAD=$HEAD no active deploy — tail log:"
    tail -8 "$LOG" 2>/dev/null || echo "(no log yet)"
    exit 2
  fi

  sleep "$INTERVAL"
done