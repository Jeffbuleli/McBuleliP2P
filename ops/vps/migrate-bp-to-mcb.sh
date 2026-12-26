#!/usr/bin/env bash
# One-shot BP → McB utility cutover (100 BP = 1 McB floor). Run before MCB_UTILITY_LEDGER_ENABLED=true.
#
# From laptop (prod DATABASE_URL in .env.render or ops/vps/.env copy — never commit):
#   cd /path/to/McBuleliP2P
#   bash ops/vps/migrate-bp-to-mcb.sh --dry-run
#   bash ops/vps/migrate-bp-to-mcb.sh --apply
#
# Then on VPS ops/vps/.env: MCB_UTILITY_LEDGER_ENABLED=true and restart web (deploy.sh).
set -euo pipefail
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$REPO"
ENV_FILE="${MCBULELI_VPS_ENV:-$REPO/ops/vps/.env}"
if [[ -z "${DATABASE_URL:-}" && -f "$ENV_FILE" ]]; then
  PU=$(grep -m1 '^POSTGRES_USER=' "$ENV_FILE" | cut -d= -f2- | tr -d "\"'")
  PP=$(grep -m1 '^POSTGRES_PASSWORD=' "$ENV_FILE" | cut -d= -f2- | tr -d "\"'")
  PDB=$(grep -m1 '^POSTGRES_DB=' "$ENV_FILE" | cut -d= -f2- | tr -d "\"'")
  export DATABASE_URL="postgresql://${PU}:${PP}@127.0.0.1:5432/${PDB}"
fi
exec npm run db:migrate-bp-to-mcb -- "$@"