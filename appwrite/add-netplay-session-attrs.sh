#!/usr/bin/env bash
# Vexis — additive netplay attrs on game_sessions + session_invites collection.
#
# Idempotent. Safe to re-run against an existing Cloud project.
#
# Usage (API key via env — never pass on argv):
#   export APPWRITE_API_KEY='…'   # databases.write
#   ./appwrite/add-netplay-session-attrs.sh
#
# Or load from gitignored file:
#   set -a; source .appwrite/env; set +a
#   ./appwrite/add-netplay-session-attrs.sh
#
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
ENDPOINT="${APPWRITE_ENDPOINT:-https://nyc.cloud.appwrite.io/v1}"
PROJECT_ID="${APPWRITE_PROJECT_ID:-6b0cc6c7002339fafca8}"
DATABASE_ID="${APPWRITE_DATABASE_ID:-vexis}"
ATTR_WAIT_SECS="${APPWRITE_ATTR_WAIT_SECS:-120}"

# Optional: load key from gitignored file without echoing it.
if [[ -z "${APPWRITE_API_KEY:-}" && -f "$REPO_ROOT/.appwrite/api.key" ]]; then
  APPWRITE_API_KEY="$(tr -d '\n\r' < "$REPO_ROOT/.appwrite/api.key")"
  export APPWRITE_API_KEY
fi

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

[[ -n "${APPWRITE_API_KEY:-}" ]] || die "Set APPWRITE_API_KEY (or place it in .appwrite/api.key)."

log "Configuring CLI → $ENDPOINT project $PROJECT_ID"
aw client --endpoint "$ENDPOINT" --project-id "$PROJECT_ID" >/dev/null
aw client --key "$APPWRITE_API_KEY" >/dev/null

# ── game_sessions netplay join payload ──────────────────────────────────────
log "Adding netplay attributes to game_sessions"

run_ok databases create-enum-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id game_sessions \
  --key netplay_mode \
  --elements host \
  --elements relay \
  --required false \
  --xdefault relay

run_ok databases create-string-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id game_sessions \
  --key netplay_nick \
  --size 32 \
  --required false

run_ok databases create-string-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id game_sessions \
  --key netplay_password \
  --size 64 \
  --required false

run_ok databases create-integer-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id game_sessions \
  --key netplay_port \
  --required false \
  --min 1 \
  --max 65535 \
  --xdefault 55435

run_ok databases create-string-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id game_sessions \
  --key host_address \
  --size 256 \
  --required false

run_ok databases create-string-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id game_sessions \
  --key relay_server \
  --size 64 \
  --required false

run_ok databases create-string-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id game_sessions \
  --key core_name \
  --size 128 \
  --required false

run_ok databases create-string-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id game_sessions \
  --key rom_crc \
  --size 16 \
  --required false

run_ok databases create-string-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id game_sessions \
  --key rom_sha1 \
  --size 64 \
  --required false

run_ok databases create-string-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id game_sessions \
  --key rom_filename \
  --size 256 \
  --required false

run_ok databases create-string-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id game_sessions \
  --key console_system \
  --size 64 \
  --required false

wait_attrs game_sessions \
  netplay_mode netplay_nick netplay_password netplay_port \
  host_address relay_server core_name rom_crc rom_sha1 \
  rom_filename console_system

# ── session_invites ─────────────────────────────────────────────────────────
log "Creating session_invites collection"

run_ok databases create-collection \
  --database-id "$DATABASE_ID" \
  --collection-id session_invites \
  --name "Session invites" \
  --document-security \
  --enabled \
  --permissions 'create("users")' \
  --permissions 'read("users")' \
  --permissions 'update("users")' \
  --permissions 'delete("users")'

run_ok databases create-string-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id session_invites \
  --key session_id \
  --size 36 \
  --required true

run_ok databases create-string-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id session_invites \
  --key host_id \
  --size 36 \
  --required true

run_ok databases create-string-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id session_invites \
  --key invitee_id \
  --size 36 \
  --required true

# Required without default — app always sends status on create.
run_ok databases create-enum-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id session_invites \
  --key status \
  --elements pending \
  --elements accepted \
  --elements declined \
  --elements expired \
  --elements cancelled \
  --required true

run_ok databases create-string-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id session_invites \
  --key message_id \
  --size 36 \
  --required false

run_ok databases create-string-attribute \
  --database-id "$DATABASE_ID" \
  --collection-id session_invites \
  --key body \
  --size 512 \
  --required false

wait_attrs session_invites \
  session_id host_id invitee_id status message_id body

run_ok databases create-index \
  --database-id "$DATABASE_ID" \
  --collection-id session_invites \
  --key invitee_status \
  --type key \
  --attributes invitee_id \
  --attributes status

run_ok databases create-index \
  --database-id "$DATABASE_ID" \
  --collection-id session_invites \
  --key session_id_key \
  --type key \
  --attributes session_id

run_ok databases create-index \
  --database-id "$DATABASE_ID" \
  --collection-id session_invites \
  --key host_id_key \
  --type key \
  --attributes host_id

# messages: index session_invite_id for inbox filters
run_ok databases create-index \
  --database-id "$DATABASE_ID" \
  --collection-id messages \
  --key session_invite_id_key \
  --type key \
  --attributes session_invite_id

log "Netplay schema update complete."
