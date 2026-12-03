#!/usr/bin/env bash
# Vexis — Phase A retention attrs:
#   profiles.avatar_frame / play_streak_days / last_active_date /
#   signature_game_title / signature_game_cover
#   user_medals.award_key (+ unique index; drop legacy user+medal unique)
#
# Idempotent. API key via env — never argv.
#
#   export APPWRITE_API_KEY='…'   # databases.write
#   ./appwrite/medals/add-retention-phase-a.sh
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

wait_attr() {
  local collection="$1"
  local key="$2"
  local deadline=$((SECONDS + ATTR_WAIT_SECS))
  while (( SECONDS < deadline )); do
    status="$(
      aw databases get-attribute \
        --database-id "$DATABASE_ID" \
        --collection-id "$collection" \
        --key "$key" \
        --json 2>/dev/null \
        | tr -d '\n' \
        | sed -n 's/.*"status"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' \
        || true
    )"
    if [[ "$status" == "available" ]]; then
      log "$collection.$key is available"
      return 0
    fi
    if [[ "$status" == "failed" ]]; then
      die "Attribute $collection.$key failed"
    fi
    sleep 2
  done
  die "Timed out waiting for $collection.$key"
}

[[ -n "${APPWRITE_API_KEY:-}" ]] || die "Set APPWRITE_API_KEY in the environment (do not put it on argv)."

log "Configuring CLI → $ENDPOINT project $PROJECT_ID"
aw client --endpoint "$ENDPOINT" --project-id "$PROJECT_ID" >/dev/null
aw client --key "$APPWRITE_API_KEY" >/dev/null

log "Creating profiles.avatar_frame (string, optional)"
run_ok databases create-string-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id profiles \
  --key avatar_frame \
  --size 64 \
  --required false

log "Creating profiles.play_streak_days (integer, optional default 0)"
run_ok databases create-integer-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id profiles \
  --key play_streak_days \
  --required false \
  --min 0 \
  --xdefault 0

log "Creating profiles.last_active_date (string YYYY-MM-DD, optional)"
run_ok databases create-string-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id profiles \
  --key last_active_date \
  --size 16 \
  --required false

log "Creating profiles.signature_game_title (string, optional)"
run_ok databases create-string-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id profiles \
  --key signature_game_title \
  --size 128 \
  --required false

log "Creating profiles.signature_game_cover (string URL/path, optional)"
run_ok databases create-string-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id profiles \
  --key signature_game_cover \
  --size 2048 \
  --required false

wait_attr profiles avatar_frame
wait_attr profiles play_streak_days
wait_attr profiles last_active_date
wait_attr profiles signature_game_title
wait_attr profiles signature_game_cover

log "Creating user_medals.award_key (string, optional — weekly bounty idempotency)"
run_ok databases create-string-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id user_medals \
  --key award_key \
  --size 128 \
  --required false

wait_attr user_medals award_key

log "Dropping legacy unique index user_medal_unique (user_id + medal_id) if present"
run_ok databases delete-index \
  --database-id "$DATABASE_ID" \
  --collection-id user_medals \
  --key user_medal_unique || true

log "Creating unique index award_key_unique on user_medals.award_key"
run_ok databases create-index \
  --database-id "$DATABASE_ID" \
  --collection-id user_medals \
  --key award_key_unique \
  --type unique \
  --attributes award_key

log "Done. Re-seed bounty medals: ./appwrite/medals/setup-medals.sh --seed"
log "Redeploy Function awardMedal after this migrate."
