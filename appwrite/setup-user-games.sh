#!/usr/bin/env bash
# Vexis — create `user_games` (favorites + last played for web profile).
#
# Idempotent. API key via env — never argv.
#
#   export APPWRITE_API_KEY='…'   # databases.write
#   ./appwrite/setup-user-games.sh
#
# Attributes: user_id, game_id (games_library $id or loc_*), ra_game_id,
# favorite, last_played_at, play_seconds, plus denormalized title /
# console_system / cover_art_url / banner_art_url (also in
# setup-user-games-metadata.sh for existing Cloud).
#
set -euo pipefail

ENDPOINT="${APPWRITE_ENDPOINT:-https://nyc.cloud.appwrite.io/v1}"
PROJECT_ID="${APPWRITE_PROJECT_ID:-6b0cc6c7002339fafca8}"
DATABASE_ID="${APPWRITE_DATABASE_ID:-vexis}"
ATTR_WAIT_SECS="${APPWRITE_ATTR_WAIT_SECS:-90}"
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

log "Collection $COLLECTION_ID"
run_ok databases create-collection \
  --database-id "$DATABASE_ID" \
  --collection-id "$COLLECTION_ID" \
  --name "User games" \
  --document-security \
  --enabled \
  --permissions 'create("users")' \
  --permissions 'read("users")' \
  --permissions 'update("users")' \
  --permissions 'delete("users")'

log "Attributes"
run_ok databases create-string-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id "$COLLECTION_ID" \
  --key user_id \
  --size 36 \
  --required true

run_ok databases create-string-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id "$COLLECTION_ID" \
  --key game_id \
  --size 36 \
  --required true

run_ok databases create-integer-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id "$COLLECTION_ID" \
  --key ra_game_id \
  --required false

# Boolean CLI --xdefault is true-only; keep required, app sends false/true
run_ok databases create-boolean-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id "$COLLECTION_ID" \
  --key favorite \
  --required true

run_ok databases create-datetime-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id "$COLLECTION_ID" \
  --key last_played_at \
  --required false

run_ok databases create-integer-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id "$COLLECTION_ID" \
  --key play_seconds \
  --required false \
  --min 0 \
  --xdefault 0

run_ok databases create-string-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id "$COLLECTION_ID" \
  --key title \
  --size 256 \
  --required false

run_ok databases create-string-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id "$COLLECTION_ID" \
  --key console_system \
  --size 64 \
  --required false

run_ok databases create-string-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id "$COLLECTION_ID" \
  --key cover_art_url \
  --size 2048 \
  --required false

run_ok databases create-string-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id "$COLLECTION_ID" \
  --key banner_art_url \
  --size 2048 \
  --required false

wait_attrs "$COLLECTION_ID" \
  user_id game_id ra_game_id favorite last_played_at play_seconds \
  title console_system cover_art_url banner_art_url

log "Indexes"
run_ok databases create-index \
  --database-id "$DATABASE_ID" \
  --collection-id "$COLLECTION_ID" \
  --key user_id_key \
  --type key \
  --attributes user_id

run_ok databases create-index \
  --database-id "$DATABASE_ID" \
  --collection-id "$COLLECTION_ID" \
  --key game_id_key \
  --type key \
  --attributes game_id

run_ok databases create-index \
  --database-id "$DATABASE_ID" \
  --collection-id "$COLLECTION_ID" \
  --key favorite_key \
  --type key \
  --attributes favorite

run_ok databases create-index \
  --database-id "$DATABASE_ID" \
  --collection-id "$COLLECTION_ID" \
  --key last_played_at_key \
  --type key \
  --attributes last_played_at

run_ok databases create-index \
  --database-id "$DATABASE_ID" \
  --collection-id "$COLLECTION_ID" \
  --key user_game_unique \
  --type unique \
  --attributes user_id \
  --attributes game_id

log "Done. Collection $COLLECTION_ID is ready."
