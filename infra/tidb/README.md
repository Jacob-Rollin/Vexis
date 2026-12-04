# TiDB cold catalog warehouse

**Instance:** TiDB Cloud project **Vexis** / `vexis-db`  
**Role:** Static `games` + `ra_achievements` definitions behind the Cloudflare Worker.  
**Not here:** chat, friends, presence, notifications, per-user medal/RA unlocks, ROM files (BYO only).

Clients never connect to TiDB. Only the Worker (and one-shot seed/migrate from a trusted host) use `TIDB_*` secrets.

## Secrets (Jacob — Worker + Cursor Cloud Agent env)

### Cloudflare Worker `vexis` (`vexis.vexisos.workers.dev`)

```bash
cd apps/web
npx wrangler secret put TIDB_HOST --config wrangler.toml
npx wrangler secret put TIDB_PORT --config wrangler.toml   # usually 4000
npx wrangler secret put TIDB_USER --config wrangler.toml
npx wrangler secret put TIDB_PASSWORD --config wrangler.toml
npx wrangler secret put TIDB_DATABASE --config wrangler.toml
```

### Cursor Cloud Agent environment

Add the **same five names** as Cloud Agent secrets so migrate/seed can run from agents.  
Worker secrets alone are **not** injected into agent shells.

Never commit values. Never put these in Build env / `NEXT_PUBLIC_*`.

### `TIDB_DATABASE` must be an app DB — not `Sys`

TiDB Connect often suggests **`Sys`** (system schema). **Do not use it** for Vexis catalog tables.

**Required value:** `vexis`

1. In TiDB Cloud SQL editor (or mysql client):

   ```sql
   CREATE DATABASE IF NOT EXISTS vexis;
   ```

2. Update **both** Worker secret and Cursor secret:

   ```text
   TIDB_DATABASE=vexis
   ```

Migrate/seed scripts **refuse** `Sys` / `mysql` / `INFORMATION_SCHEMA` / etc. and exit with code 2.

## Migrate (apply schema)

**Preferred (uses Worker `TIDB_*`, no agent shell secrets):**

```bash
curl -X POST "https://vexis.vexisos.workers.dev/api/tidb-catalog/migrate" \
  -H "Authorization: Bearer $APPWRITE_API_KEY"
```

Local (needs `TIDB_*` in shell):

```bash
# Creates DB if missing (when name is allowed), then applies 0001_catalog.sql
node infra/tidb/migrate-catalog.mjs
```

Or manually:

```bash
mysql -h "$TIDB_HOST" -P "${TIDB_PORT:-4000}" -u "$TIDB_USER" -p"$TIDB_PASSWORD" \
  -e "CREATE DATABASE IF NOT EXISTS vexis;"
mysql -h "$TIDB_HOST" -P "${TIDB_PORT:-4000}" -u "$TIDB_USER" -p"$TIDB_PASSWORD" \
  vexis < infra/tidb/0001_catalog.sql
```

## Seed (one-shot)

**Preferred (Worker path — D1 games, else store-catalog.json metadata):**

```bash
curl -X POST "https://vexis.vexisos.workers.dev/api/tidb-catalog/seed" \
  -H "Authorization: Bearer $APPWRITE_API_KEY"
```

Local (needs `TIDB_*` in shell):

```bash
# Copies Worker/D1 games-library into TiDB `games`.
# Optional RA defs when RA_USERNAME / RA_API_KEY are set.
node infra/tidb/seed-catalog.mjs
```

Safe to re-run: upserts by primary key. Does not touch Convex / D1 write paths.

## Worker behavior

When all of `TIDB_HOST`, `TIDB_USER`, `TIDB_PASSWORD`, `TIDB_DATABASE` are set on the Worker:

- `GET /api/games-library` prefers TiDB `games`, falls back to D1 `games_library_snapshots`
- `GET /api/ra-achievements` reads TiDB `ra_achievements` (by `gameId` / `ids`)
- `GET /api/health` reports `hasTidb: true`

When secrets are absent, existing D1 / RA API paths are unchanged. D1 remains the cache/fallback for RA/light snapshots. `?light=1` on RA progress endpoints is unchanged.

## Verify

1. Set Worker + Cursor secrets with `TIDB_DATABASE=vexis` (not `Sys`).
2. `node infra/tidb/migrate-catalog.mjs` then `node infra/tidb/seed-catalog.mjs`.
3. Deploy Worker with TiDB bridge (`pnpm --filter @retro-gaming/web deploy:cf` or merge PR).
4. `curl https://vexis.vexisos.workers.dev/api/health` → `hasTidb: true`, `hasD1: true`.
5. `curl 'https://vexis.vexisos.workers.dev/api/games-library?limit=5'` → `source: "tidb"` when seeded.
6. Store / Home / Library / one game page still load; Convex social + medal awards unchanged.
7. Confirm no browser network calls to TiDB host.
