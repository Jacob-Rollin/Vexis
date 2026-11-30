#!/usr/bin/env bash
# Vexis — one-shot Appwrite Cloud schema bootstrap (matches SCHEMA.md)
#
# Creates database `vexis`, six collections + attributes/indexes, and `avatars` bucket.
# Idempotent: existing resources are skipped (warnings only).
#
# Prereqs (pick one auth path):
#   A) Interactive:  appwrite login   then run this script
#   B) API key:      export APPWRITE_API_KEY=...   (never commit)
#
# Usage (from repo root or this directory):
#   ./appwrite/bootstrap.sh
#   APPWRITE_API_KEY=... ./appwrite/bootstrap.sh
#
set -euo pipefail

ENDPOINT="${APPWRITE_ENDPOINT:-https://nyc.cloud.appwrite.io/v1}"
PROJECT_ID="${APPWRITE_PROJECT_ID:-6b0cc6c7002339fafca8}"
DATABASE_ID="${APPWRITE_DATABASE_ID:-vexis}"
DATABASE_NAME="${APPWRITE_DATABASE_NAME:-Vexis}"
BUCKET_ID="${APPWRITE_BUCKET_AVATARS:-avatars}"
# Max avatar size: 5 MiB
AVATAR_MAX_BYTES="${APPWRITE_AVATAR_MAX_BYTES:-5242880}"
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
    # Prefer pinned CLI matching SCHEMA docs
    echo "npx --yes appwrite-cli@28.18.0"
    return
  fi
  die "Appwrite CLI not found. Install: npm i -g appwrite-cli   (or brew install appwrite)"
}

AW="$(find_cli)"
# shellcheck disable=SC2086
aw() { $AW "$@"; }

# Run a mutating CLI command; treat "already exists" as success.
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
    log "Using APPWRITE_API_KEY from environment"
    aw client --key "$APPWRITE_API_KEY" >/dev/null
  else
    log "No APPWRITE_API_KEY — relying on appwrite login session"
  fi

  # Sanity: list databases (fails if not authenticated / wrong project)
  if ! aw databases list --json >/dev/null 2>&1; then
    die "Cannot reach project databases. Run: appwrite login
Then: appwrite client --endpoint $ENDPOINT --project-id $PROJECT_ID
Or export APPWRITE_API_KEY with databases + storage write scopes."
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
        die "Attribute $collection_id.$key failed to create"
      fi
      pending=1
    done
    if [[ $pending -eq 0 ]]; then
      return 0
    fi
    sleep 2
  done
  die "Timed out waiting for attributes on $collection_id (waited ${ATTR_WAIT_SECS}s)"
}

create_database() {
  log "Database $DATABASE_ID"
  run_ok databases create --database-id "$DATABASE_ID" --name "$DATABASE_NAME" --enabled
}

# Collection-level perms for ~20-user dogfood + document security.
# Tighten further in console if needed; document-level perms still apply when enabled.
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
  for a in "$@"; do
    args+=("$a")
  done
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
  for a in "$@"; do
    args+=("$a")
  done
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
  for a in "$@"; do
    args+=("$a")
  done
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
  for a in "$@"; do
    args+=("$a")
  done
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
  for a in "$@"; do
    args+=("$a")
  done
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

bootstrap_profiles() {
  create_collection profiles Profiles \
    'create("users")' 'read("users")' 'update("users")' 'delete("users")'

  str_attr profiles user_id 36 --required
  str_attr profiles username 32 --required
  str_attr profiles display_name 64
  str_attr profiles avatar_url 2048
  # Appwrite: default requires non-required attribute
  enum_attr profiles status \
    --elements online --elements in_game --elements offline \
    --xdefault offline
  str_attr profiles current_game_title 128
  str_attr profiles current_console 64
  str_attr profiles ra_username 64
  str_attr profiles ra_api_key 128 --encrypt
  # Boolean CLI --xdefault is true-only; keep required, app sends false
  bool_attr profiles is_pro --required

  wait_attrs profiles \
    user_id username display_name avatar_url status \
    current_game_title current_console ra_username ra_api_key is_pro

  mk_index profiles username_unique unique username
  mk_index profiles user_id_unique unique user_id
  mk_index profiles status_key key status
}

bootstrap_friendships() {
  create_collection friendships Friendships \
    'create("users")' 'read("users")' 'update("users")' 'delete("users")'

  str_attr friendships requester_id 36 --required
  str_attr friendships addressee_id 36 --required
  enum_attr friendships status \
    --elements pending --elements accepted --elements blocked \
    --required

  wait_attrs friendships requester_id addressee_id status

  mk_index friendships requester_id_key key requester_id
  mk_index friendships addressee_id_key key addressee_id
  mk_index friendships status_key key status
  mk_index friendships pair_key key requester_id addressee_id
}

bootstrap_games_library() {
  # Writes: API key / admin only — no create/update/delete for users
  create_collection games_library "Games library" \
    'read("users")'

  str_attr games_library title 256 --required
  str_attr games_library console_system 64 --required
  str_attr games_library cover_art_url 2048
  int_attr games_library ra_game_id

  wait_attrs games_library title console_system cover_art_url ra_game_id

  mk_index games_library console_system_key key console_system
  mk_index games_library title_key key title
  mk_index games_library ra_game_id_key key ra_game_id
}

bootstrap_user_games() {
  create_collection user_games "User games" \
    'create("users")' 'read("users")' 'update("users")' 'delete("users")'

  str_attr user_games user_id 36 --required
  str_attr user_games game_id 36 --required
  int_attr user_games ra_game_id
  bool_attr user_games favorite --required
  dt_attr user_games last_played_at
  int_attr user_games play_seconds --min 0 --xdefault 0
  str_attr user_games title 256
  str_attr user_games console_system 64
  str_attr user_games cover_art_url 2048
  str_attr user_games banner_art_url 2048

  wait_attrs user_games \
    user_id game_id ra_game_id favorite last_played_at play_seconds \
    title console_system cover_art_url banner_art_url

  mk_index user_games user_id_key key user_id
  mk_index user_games game_id_key key game_id
  mk_index user_games favorite_key key favorite
  mk_index user_games last_played_at_key key last_played_at
  mk_index user_games user_game_unique unique user_id game_id
}

bootstrap_user_trophies() {
  create_collection user_trophies "User trophies" \
    'create("users")' 'read("users")' 'update("users")' 'delete("users")'

  str_attr user_trophies user_id 36 --required
  str_attr user_trophies game_id 36
  int_attr user_trophies ra_achievement_id
  str_attr user_trophies title 256 --required
  str_attr user_trophies description 1024
  str_attr user_trophies badge_url 2048
  int_attr user_trophies points --min 0 --xdefault 0
  dt_attr user_trophies unlocked_at
  bool_attr user_trophies is_hardcore --required

  wait_attrs user_trophies \
    user_id game_id ra_achievement_id title description \
    badge_url points unlocked_at is_hardcore

  mk_index user_trophies user_id_key key user_id
  mk_index user_trophies game_id_key key game_id
  mk_index user_trophies user_ra_key key user_id ra_achievement_id
}

bootstrap_game_sessions() {
  create_collection game_sessions "Game sessions" \
    'create("users")' 'read("users")' 'update("users")' 'delete("users")'

  str_attr game_sessions host_id 36 --required
  str_attr game_sessions game_id 36
  str_attr game_sessions title 128 --required
  enum_attr game_sessions join_method \
    --elements webrtc_stream --elements parsec --elements retroarch_netplay \
    --xdefault webrtc_stream
  # CLI boolean --xdefault cannot express false; use required + app default true
  bool_attr game_sessions is_active --required
  int_attr game_sessions max_players --min 2 --max 16 --xdefault 2

  enum_attr game_sessions netplay_mode \
    --elements host --elements relay --xdefault relay
  str_attr game_sessions netplay_nick 32
  str_attr game_sessions netplay_password 64
  int_attr game_sessions netplay_port --min 1 --max 65535 --xdefault 55435
  str_attr game_sessions host_address 256
  str_attr game_sessions relay_server 64
  str_attr game_sessions core_name 128
  str_attr game_sessions rom_crc 16
  str_attr game_sessions rom_sha1 64
  str_attr game_sessions rom_filename 256
  str_attr game_sessions console_system 64

  wait_attrs game_sessions \
    host_id game_id title join_method is_active max_players \
    netplay_mode netplay_nick netplay_password netplay_port \
    host_address relay_server core_name rom_crc rom_sha1 \
    rom_filename console_system

  mk_index game_sessions host_id_key key host_id
  mk_index game_sessions is_active_key key is_active
}

bootstrap_session_invites() {
  create_collection session_invites "Session invites" \
    'create("users")' 'read("users")' 'update("users")' 'delete("users")'

  str_attr session_invites session_id 36 --required
  str_attr session_invites host_id 36 --required
  str_attr session_invites invitee_id 36 --required
  # Required without default — app always sends status on create.
  enum_attr session_invites status \
    --elements pending --elements accepted --elements declined \
    --elements expired --elements cancelled --required
  str_attr session_invites message_id 36
  str_attr session_invites body 512

  wait_attrs session_invites \
    session_id host_id invitee_id status message_id body

  mk_index session_invites invitee_status key invitee_id status
  mk_index session_invites session_id_key key session_id
  mk_index session_invites host_id_key key host_id
}

bootstrap_messages() {
  create_collection messages Messages \
    'create("users")' 'read("users")' 'update("users")' 'delete("users")'

  str_attr messages sender_id 36 --required
  str_attr messages receiver_id 36
  str_attr messages session_id 36
  str_attr messages session_invite_id 36
  str_attr messages body 4096 --required

  wait_attrs messages \
    sender_id receiver_id session_id session_invite_id body

  mk_index messages sender_id_key key sender_id
  mk_index messages receiver_id_key key receiver_id
  mk_index messages session_id_key key session_id
  mk_index messages session_invite_id_key key session_invite_id
}

bootstrap_avatars_bucket() {
  log "Storage bucket $BUCKET_ID"
  run_ok storage create-bucket \
    --bucket-id "$BUCKET_ID" \
    --name Avatars \
    --file-security \
    --enabled \
    --maximum-file-size "$AVATAR_MAX_BYTES" \
    --allowed-file-extensions png \
    --allowed-file-extensions jpg \
    --allowed-file-extensions jpeg \
    --allowed-file-extensions webp \
    --compression none \
    --encryption \
    --antivirus \
    --permissions 'create("users")' \
    --permissions 'read("any")' \
    --permissions 'read("users")' \
    --permissions 'update("users")' \
    --permissions 'delete("users")'
}

main() {
  log "Vexis Appwrite bootstrap"
  log "CLI: $AW"
  configure_client
  create_database
  bootstrap_profiles
  bootstrap_friendships
  bootstrap_games_library
  bootstrap_user_games
  bootstrap_user_trophies
  bootstrap_game_sessions
  bootstrap_session_invites
  bootstrap_messages
  bootstrap_avatars_bucket
  log "Done."
  log "Next: enable Auth email/password + localhost platform in the console (see docs/vexis-appwrite-setup.md)."
  log "Additive Cloud: ./appwrite/setup-user-games.sh (favorites / last played)."
  log "Env: NEXT_PUBLIC_APPWRITE_DATABASE_ID=$DATABASE_ID (already in .env.example)."
}

main "$@"
