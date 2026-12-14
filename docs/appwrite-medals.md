# Vexis Medals & VX Score (Appwrite)

Progression surface for desktop + web companion. **UI terms only:** Medals, VX, Sync Level — never Trophies / Achievements / Gamerscore.

| | |
|--|--|
| **Project** | Vexis · `6b0cc6c7002339fafca8` |
| **Endpoint** | `https://nyc.cloud.appwrite.io/v1` |
| **Database** | `vexis` |
| **Function** | `awardMedal` (server-trusted awards only) |
| **Seed** | `appwrite/medals/seed.json` (25 system Medals) |
| **Setup** | `./appwrite/medals/setup-medals.sh` |

**Brand chrome:** Electric Indigo `#6366F1` for Medals/VX; focus rings stay `#B84DFF`. Obsidian `#09090B` / elevated `#121216`.

**Legal:** BYO ROMs/BIOS only — Medals never unlock via bundled game files.

---

## Sync Level

```
sync_level = Math.floor(vx_score / 250) + 1
```

Defaults: `vx_score = 0`, `sync_level = 1`. Only the `awardMedal` Function mutates these fields.

**Invariant:** `profiles.vx_score` must equal the sum of `medals_catalog.vx_value` for every unlocked `user_medals` row. The Function recalculates that sum on every award (including idempotent re-awards) so incremental drift cannot stick. Web profile UI also prefers the medal-sum when the catalog is loaded.

## Tiers

| Tier | Color | VX per Medal |
|------|-------|--------------|
| Standard | `#94A3B8` | 15 |
| Enhanced | `#3B82F6` | 30 |
| Elite | `#F59E0B` | 90 |
| Apex | `#6366F1` + prism glow | 250 |

---

## Profile attributes (additive)

| Attribute | Type | Required | Default | Notes |
|-----------|------|----------|---------|-------|
| `vx_score` | integer | no | `0` | Cumulative VX; Function-only writes |
| `sync_level` | integer | no | `1` | Derived in Function |
| `bio` | string(280) | no | — | Optional profile bio (Identity Sync Medal) |
| `pinned_medals` | string[] (size 64) | no | — | Up to 3 Medal catalog ids on the public gamer card (owner writes) |
| `banner_theme` | string(64) | no | `indigo-horizon` | Public banner theme (Electric Indigo Horizon, Obsidian Carbon Grid, …) |
| `favorite_system` | string(64) | no | — | Optional favorite console flair |
| `is_founder` | boolean | no | `false` | Vexis Founder hardware flair |

---

## Collection `medals_catalog`

Document `$id` = stable Medal id (e.g. `sys_first_boot`).

| Attribute | Type | Required | Notes |
|-----------|------|----------|-------|
| `unlock_type` | enum | yes | `system` \| `game` |
| `game_id` | string(36) | no | For `game` unlocks later |
| `title` | string(128) | yes | |
| `description` | string(512) | yes | |
| `tier` | enum | yes | `standard` \| `enhanced` \| `elite` \| `apex` |
| `vx_value` | integer | yes | Matches tier table |
| `icon_name` | string(64) | yes | Client icon key |
| `is_secret` | boolean | yes | Hide title until unlocked |

**Perms:** `read("users")` — writes via API key / setup script. Document security on.

**Indexes:** `unlock_type`, `tier`, `game_id`.

## Collection `user_medals`

| Attribute | Type | Required | Notes |
|-----------|------|----------|-------|
| `user_id` | string(36) | yes | Auth user `$id` |
| `medal_id` | string(64) | yes | `medals_catalog.$id` |
| `unlocked_at` | datetime | yes | ISO timestamp |

**Unique index:** `(user_id, medal_id)`.

**Perms:** collection + document `read("users")` — create/update/delete via Function API key only. Document security on.

**Document ACL:** `awardMedal` must grant `read("users")` on each `user_medals` / `user_trophies` row so Friend Profile can list peer unlocks. Owner-only `read("user:…")` hid medals that Game Details still showed via the public RA progress Worker. Heal existing rows:

```bash
set -a; source .appwrite/env; set +a
node appwrite/heal-user-medals-doc-perms.mjs
```

Redeploy the `awardMedal` Function after pulling the permission change.

---

## Function `awardMedal`

**Idempotent.** Body: `{ "medalId": "sys_first_boot" }`.

1. Resolve caller from JWT (`req.headers["x-appwrite-user-id"]`).
2. Load Medal from `medals_catalog`; reject unknown ids.
3. If `user_medals` already has `(user_id, medal_id)` → return existing (no VX double-count).
4. Insert `user_medals`; add `vx_value` to profile `vx_score`; set `sync_level`.
5. If all non-Apex system Medals in `medals_catalog` are unlocked → auto-award `sys_vexis_pioneer` (same path, recursive-safe).

Env (Function): `APPWRITE_ENDPOINT`, `APPWRITE_PROJECT_ID`, `APPWRITE_API_KEY`, `APPWRITE_DATABASE_ID=vexis`.

Client: `functions.createExecution("awardMedal", JSON.stringify({ medalId }), …)` with user session.

---

## System catalog (25)

| Id | Title | Tier | Wire now? |
|----|-------|------|-----------|
| `sys_first_boot` | First Light | Standard | Yes — first console enter |
| `sys_set_avatar` | Face Forward | Standard | Yes — avatar set |
| `sys_profile_bio` | Identity Sync | Standard | Yes — display name / bio save |
| `sys_controller_nav` | Pad Pilot | Standard | Yes — first gamepad confirm |
| `sys_emulator_path` | Core Linked | Enhanced | Yes — emulator path set |
| `sys_favorites_5` | Collector | Enhanced | Yes — local favorites ≥ 5 |
| `sys_first_dm` | Signal Sent | Standard | Yes — first DM send |
| `sys_first_friend` | Linked Up | Standard | Yes — first accepted / sent friend |
| `sys_dual_pads` | Couch Co-Op | Enhanced | Yes — ≥2 Gamepads connected |
| `sys_fullscreen` | Living Room | Standard | Yes — enter fullscreen |
| `sys_night_owl` | Night Owl | Enhanced | Yes — local hour 0–4 |
| `sys_konami` | Code Breaker | Elite | Yes — Konami sequence |
| `sys_cartridge_blow` | Cartridge Blow | Enhanced | Secret — relaunch same game 3× / 2 min |
| `sys_memory_card_full` | Memory Card Full | Enhanced | Locked — fill 3 Quick-Resume slots |
| `sys_window_shopper` | Window Shopper | Standard | Locked — Store filters + 3 previews |
| `sys_friday_night_couch` | Friday Night Couch | Elite | Secret — Co-Op Fri/Sat after 7 PM local |
| `sys_dj_mode` | DJ Mode | Enhanced | Catalog only (Spotify later) |
| `sys_party_host` | Party Host | Elite | Host Party launch |
| `sys_ra_linked` | RA Bridge | Elite | Yes — link RA username on Account |
| `sys_library_10` | Shelf Builder | Standard | Yes — library ≥ 10 |
| `sys_library_50` | Deep Archive | Enhanced | Yes — library ≥ 50 |
| `sys_playtime_1h` | Warm-Up | Standard | Yes — local playtime ≥ 1h |
| `sys_playtime_10h` | Long Session | Enhanced | Yes — local playtime ≥ 10h |
| `sys_systems_3` | System Hopper | Enhanced | Yes — ≥3 distinct systems |
| `sys_friends_5` | Full Lobby | Enhanced | Yes — ≥5 friends |
| `sys_sessions_10` | Ten Rounds | Enhanced | Yes — ≥10 play sessions |
| `sys_cover_curator` | Cover Curator | Standard | Yes — custom cover set |
| `sys_streak_3` | Three-Day Pulse | Elite | Yes — 3 consecutive play days |
| `sys_vexis_pioneer` | Vexis Pioneer | Apex | Auto when all other non-Apex system Medals unlocked |

Game-tied Medals (`unlock_type: game`) are schema-ready; out of v1 until stable `games_library` ids.

**RA progress** still displays on Game Details via Worker `/api/ra-progress`. Hardcore unlocks are also synced post-session / periodically into Vexis medals + VX via the `awardMedal` Function (`medalId` = `ra-{achievementId}`, Function upserts a catalog row; `vx_value` = RA points). Softcore does not award VX. Redeploy Function `awardMedal` after pulling this change.

**RetroArch cheevos:** Desktop injects `cheevos_*` into the session `--appendconfig` from a local token (Profile RA password once → login token in safeStorage, or silent import from `retroarch.cfg`). Username alone is not enough for in-game hardcore.

---

## Setup

```bash
# Extend profiles (vx_score / sync_level / bio / pinned_medals) + collections
./appwrite/medals/setup-medals.sh

# Seed catalog documents
./appwrite/medals/setup-medals.sh --seed

# Deploy Function (after appwrite functions create / link)
# See appwrite/functions/award-medal/
```

Requires `APPWRITE_API_KEY` with databases + functions scopes (or `appwrite login`).

**Pinned showcase:** if Cloud returns `Unknown attribute: "pinned_medals"`, add the attribute (API key via env only — never argv):

```bash
export APPWRITE_API_KEY='…'   # databases.write on project 6b0cc6c7002339fafca8
./appwrite/medals/add-pinned-medals.sh
# or: ./appwrite/medals/setup-medals.sh
```

REST equivalent:

```bash
curl -sX POST "$APPWRITE_ENDPOINT/databases/vexis/collections/profiles/attributes/string" \
  -H "X-Appwrite-Project: $APPWRITE_PROJECT_ID" \
  -H "X-Appwrite-Key: $APPWRITE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"key":"pinned_medals","size":64,"required":false,"array":true}'
```

Until the attribute is available, the web client keeps showcase pins in `localStorage` and does not show a red error.

**Banner theme / favorite system / founder flair:** if Cloud returns `Unknown attribute: "banner_theme"` (or `favorite_system` / `is_founder`), Jacob must run (API key via env only — never argv):

```bash
export APPWRITE_API_KEY='…'   # databases.write on project 6b0cc6c7002339fafca8
./appwrite/medals/add-profile-banner-flair.sh
# or: ./appwrite/medals/setup-medals.sh
```

Until `banner_theme` / `favorite_system` are available, the web Edit Profile Save still attempts those fields, then falls back to core name/bio + `localStorage` for the flair values.

---

## Console steps — seed new catalog rows (Jacob)

Cloud already has `medals_catalog`. New Medal documents must exist before `awardMedal` will accept them. Prefer the Appwrite Console (no chat-pasted API keys):

1. Open **Appwrite Console** → project **Vexis** (`6b0cc6c7002339fafca8`) → Database **`vexis`** → collection **`medals_catalog`**.
2. For each new `$id` below that is missing, **Create document** with Document ID = the `$id` (exact), and attributes:
   - `unlock_type` = `system`
   - `game_id` = empty / null
   - `title`, `description`, `tier`, `vx_value`, `icon_name`, `is_secret` from `appwrite/medals/seed.json`
3. New rows to add (skip any that already exist):

| Document ID | Title | Tier | VX | icon_name |
|-------------|-------|------|----|-----------|
| `sys_library_10` | Shelf Builder | standard | 15 | library |
| `sys_library_50` | Deep Archive | enhanced | 30 | archive |
| `sys_playtime_1h` | Warm-Up | standard | 15 | hourglass |
| `sys_playtime_10h` | Long Session | enhanced | 30 | clock |
| `sys_systems_3` | System Hopper | enhanced | 30 | systems |
| `sys_friends_5` | Full Lobby | enhanced | 30 | squad |
| `sys_sessions_10` | Ten Rounds | enhanced | 30 | sessions |
| `sys_cover_curator` | Cover Curator | standard | 15 | cover |
| `sys_streak_3` | Three-Day Pulse | elite | 90 | streak |

4. Confirm existing `sys_ra_linked` / `sys_vexis_pioneer` rows are unchanged.
5. Optional (if you already use CLI with a key in **env only**, never argv/chat):  
   `./appwrite/medals/setup-medals.sh --seed` (idempotent upsert from `seed.json`).
6. Redeploy Function **`awardMedal`** only if its source changed; catalog rows alone do not require a Function redeploy.
7. No new profile attributes are required for RA Phase 1 — `profiles.ra_username` already exists.
