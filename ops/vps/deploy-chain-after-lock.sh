#!/usr/bin/env bash
# Wait for any in-flight mcbuleli deploy, then run one deploy (e.g. second release after first).
set -euo pipefail
LOCK="/var/run/mcbuleli-deploy.lock"
REPO="${MCBULELI_REPO:-/opt/mcbuleli}"
LOG="${1:-/tmp/mcbuleli-deploy-chain.log}"

echo "==> deploy-chain: waiting for lock ($LOCK)" | tee -a "$LOG"
for _ in $(seq 1 120); do
  if ! fuser "$LOCK" >/dev/null 2>&1; then
    break
  fi
  sleep 60
done

if fuser "$LOCK" >/dev/null 2>&1; then
  echo "ERROR: deploy still locked after 120 min" | tee -a "$LOG"
  exit 1
fi

echo "==> deploy-chain: starting deploy at $(date -Is)" | tee -a "$LOG"
exec bash "$REPO/ops/vps/deploy.sh" >>"$LOG" 2>&1