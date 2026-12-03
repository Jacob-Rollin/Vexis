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
| `bio` | string(280) | no | optional profile bio |
| `status` | enum | no* | `online` \| `in_game` \| `offline` — default `offline` |
| `current_game_title` | string(128) | no | |
| `current_console` | string(64) | no | |
| `ra_username` | string(64) | no | |
| `ra_api_key` | string(128) | no | encrypted; owner / server only |
| `is_pro` | boolean | yes | app sends `false` if unset |
| `vx_score` | integer | no* | default `0` — **Function-only** writes |
| `sync_level` | integer | no* | default `1` — `floor(vx/250)+1`, Function-only |
| `pinned_medals` | string[](64) | no | up to 3 Medal catalog ids for public showcase (owner writes) |
| `banner_theme` | string(64) | no* | default `indigo-horizon` — public banner theme id |
| `favorite_system` | string(64) | no | optional console flair under bio |
| `is_founder` | boolean | no* | default `false` — Vexis Founder hardware flair |
| `avatar_frame` | string(64) | no | decorative frame id (`default`, `indigo-pulse`, …) |
| `play_streak_days` | integer | no* | default `0` — consecutive calendar-day streak (≤1 write/day) |
| `last_active_date` | string(16) | no | local `YYYY-MM-DD` of last streak bump |
| `signature_game_title` | string(128) | no | pinned game title for profile header backdrop |
| `signature_game_cover` | string(2048) | no | cover URL/path for signature backdrop |

If Cloud is missing `banner_theme` / `favorite_system` / `is_founder`, run (API key in env only):

```bash
export APPWRITE_API_KEY='…'
./appwrite/medals/add-profile-banner-flair.sh
```

Phase A retention attrs (`avatar_frame`, streak, signature) + `user_medals.award_key`:

```bash
export APPWRITE_API_KEY='…'
./appwrite/medals/add-retention-phase-a.sh
./appwrite/medals/setup-medals.sh --seed   # bounty medals
# Redeploy Function awardMedal
```

\*optional so Appwrite can store default `offline`.

Indexes: unique `username`, unique `user_id`, key `status`.

Collection perms (dogfood): `create/read/update/delete("users")` + document security.

### `medals_catalog` / `user_medals`

See **[docs/appwrite-medals.md](../docs/appwrite-medals.md)** — Medals, VX, Sync Level. Setup: `./appwrite/medals/setup-medals.sh --seed`. Function: `awardMedal`.

`user_medals.award_key` (string 128, optional, unique) scopes idempotency for weekly bounty re-awards (`bountySlug:weekId` with user prefix applied server-side when omitted). Legacy unique `(user_id, medal_id)` is dropped by the retention migrate so the same catalog medal can award each week.

**Document ACL:** showcase rows use `read("users")` (not owner-only) so friends can list peer unlocks. Heal: `node appwrite/heal-user-medals-doc-perms.mjs`.

### `friendships`

| Attribute | Type | Required | Notes |
|-----------|------|----------|-------|
| `requester_id` | string(36) | yes | |
| `addressee_id` | string(36) | yes | |
| `status` | enum | yes | `pending` \| `accepted` \| `blocked` |

Indexes: `requester_id`, `addressee_id`, `status`, key `(requester_id, addressee_id)`.

**Document ACL:** with document-security on, `createDocument` must grant peer-visible `read`/`update`/`delete` (see `dualPartyPermissions` in `packages/shared`). Creator-only defaults hide Incoming / block Accept for the addressee. **Client SDK limit:** Appwrite rejects `Role.user(otherId)` from the browser/desktop client (`Permissions must be one of…`); the app grants `Role.users()` instead so Accept/Deny/Cancel work. API-key heal may tighten to per-user roles: `node appwrite/heal-social-doc-perms.mjs` (API key via env).

### `games_library`

| Attribute | Type | Required | Notes |
|-----------|------|----------|-------|
| `title` | string(256) | yes | metadata only |
| `console_system` | string(64) | yes | |
| `cover_art_url` | string(2048) | no | |
| `ra_game_id` | integer | no | |

Indexes: `console_system`, `title`, `ra_game_id`.  
Collection perms: `read("users")` only — writes via API key / admin.

### `user_games`

Desktop favorites + last played, synced for the web profile shelf / Games tab.  
`game_id` is usually a `games_library` document id; BYO ROMs without a catalog row use `loc_<localId>` plus denormalized title/cover/banner from the desktop scraper.

| Attribute | Type | Required | Notes |
|-----------|------|----------|-------|
| `user_id` | string(36) | yes | Auth user `$id` |
| `game_id` | string(36) | yes | `games_library.$id` or `loc_<id>` |
| `ra_game_id` | integer | no | catalog and/or RA MD5 lookup |
| `favorite` | boolean | yes | app sends `true` / `false` |
| `last_played_at` | datetime | no | ISO from desktop play / exit |
| `play_seconds` | integer | no* | default `0`, min `0` — cumulative |
| `title` | string(256) | no | denormalized display title |
| `console_system` | string(64) | no | denormalized system label |
| `cover_art_url` | string(2048) | no | public cover (Libretro raw) for shelf 3:4 |
| `banner_art_url` | string(2048) | no | public title/banner art |
| `custom_cover_override` | boolean | no* | default `false` — Change Cover lock |
| `developer` | string(128) | no | hub metadata |
| `publisher` | string(128) | no | hub metadata |
| `genre` | string(128) | no | hub metadata |
| `year` | string(16) | no | hub metadata |
| `description` | string(4096) | no | synopsis |
| `screenshot_urls` | string[](2048) | no | public screenshot URLs |

\*optional so Appwrite can store default `0` / `false`.

Indexes: `user_id`, `game_id`, `favorite`, `last_played_at`, unique `(user_id, game_id)`.

Collection perms (dogfood): `create/read/update/delete("users")` + document security.

**Additive setup (existing Cloud):** `./appwrite/setup-user-games.sh` then `./appwrite/setup-user-games-metadata.sh` then `./appwrite/setup-user-games-hub-metadata.sh` (API key via env).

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
| `join_method` | enum | no* | `webrtc_stream` \| `parsec` \| `retroarch_netplay` — RA hosts use `retroarch_netplay` |
| `is_active` | boolean | yes | app sends `true` for new lobbies |
| `max_players` | integer | no* | default `2`, min `2`, max `16` |
| `netplay_mode` | enum | no* | `host` \| `relay` — default `relay` (MITM; no guest port-forward) |
| `netplay_nick` | string(32) | no | host RetroArch nickname |
| `netplay_password` | string(64) | no | optional room password — **invitee-only** (strip from public Multiplayer list) |
| `netplay_port` | integer | no* | default `55435` |
| `host_address` | string(256) | no | direct IP when `netplay_mode=host`; null for relay-only |
| `relay_server` | string(64) | no | MITM preset id (e.g. `nyc`) or hostname |
| `core_name` | string(128) | no | libretro core basename (e.g. `nestopia_libretro`) |
| `rom_crc` | string(16) | no | ROM content CRC32 hex |
| `rom_sha1` | string(64) | no | ROM content SHA-1 hex |
| `rom_filename` | string(256) | no | basename hint only — never a download URL |
| `console_system` | string(64) | no | e.g. `NES` / `SNES` / `Genesis` / `N64` / `Game Boy` / `Game Boy Color` / `GBA` |

Indexes: `host_id`, `is_active`. Voice = WebRTC later, not Appwrite.  
**Additive migrate:** `./appwrite/add-netplay-session-attrs.sh` (existing Cloud projects).

### `session_invites`

Party invite lifecycle (preferred over overloading DMs alone).

| Attribute | Type | Required | Notes |
|-----------|------|----------|-------|
| `session_id` | string(36) | yes | `game_sessions` doc id |
| `host_id` | string(36) | yes | inviter |
| `invitee_id` | string(36) | yes | friend receiving the invite |
| `status` | enum | yes | `pending` \| `accepted` \| `declined` \| `expired` \| `cancelled` (app sends value) |
| `message_id` | string(36) | no | companion `messages` inbox row |
| `body` | string(512) | no | short invite copy |

Indexes: `(invitee_id, status)`, `session_id`, `host_id`.

**Document ACL:** same client-safe `Role.users()` pattern as friendships (host + invitee can Accept/Decline). Heal: `heal-social-doc-perms.mjs`.

### `messages`

| Attribute | Type | Required | Notes |
|-----------|------|----------|-------|
| `sender_id` | string(36) | yes | |
| `receiver_id` | string(36) | no | DM |
| `session_id` | string(36) | no | lobby |
| `session_invite_id` | string(36) | no | points at `session_invites` doc |
| `body` | string(4096) | yes | |

Indexes: `sender_id`, `receiver_id`, `session_id`, `session_invite_id`.  
App rule: `receiver_id` **or** `session_id` required.

---

## Storage

| | |
|--|--|
| Bucket ID | `avatars` |
| File security | on |
| Max size | 5 MiB (bootstrap default) |
| Extensions | `png`, `jpg`, `jpeg`, `webp` |
| Perms | `create/update/delete("users")` + **`read("any")`** (public profile avatars) + file security |

---

## Feature map

| Feature | Resource |
|---------|----------|
| Accounts | Auth email |
| Profile picture | Storage `avatars` + `profiles.avatar_url` |
| Friends | `friendships` |
| DMs / invites | `messages` |
| Trophies (RA cache) | `user_trophies` |
| Medals / VX / Sync | `medals_catalog`, `user_medals`, Function `awardMedal` — see docs/appwrite-medals.md |
| Games metadata | `games_library` |
| Favorites / last played | `user_games` |
| Settings | `profiles` |
| Party / netplay lobbies | `game_sessions` (+ netplay join payload) |
| Party invites | `session_invites` + `messages.session_invite_id` |
| Voice / stream | WebRTC (Phase 4) |

---

## Client constants

See `packages/shared/src/appwrite/constants.ts` and `collections.ts`. Env:

- `NEXT_PUBLIC_APPWRITE_ENDPOINT` / `VITE_APPWRITE_ENDPOINT`
- `NEXT_PUBLIC_APPWRITE_PROJECT_ID` / `VITE_APPWRITE_PROJECT_ID`
- `NEXT_PUBLIC_APPWRITE_DATABASE_ID` / `VITE_APPWRITE_DATABASE_ID`
- `APPWRITE_API_KEY` — server / bootstrap only; never ship to clients
