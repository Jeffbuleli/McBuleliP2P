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
exec npm run db:migrate-bp-to-mcb -- "$@"