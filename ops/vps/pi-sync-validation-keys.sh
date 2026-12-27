#!/usr/bin/env bash
# Write Pi domain validation keys to plain files for nginx (exact bytes Pi expects).
# Run on VPS after editing ops/vps/.env — called from deploy.sh when .env exists.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="${PI_ENV_FILE:-$SCRIPT_DIR/.env}"
OUT_DIR="${PI_VALIDATION_KEYS_DIR:-$SCRIPT_DIR/pi-validation-keys}"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "pi-sync-validation-keys: skip (no $ENV_FILE)" >&2
  exit 0
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

mkdir -p "$OUT_DIR"
umask 077

write_key() {
  local var_name="$1"
  local out_file="$2"
  local val="${!var_name:-}"
  val="${val//$'\r'/}"
  val="${val#"${val%%[![:space:]]*}"}"
  val="${val%"${val##*[![:space:]]}"}"
  if [[ -z "$val" ]]; then
    rm -f "$out_file"
    echo "pi-sync-validation-keys: $var_name unset → removed $(basename "$out_file")" >&2
    return 0
  fi
  printf '%s' "$val" >"$out_file"
  chmod 644 "$out_file"
  echo "pi-sync-validation-keys: wrote $(basename "$out_file") (${#val} chars)" >&2
}

write_key PI_DOMAIN_VALIDATION_KEY "$OUT_DIR/mainnet.txt"
write_key PI_DOMAIN_VALIDATION_KEY_TEST "$OUT_DIR/testnet.txt"
