#!/usr/bin/env bash
# Vexis — add profiles.pinned_medals (string array) only.
#
# Idempotent. Prefer this when medals schema already exists and Cloud is
# missing the showcase attribute (Appwrite: Unknown attribute "pinned_medals").
#
# Usage (API key via env — never pass on argv):
#   export APPWRITE_API_KEY='…'   # databases.write
#   ./appwrite/medals/add-pinned-medals.sh
#
# Or re-run the full medals setup (also creates the attr):
#   ./appwrite/medals/setup-medals.sh
#
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENDPOINT="${APPWRITE_ENDPOINT:-https://nyc.cloud.appwrite.io/v1}"
PROJECT_ID="${APPWRITE_PROJECT_ID:-6b0cc6c7002339fafca8}"
DATABASE_ID="${APPWRITE_DATABASE_ID:-vexis}"
ATTR_WAIT_SECS="${APPWRITE_ATTR_WAIT_SECS:-90}"

log()  { printf '==> %s\n' "$*"; }
warn() { printf '!!  %s\n' "$*" >&2; }
die()  { printf 'ERROR: %s\n' "$*" >&2; exit 1; }

find_cli() {
  if command -v appwrite >/dev/null 2>&1; then
    command -v appwrite
    return
  fi
  if command -v npx >/dev/null 2>&1; then
    echo "npx --yes appwrite-cli@28.18.0"
    return
  fi
  die "Appwrite CLI not found."
}

AW="$(find_cli)"
# shellcheck disable=SC2086
aw() { $AW "$@"; }

run_ok() {
  local out ec=0
  set +e
  out="$(aw "$@" 2>&1)"
  ec=$?
  set -e
  if [[ $ec -eq 0 ]]; then
    return 0
  fi
  if printf '%s' "$out" | grep -qiE 'already exists|conflict|duplicate|been taken|identical'; then
    warn "skip (exists): $*"
    return 0
  fi
  printf '%s\n' "$out" >&2
  return "$ec"
}

[[ -n "${APPWRITE_API_KEY:-}" ]] || die "Set APPWRITE_API_KEY in the environment (do not put it on argv)."

log "Configuring CLI → $ENDPOINT project $PROJECT_ID"
aw client --endpoint "$ENDPOINT" --project-id "$PROJECT_ID" >/dev/null
aw client --key "$APPWRITE_API_KEY" >/dev/null

log "Creating profiles.pinned_medals (string array, size 64, optional)"
run_ok databases create-string-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id profiles \
  --key pinned_medals \
  --size 64 \
  --required false \
  --array true

log "Waiting for attribute available…"
deadline=$((SECONDS + ATTR_WAIT_SECS))
while (( SECONDS < deadline )); do
  status="$(
    aw databases get-attribute \
      --database-id "$DATABASE_ID" \
      --collection-id profiles \
      --key pinned_medals \
      --json 2>/dev/null \
      | tr -d '\n' \
      | sed -n 's/.*"status"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' \
      || true
  )"
  if [[ "$status" == "available" ]]; then
    log "profiles.pinned_medals is available"
    exit 0
  fi
  if [[ "$status" == "failed" ]]; then
    die "Attribute profiles.pinned_medals failed"
  fi
  sleep 2
done
die "Timed out waiting for profiles.pinned_medals"
