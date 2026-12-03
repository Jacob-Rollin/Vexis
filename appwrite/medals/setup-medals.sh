#!/usr/bin/env bash
# Vexis — Medals & VX schema + optional seed (idempotent)
#
# Extends profiles with vx_score / sync_level / bio / pinned_medals, creates
# medals_catalog + user_medals, and optionally seeds the system Medals.
#
# Usage:
#   ./appwrite/medals/setup-medals.sh
#   ./appwrite/medals/setup-medals.sh --seed
#   APPWRITE_API_KEY=... ./appwrite/medals/setup-medals.sh --seed
#
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
SEED_JSON="${SCRIPT_DIR}/seed.json"

ENDPOINT="${APPWRITE_ENDPOINT:-https://nyc.cloud.appwrite.io/v1}"
PROJECT_ID="${APPWRITE_PROJECT_ID:-6b0cc6c7002339fafca8}"
DATABASE_ID="${APPWRITE_DATABASE_ID:-vexis}"
ATTR_WAIT_SECS="${APPWRITE_ATTR_WAIT_SECS:-90}"
DO_SEED=0

for arg in "$@"; do
  case "$arg" in
    --seed) DO_SEED=1 ;;
    -h|--help)
      sed -n '2,12p' "$0"
      exit 0
      ;;
  esac
done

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

configure_client() {
  log "Configuring CLI → $ENDPOINT project $PROJECT_ID"
  aw client --endpoint "$ENDPOINT" --project-id "$PROJECT_ID" >/dev/null
  if [[ -n "${APPWRITE_API_KEY:-}" ]]; then
    log "Using APPWRITE_API_KEY"
    aw client --key "$APPWRITE_API_KEY" >/dev/null
  else
    log "No APPWRITE_API_KEY — relying on appwrite login session"
  fi
  if ! aw databases list --json >/dev/null 2>&1; then
    die "Cannot reach project databases. Export APPWRITE_API_KEY or run appwrite login."
  fi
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

create_collection() {
  local id="$1"
  local name="$2"
  shift 2
  local perms=("$@")
  local args=(
    databases create-collection
    --database-id "$DATABASE_ID"
    --collection-id "$id"
    --name "$name"
    --document-security
    --enabled
  )
  local p
  for p in "${perms[@]}"; do
    args+=(--permissions "$p")
  done
  log "Collection $id"
  run_ok "${args[@]}"
}

str_attr() {
  local cid="$1" key="$2" size="$3"
  shift 3
  local args=(
    databases create-string-attribute
    --database-id "$DATABASE_ID"
    --collection-id "$cid"
    --key "$key"
    --size "$size"
  )
  local a
  for a in "$@"; do args+=("$a"); done
  run_ok "${args[@]}"
}

enum_attr() {
  local cid="$1" key="$2"
  shift 2
  local args=(
    databases create-enum-attribute
    --database-id "$DATABASE_ID"
    --collection-id "$cid"
    --key "$key"
  )
  local a
  for a in "$@"; do args+=("$a"); done
  run_ok "${args[@]}"
}

int_attr() {
  local cid="$1" key="$2"
  shift 2
  local args=(
    databases create-integer-attribute
    --database-id "$DATABASE_ID"
    --collection-id "$cid"
    --key "$key"
  )
  local a
  for a in "$@"; do args+=("$a"); done
  run_ok "${args[@]}"
}

bool_attr() {
  local cid="$1" key="$2"
  shift 2
  local args=(
    databases create-boolean-attribute
    --database-id "$DATABASE_ID"
    --collection-id "$cid"
    --key "$key"
  )
  local a
  for a in "$@"; do args+=("$a"); done
  run_ok "${args[@]}"
}

dt_attr() {
  local cid="$1" key="$2"
  shift 2
  local args=(
    databases create-datetime-attribute
    --database-id "$DATABASE_ID"
    --collection-id "$cid"
    --key "$key"
  )
  local a
  for a in "$@"; do args+=("$a"); done
  run_ok "${args[@]}"
}

mk_index() {
  local cid="$1" key="$2" type="$3"
  shift 3
  local args=(
    databases create-index
    --database-id "$DATABASE_ID"
    --collection-id "$cid"
    --key "$key"
    --type "$type"
  )
  local attr
  for attr in "$@"; do
    args+=(--attributes "$attr")
  done
  run_ok "${args[@]}"
}

extend_profiles() {
  log "Extending profiles with vx_score / sync_level / bio / pinned_medals / banner + flair"
  # CLI requires explicit --required true|false; defaults need optional attrs
  int_attr profiles vx_score --required false --min 0 --xdefault 0
  int_attr profiles sync_level --required false --min 1 --xdefault 1
  str_attr profiles bio 280 --required false
  # Array of Medal catalog ids (max 3 enforced in app) for public showcase
  str_attr profiles pinned_medals 64 --required false --array true
  str_attr profiles banner_theme 64 --required false --xdefault indigo-horizon
  str_attr profiles favorite_system 64 --required false
  # Boolean CLI --xdefault is true-only; omit default — clients treat missing as false.
  bool_attr profiles is_founder --required false
  str_attr profiles avatar_frame 64 --required false
  int_attr profiles play_streak_days --required false --min 0 --xdefault 0
  str_attr profiles last_active_date 16 --required false
  str_attr profiles signature_game_title 128 --required false
  str_attr profiles signature_game_cover 2048 --required false
  wait_attrs profiles vx_score sync_level bio pinned_medals banner_theme favorite_system is_founder avatar_frame play_streak_days last_active_date signature_game_title signature_game_cover
}

bootstrap_medals_catalog() {
  create_collection medals_catalog "Medals catalog" \
    'read("users")'

  enum_attr medals_catalog unlock_type \
    --elements system --elements game --required true
  str_attr medals_catalog game_id 36 --required false
  str_attr medals_catalog title 128 --required true
  str_attr medals_catalog description 512 --required true
  enum_attr medals_catalog tier \
    --elements standard --elements enhanced --elements elite --elements apex \
    --required true
  int_attr medals_catalog vx_value --required true --min 0
  str_attr medals_catalog icon_name 64 --required true
  bool_attr medals_catalog is_secret --required true

  wait_attrs medals_catalog \
    unlock_type game_id title description tier vx_value icon_name is_secret

  mk_index medals_catalog unlock_type_key key unlock_type
  mk_index medals_catalog tier_key key tier
  mk_index medals_catalog game_id_key key game_id
}

bootstrap_user_medals() {
  # Writes: Function API key only
  create_collection user_medals "User medals" \
    'read("users")'

  str_attr user_medals user_id 36 --required true
  str_attr user_medals medal_id 64 --required true
  dt_attr user_medals unlocked_at --required true
  str_attr user_medals award_key 128 --required false

  wait_attrs user_medals user_id medal_id unlocked_at award_key

  mk_index user_medals user_id_key key user_id
  mk_index user_medals medal_id_key key medal_id
  # award_key unique scopes weekly bounty re-awards (see add-retention-phase-a.sh).
  mk_index user_medals award_key_unique unique award_key
}

seed_catalog() {
  [[ -f "$SEED_JSON" ]] || die "Missing seed file: $SEED_JSON"
  command -v python3 >/dev/null 2>&1 || die "python3 required to seed"

  log "Seeding medals_catalog from $SEED_JSON"
  python3 - "$SEED_JSON" <<'PY' | while IFS=$'\t' read -r doc_id payload; do
import json, sys
path = sys.argv[1]
with open(path, encoding="utf-8") as f:
    rows = json.load(f)
for row in rows:
    doc_id = row["$id"]
    data = {k: v for k, v in row.items() if k != "$id"}
    # null game_id: omit so Appwrite optional stays empty
    if data.get("game_id") is None:
        data.pop("game_id", None)
    print(doc_id + "\t" + json.dumps(data, separators=(",", ":")))
PY
    log "Document medals_catalog/$doc_id"
    # shellcheck disable=SC2086
    set +e
    out="$(aw databases create-document \
      --database-id "$DATABASE_ID" \
      --collection-id medals_catalog \
      --document-id "$doc_id" \
      --data "$payload" \
      --permissions 'read("users")' 2>&1)"
    ec=$?
    set -e
    if [[ $ec -eq 0 ]]; then
      continue
    fi
    if printf '%s' "$out" | grep -qiE 'already exists|conflict|duplicate'; then
      warn "skip (exists): medals_catalog/$doc_id"
      continue
    fi
    printf '%s\n' "$out" >&2
    exit "$ec"
  done
}

main() {
  configure_client
  extend_profiles
  bootstrap_medals_catalog
  bootstrap_user_medals
  if [[ "$DO_SEED" -eq 1 ]]; then
    seed_catalog
  else
    log "Schema ready. Re-run with --seed to insert 16 system Medals."
  fi
  log "Done. Deploy awardMedal from appwrite/functions/award-medal/"
  log "Docs: $REPO_ROOT/docs/appwrite-medals.md"
}

main
