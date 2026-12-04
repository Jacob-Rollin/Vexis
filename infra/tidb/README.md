# TiDB cold catalog warehouse

**Instance:** TiDB Cloud project **Vexis** / `vexis-db`  
**Role:** Static `games` + `ra_achievements` definitions behind the Cloudflare Worker.  
**Not here:** chat, friends, presence, notifications, per-user medal/RA unlocks, ROM files (BYO only).

Clients never connect to TiDB. Only the Worker (and one-shot seed/migrate from a trusted host) use `TIDB_*` secrets.

## Secrets (Jacob — Worker + optional Cursor env)

Set on Cloudflare Worker `vexis` (`vexis.vexisos.workers.dev`) via Dashboard → Variables and Secrets, or:

```bash
cd apps/web
npx wrangler secret put TIDB_HOST --config wrangler.toml
npx wrangler secret put TIDB_PORT --config wrangler.toml   # usually 4000
npx wrangler secret put TIDB_USER --config wrangler.toml
npx wrangler secret put TIDB_PASSWORD --config wrangler.toml
npx wrangler secret put TIDB_DATABASE --config wrangler.toml
```

Never commit values. Never put these in Build env / `NEXT_PUBLIC_*`.

## Migrate (apply schema)

From a machine that can reach TiDB Cloud (allowlist / public endpoint as configured):

```bash
# Example with mysql client (TiDB is MySQL-compatible):
mysql -h "$TIDB_HOST" -P "${TIDB_PORT:-4000}" -u "$TIDB_USER" -p"$TIDB_PASSWORD" \
  "$TIDB_DATABASE" < infra/tidb/0001_catalog.sql
```

Or run the statements in the TiDB Cloud SQL editor.

## Seed (one-shot)

After secrets + schema:

```bash
# From repo root — copies Worker/D1 games-library into TiDB `games`.
# Optional RA defs when RA_USERNAME / RA_API_KEY are set (or leave ra_achievements empty).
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

1. Set Worker secrets; redeploy if needed (`pnpm --filter @retro-gaming/web deploy:cf`).
2. Apply `0001_catalog.sql`; run `seed-catalog.mjs` once.
3. `curl https://vexis.vexisos.workers.dev/api/health` → `hasTidb: true`, `hasD1: true`.
4. `curl 'https://vexis.vexisos.workers.dev/api/games-library?limit=5'` → `source: "tidb"` when seeded.
5. Store / Home / Library / one game page still load; Convex social + medal awards unchanged.
6. Confirm no browser network calls to TiDB host.
