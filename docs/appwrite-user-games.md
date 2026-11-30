# Vexis — `user_games` (favorites + last played + scraped art)

Cloud sync so the **web profile shelf / Games tab** show real desktop favorites and recent plays — with covers/titles from `games_library` **or** denormalized scraper fields for BYO ROMs.

| | |
|--|--|
| **Collection** | `user_games` |
| **Database** | `vexis` |
| **Project** | `6b0cc6c7002339fafca8` |
| **Additive setup** | `./appwrite/setup-user-games.sh` then `./appwrite/setup-user-games-metadata.sh` |
| **Greenfield** | included in `./appwrite/bootstrap.sh` |

## Schema

| Attribute | Type | Required | Notes |
|-----------|------|----------|-------|
| `user_id` | string(36) | yes | Auth user `$id` |
| `game_id` | string(36) | yes | `games_library.$id` or `loc_<localId>` |
| `ra_game_id` | integer | no | catalog and/or RA MD5 lookup |
| `favorite` | boolean | yes | app sends `true` / `false` |
| `last_played_at` | datetime | no | desktop play / exit |
| `play_seconds` | integer | no | default `0`, cumulative |
| `title` | string(256) | no | denormalized display title |
| `console_system` | string(64) | no | denormalized system |
| `cover_art_url` | string(2048) | no | public cover for shelf (≈3:4) |
| `banner_art_url` | string(2048) | no | public title/banner art |

Indexes: `user_id`, `game_id`, `favorite`, `last_played_at`, unique `(user_id, game_id)`.

Document security on. Collection perms: `create/read/update/delete("users")`.

## Create on Cloud (Jacob)

```bash
export APPWRITE_API_KEY='…'   # databases.write — never commit, never argv
./appwrite/setup-user-games.sh
./appwrite/setup-user-games-metadata.sh
unset APPWRITE_API_KEY
```

Idempotent. Rotate the API key after one-shot use.

## Client behavior

- **Desktop:** folder watch + background Libretro/RA scrape fills local covers/banners. Local favorites stay in `localStorage`. Toggle + play/exit upsert `user_games` (catalog id when known, else `loc_*` + denormalized art URLs).
- **Web:** `listUserGameShelf` prefers favorites, then recent; joins `games_library` when present, otherwise uses denormalized title/cover. Empty shelf is honest when nothing is synced.
