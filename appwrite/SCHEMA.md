# Vexis — Appwrite schema (Phase 1)

Active backend for **Vexis**. Console walkthrough for Jacob: project store `docs/vexis-appwrite-setup.md`.

| | |
|--|--|
| **Cloud project** | Vexis |
| **Project ID** | `6b0cc6c7002339fafca8` |
| **Endpoint** | `https://nyc.cloud.appwrite.io/v1` |
| **Database ID (recommended)** | `vexis` |
| **Auth** | Email/password |
| **Storage bucket** | `avatars` |

**Legal:** `games_library` and Storage hold metadata / avatars only — never ROMs, ISOs, or BIOS.

Supabase SQL under `supabase/archived/` is **deprecated** and must not be applied.

---

## Collections

Use collection IDs equal to the names below when creating resources in the console.

### `profiles`

| Attribute | Type | Required | Notes |
|-----------|------|----------|-------|
| `user_id` | string(36) | yes | Auth user `$id` |
| `username` | string(32) | yes | unique; 3–32 `[a-zA-Z0-9_]` |
| `display_name` | string(64) | no | |
| `avatar_url` | string(2048) | no | |
| `status` | string(16) | yes | `online` \| `in_game` \| `offline` |
| `current_game_title` | string(128) | no | |
| `current_console` | string(64) | no | |
| `ra_username` | string(64) | no | |
| `ra_api_key` | string(128) | no | owner / server only |
| `is_pro` | boolean | yes | default `false` |

Indexes: unique `username`, unique `user_id`, key `status`.

### `friendships`

| Attribute | Type | Required | Notes |
|-----------|------|----------|-------|
| `requester_id` | string(36) | yes | |
| `addressee_id` | string(36) | yes | |
| `status` | string(16) | yes | `pending` \| `accepted` \| `blocked` |

Indexes: `requester_id`, `addressee_id`, `status`.

### `games_library`

| Attribute | Type | Required | Notes |
|-----------|------|----------|-------|
| `title` | string(256) | yes | metadata only |
| `console_system` | string(64) | yes | |
| `cover_art_url` | string(2048) | no | |
| `ra_game_id` | integer | no | |

Indexes: `console_system`, `title`, `ra_game_id`. Writes: API key / admin only.

### `user_trophies`

| Attribute | Type | Required | Notes |
|-----------|------|----------|-------|
| `user_id` | string(36) | yes | |
| `game_id` | string(36) | no | |
| `ra_achievement_id` | integer | no | |
| `title` | string(256) | yes | |
| `description` | string(1024) | no | |
| `badge_url` | string(2048) | no | |
| `points` | integer | yes | default `0` |
| `unlocked_at` | datetime | no | |
| `is_hardcore` | boolean | yes | default `false` |

Indexes: `user_id`, `game_id`, `(user_id, ra_achievement_id)`.

### `game_sessions`

| Attribute | Type | Required | Notes |
|-----------|------|----------|-------|
| `host_id` | string(36) | yes | |
| `game_id` | string(36) | no | |
| `title` | string(128) | yes | |
| `join_method` | string(32) | yes | `webrtc_stream` \| `parsec` \| `retroarch_netplay` |
| `is_active` | boolean | yes | default `true` |
| `max_players` | integer | yes | 2–16 |

Indexes: `host_id`, `is_active`. Voice = WebRTC later, not Appwrite.

### `messages`

| Attribute | Type | Required | Notes |
|-----------|------|----------|-------|
| `sender_id` | string(36) | yes | |
| `receiver_id` | string(36) | no | DM |
| `session_id` | string(36) | no | lobby |
| `session_invite_id` | string(36) | no | party invite |
| `body` | string(4096) | yes | |

Indexes: `sender_id`, `receiver_id`, `session_id`. App rule: `receiver_id` **or** `session_id` required.

---

## Storage

- Bucket ID: `avatars`
- Images only; file security on; ~2–5 MB cap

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

See `packages/shared/src/appwrite/constants.ts` and `collections.ts` for IDs used by stubs. Env:

- `NEXT_PUBLIC_APPWRITE_ENDPOINT` / `VITE_APPWRITE_ENDPOINT`
- `NEXT_PUBLIC_APPWRITE_PROJECT_ID` / `VITE_APPWRITE_PROJECT_ID`
- `NEXT_PUBLIC_APPWRITE_DATABASE_ID` / `VITE_APPWRITE_DATABASE_ID`
- `APPWRITE_API_KEY` — server only; never ship to clients
