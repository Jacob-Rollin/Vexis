# ROM metadata & cover art pipeline

ROMs almost never embed developer / year / synopsis or cover art. Vexis matches **content hashes**, optional **sidecar** files, scrapes **Libretro** thumbnails locally, and optionally calls the shared Cloudflare Worker **`/api/game-metadata`** (RetroAchievements + SteamGridDB + Libretro + KV cache).

## Sources (best-effort, quiet)

| Priority | Source | Notes |
|----------|--------|--------|
| 1 | Sidecar image / `.nfo` / `.txt` | Same basename as the ROM, or `cover.png` / `game.nfo` in the folder |
| 2 | **Change Cover** (manual) | Sets `customCoverOverride` — **auto-scan never replaces** local cover |
| 3 | Cloudflare Worker `/api/game-metadata` | RA Web API + SteamGridDB + Libretro; platform secrets Worker-only |
| 4 | Libretro thumbnails (GitHub raw) | Desktop offline fallback: `Named_Boxarts` (≈ **3:4**) + `Named_Titles` (hero) + `Named_Snaps` (screenshots) |
| 5 | RetroAchievements soft MD5 **or title** | Unauthenticated hash → `raGameId`; Worker also maps `system`/`extension` → console + `API_GetGameList` title match when secrets are set |
| 6 | Local hash index | `%APPDATA%/Vexis/metadata/hash-index.json` — OpenVGDB / libretro DAT–shaped |
| 7 | Stub | Empty bundled index — no network required |

Worker enrichment fills `developer` / `publisher` / `genre` / `year` / `raGameId` from RA `API_GetGameExtended` once an id is known (hash, query param, or title match). Developer preference: RA `Developer` → short RA `Publisher` (e.g. “Nintendo”) → **Wikidata** P178 only if still blank (no extra secret; also P123/P136/P577 for other text fields).

Art roles (no cross-wire): **cover** = RA `ImageBoxArt` → Libretro `Named_Boxarts` → SGDB 600×900 grid → RA icon; **banner** = SGDB hero → Libretro `Named_Titles` → RA `ImageTitle`; **screenshots** = RA `ImageIngame` first (Web API v1 exposes one shot; Media Library not public yet), else a single preferred Libretro `Named_Snaps` hit (no USA/Japan regional padding). `description` stays null for now (TGDB/IGDB later — needs Jacob’s pick + usually a new Worker secret).

## Worker secrets (Jacob)

Assets-only Workers **cannot** hold Variables/Secrets. `apps/web/wrangler.toml` now has `main = "worker/index.ts"` + `[assets] binding = "ASSETS"`.

Exact secret names (no values in repo / chat):

1. `RA_USERNAME`
2. `RA_API_KEY`
3. `STEAMGRIDDB_API_KEY`

After this Worker config is deployed:

```bash
cd apps/web
npx wrangler secret put RA_USERNAME --config wrangler.toml
npx wrangler secret put RA_API_KEY --config wrangler.toml
npx wrangler secret put STEAMGRIDDB_API_KEY --config wrangler.toml
```

Or Dashboard → **Workers & Pages** → **`vexis`** → **Settings** → **Variables and Secrets**.

Optional KV binding name: `METADATA_CACHE` (declare `[[kv_namespaces]]` in `wrangler.toml` after creating the namespace).

Smoke:

- `GET /api/health` → `{ ok, hasRaSecrets, hasSteamGridDb, hasKv }`
- `GET /api/game-metadata?title=Super%20Mario%2064&system=N64&extension=.z64`

Desktop: packaged builds default to `https://vexis.vexisos.workers.dev` for Worker enrichment (override with `VEXIS_METADATA_WORKER_ORIGIN` / `VEXIS_WORKER_ORIGIN`, no trailing slash). Soft-fails offline to Libretro/sidecar.

Web / mobile: call same-origin `/api/game-metadata` via `apps/web/src/lib/game-metadata.ts` — **never** `NEXT_PUBLIC_*` RA/SGDB keys.

## Pipeline

```
Watched ROM folder (add / change)
  → scan + CRC32 / SHA-1 / MD5
  → cleanRomTitle() (shared)
  → background queue (no modals)
  → sidecar → Worker (if configured) → Libretro → RA id
  → local cache (vexis-art://) + remote URLs for Cloud
  → favorite / play upserts user_games (art + hub metadata)
```

Aspect ratios: library tiles + profile shelf use **3:4** covers; game hero prefers banner/title art when present.

## Appwrite (`user_games`)

Additive script: `./appwrite/setup-user-games-hub-metadata.sh`

| Attribute | Notes |
|-----------|--------|
| `custom_cover_override` | bool — manual cover lock |
| `developer` / `publisher` / `genre` / `year` / `description` | hub card |
| `screenshot_urls` | string[] public shots |

Plus existing `title`, `console_system`, `cover_art_url`, `banner_art_url`, `ra_game_id`.

## UX

- Background only — soft retry on miss/offline; letter-tile / empty shelf when nothing matched.
- Manual **Change Cover** sets override; auto-scan skips cover fields.
- Path / CRC / SHA-1 / MD5 live under **Advanced** on game detail.
- Desktop Game Details is a cinematic hub: hero wash, 3:4 art, Play / Host Party / Favorite / Change Cover, screenshots, details card, medals.
