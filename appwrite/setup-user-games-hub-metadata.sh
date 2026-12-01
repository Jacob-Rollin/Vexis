#!/usr/bin/env bash
# Vexis — additive attrs on `user_games` for Game Details hub + cover override.
#
# Idempotent. API key via env — never argv.
#
#   export APPWRITE_API_KEY='…'   # databases.write
#   ./appwrite/setup-user-games-hub-metadata.sh
#
# Adds:
#   custom_cover_override (bool) — manual Change Cover; auto-scrape must not replace
#   developer, publisher, genre, year, description — denormalized hub metadata
#   screenshot_urls (string[], optional) — public screenshot URLs for cinematic hub
#
set -euo pipefail

ENDPOINT="${APPWRITE_ENDPOINT:-https://nyc.cloud.appwrite.io/v1}"
PROJECT_ID="${APPWRITE_PROJECT_ID:-6b0cc6c7002339fafca8}"
DATABASE_ID="${APPWRITE_DATABASE_ID:-vexis}"
ATTR_WAIT_SECS="${APPWRITE_ATTR_WAIT_SECS:-120}"
COLLECTION_ID="user_games"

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

wait_attrs() {
  local collection_id="$1"
  shift
  local keys=("$@")
  local deadline=$((SECONDS + ATTR_WAIT_SECS))
  local key status pending

  log "Waiting for attributes on $collection_id: ${keys[*]}"
  while (( SECONDS < deadline )); do
    pending=0
    for key in "${keys[@]}"; do
      status="$(
        aw databases get-attribute \
          --database-id "$DATABASE_ID" \
          --collection-id "$collection_id" \
          --key "$key" \
          --json 2>/dev/null \
          | tr -d '\n' \
          | sed -n 's/.*"status"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' \
          || true
      )"
      if [[ "$status" == "available" ]]; then
        continue
      fi
      if [[ "$status" == "failed" ]]; then
        die "Attribute $collection_id.$key failed"
      fi
      pending=1
    done
    if [[ $pending -eq 0 ]]; then
      return 0
    fi
    sleep 2
  done
  die "Timed out waiting for attributes on $collection_id"
}

[[ -n "${APPWRITE_API_KEY:-}" ]] || die "Set APPWRITE_API_KEY in the environment (do not put it on argv)."

log "Configuring CLI → $ENDPOINT project $PROJECT_ID"
aw client --endpoint "$ENDPOINT" --project-id "$PROJECT_ID" >/dev/null
aw client --key "$APPWRITE_API_KEY" >/dev/null

log "Additive hub metadata attributes on $COLLECTION_ID"

run_ok databases create-boolean-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id "$COLLECTION_ID" \
  --key custom_cover_override \
  --required false \
  --xdefault false

run_ok databases create-string-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id "$COLLECTION_ID" \
  --key developer \
  --size 128 \
  --required false

run_ok databases create-string-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id "$COLLECTION_ID" \
  --key publisher \
  --size 128 \
  --required false

run_ok databases create-string-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id "$COLLECTION_ID" \
  --key genre \
  --size 128 \
  --required false

run_ok databases create-string-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id "$COLLECTION_ID" \
  --key year \
  --size 16 \
  --required false

run_ok databases create-string-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id "$COLLECTION_ID" \
  --key description \
  --size 4096 \
  --required false

run_ok databases create-string-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id "$COLLECTION_ID" \
  --key screenshot_urls \
  --size 2048 \
  --required false \
  --array true

wait_attrs "$COLLECTION_ID" \
  custom_cover_override developer publisher genre year description screenshot_urls

log "Done. $COLLECTION_ID hub metadata attributes ready."
