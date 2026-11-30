# Vexis — `user_games` (favorites + last played)

Cloud sync so the **web profile shelf / Games tab** show real desktop favorites and recent plays (joined to `games_library` covers).

| | |
|--|--|
| **Collection** | `user_games` |
| **Database** | `vexis` |
| **Project** | `6b0cc6c7002339fafca8` |
| **Additive setup** | `./appwrite/setup-user-games.sh` |
| **Greenfield** | included in `./appwrite/bootstrap.sh` |

## Schema

| Attribute | Type | Required | Notes |
|-----------|------|----------|-------|
| `user_id` | string(36) | yes | Auth user `$id` |
| `game_id` | string(36) | yes | `games_library.$id` |
| `ra_game_id` | integer | no | copied from catalog when known |
| `favorite` | boolean | yes | app sends `true` / `false` |
| `last_played_at` | datetime | no | desktop play / exit |
| `play_seconds` | integer | no | default `0`, cumulative |

Indexes: `user_id`, `game_id`, `favorite`, `last_played_at`, unique `(user_id, game_id)`.

Document security on. Collection perms: `create/read/update/delete("users")`.

## Create on Cloud (Jacob)

```bash
export APPWRITE_API_KEY='…'   # databases.write — never commit, never argv
./appwrite/setup-user-games.sh
unset APPWRITE_API_KEY
```

Idempotent. Rotate the API key after one-shot use.

## Client behavior

- **Desktop:** local favorites stay in `localStorage` (`vexis.favorites.<userId>`). Toggle + play/exit also upsert `user_games` when a catalog match exists (`remoteGameId` or title search).
- **Web:** `listUserGameShelf` prefers favorites, then recent; joins covers from `games_library`. Empty shelf is honest when nothing is synced — no catalog filler.
- Local-only ROMs without a catalog row are **not** written to Cloud (no cover to join).
