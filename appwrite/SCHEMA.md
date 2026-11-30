# Vexis — Appwrite schema (Phase 1)

Active backend for **Vexis**. Jacob setup: project store `docs/vexis-appwrite-setup.md`.  
**One-shot create:** `./appwrite/bootstrap.sh` (Appwrite CLI) — creates everything below.

| | |
|--|--|
| **Cloud project** | Vexis |
| **Project ID** | `6b0cc6c7002339fafca8` |
| **Endpoint** | `https://nyc.cloud.appwrite.io/v1` |
| **Database ID** | `vexis` |
| **Auth** | Email/password (console — not created by bootstrap) |
| **Storage bucket** | `avatars` |
| **Bootstrap** | `appwrite/bootstrap.sh` |

**Legal:** `games_library` and Storage hold metadata / avatars only — never ROMs, ISOs, or BIOS.

Supabase SQL under `supabase/archived/` is **deprecated** and must not be applied.

### Appwrite attribute rules (bootstrap)

- Collection IDs equal the names below.
- **Document security** is enabled on every collection.
- Enum attributes are used for `status` / `join_method` (and friendship `status`).
- Appwrite **forbids `--xdefault` on required attributes**. Fields that need a default are created **optional + default** (e.g. `profiles.status` → `offline`), or **required without default** when the app always sends a value (e.g. booleans — CLI `--xdefault` is true-only).
- `profiles.ra_api_key` is created with **encryption** (not queryable; owner/server only).

---

## Collections

### `profiles`

| Attribute | Type | Required | Default / notes |
|-----------|------|----------|-----------------|
| `user_id` | string(36) | yes | Auth user `$id` |
| `username` | string(32) | yes | unique; 3–32 `[a-zA-Z0-9_]` (enforce in app) |
| `display_name` | string(64) | no | |
| `avatar_url` | string(2048) | no | |
| `status` | enum | no* | `online` \| `in_game` \| `offline` — default `offline` |
| `current_game_title` | string(128) | no | |
| `current_console` | string(64) | no | |
| `ra_username` | string(64) | no | |
| `ra_api_key` | string(128) | no | encrypted; owner / server only |
| `is_pro` | boolean | yes | app sends `false` if unset |

\*optional so Appwrite can store default `offline`.

Indexes: unique `username`, unique `user_id`, key `status`.

Collection perms (dogfood): `create/read/update/delete("users")` + document security.

### `friendships`

| Attribute | Type | Required | Notes |
|-----------|------|----------|-------|
| `requester_id` | string(36) | yes | |
| `addressee_id` | string(36) | yes | |
| `status` | enum | yes | `pending` \| `accepted` \| `blocked` |

Indexes: `requester_id`, `addressee_id`, `status`, key `(requester_id, addressee_id)`.

### `games_library`

| Attribute | Type | Required | Notes |
|-----------|------|----------|-------|
| `title` | string(256) | yes | metadata only |
| `console_system` | string(64) | yes | |
| `cover_art_url` | string(2048) | no | |
| `ra_game_id` | integer | no | |

Indexes: `console_system`, `title`, `ra_game_id`.  
Collection perms: `read("users")` only — writes via API key / admin.

### `user_trophies`

| Attribute | Type | Required | Notes |
|-----------|------|----------|-------|
| `user_id` | string(36) | yes | |
| `game_id` | string(36) | no | |
| `ra_achievement_id` | integer | no | |
| `title` | string(256) | yes | |
| `description` | string(1024) | no | |
| `badge_url` | string(2048) | no | |
| `points` | integer | no* | default `0`, min `0` |
| `unlocked_at` | datetime | no | |
| `is_hardcore` | boolean | yes | app sends `false` if unset |

Indexes: `user_id`, `game_id`, key `(user_id, ra_achievement_id)`.

### `game_sessions`

| Attribute | Type | Required | Notes |
|-----------|------|----------|-------|
| `host_id` | string(36) | yes | |
| `game_id` | string(36) | no | |
| `title` | string(128) | yes | |
| `join_method` | enum | no* | `webrtc_stream` \| `parsec` \| `retroarch_netplay` — default `webrtc_stream` |
| `is_active` | boolean | yes | app sends `true` for new lobbies |
| `max_players` | integer | no* | default `2`, min `2`, max `16` |

Indexes: `host_id`, `is_active`. Voice = WebRTC later, not Appwrite.

### `messages`

| Attribute | Type | Required | Notes |
|-----------|------|----------|-------|
| `sender_id` | string(36) | yes | |
| `receiver_id` | string(36) | no | DM |
| `session_id` | string(36) | no | lobby |
| `session_invite_id` | string(36) | no | party invite |
| `body` | string(4096) | yes | |

Indexes: `sender_id`, `receiver_id`, `session_id`.  
App rule: `receiver_id` **or** `session_id` required.

---

## Storage

| | |
|--|--|
| Bucket ID | `avatars` |
| File security | on |
| Max size | 5 MiB (bootstrap default) |
| Extensions | `png`, `jpg`, `jpeg`, `webp` |
| Perms | `create/read/update/delete("users")` + file security |

---

## Feature map

| Feature | Resource |
|---------|----------|
| Accounts | Auth email |
| Profile picture | Storage `avatars` + `profiles.avatar_url` |
| Friends | `friendships` |
| DMs / invites | `messages` |
| Trophies | `user_trophies` |
| Games metadata | `games_library` |
| Settings | `profiles` |
| Party stubs | `game_sessions` |
| Voice / stream | WebRTC (Phase 4) |

---

## Client constants

See `packages/shared/src/appwrite/constants.ts` and `collections.ts`. Env:

- `NEXT_PUBLIC_APPWRITE_ENDPOINT` / `VITE_APPWRITE_ENDPOINT`
- `NEXT_PUBLIC_APPWRITE_PROJECT_ID` / `VITE_APPWRITE_PROJECT_ID`
- `NEXT_PUBLIC_APPWRITE_DATABASE_ID` / `VITE_APPWRITE_DATABASE_ID`
- `APPWRITE_API_KEY` — server / bootstrap only; never ship to clients
