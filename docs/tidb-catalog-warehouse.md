# TiDB cold catalog warehouse

Static **games** definitions + **RA achievement definitions** live in TiDB Cloud (`vexis-db`) behind the Cloudflare Worker. Convex keeps live social/auth/medal awards. D1 stays the RA/light snapshot cache and catalog fallback when `TIDB_*` is unset.

Full migrate / seed / verify steps: [`infra/tidb/README.md`](../infra/tidb/README.md).

| Surface | Store |
| --- | --- |
| Games library GET | TiDB `games` → D1 `games_library_snapshots` |
| RA achievement defs GET | TiDB `ra_achievements` (`/api/ra-achievements`) |
| RA progress / `?light=1` | Existing Worker + edge cache (unchanged) |
| Medals awards / friends / chat / presence | Convex (never TiDB) |
| ROM / BIOS files | BYO only — never stored |

Worker + Cursor Cloud Agent secrets: `TIDB_HOST`, `TIDB_PORT`, `TIDB_USER`, `TIDB_PASSWORD`, `TIDB_DATABASE`.

**Important:** set `TIDB_DATABASE=vexis` (app schema). Do **not** use TiDB Connect’s `Sys` system schema — migrate/seed refuse it. Create with `CREATE DATABASE IF NOT EXISTS vexis;` then update both Worker and Cursor secrets.
