/**
 * Admin migrate/seed for TiDB cold catalog — Worker-side only.
 * Auth: same Bearer / X-Appwrite-Key as other D1 snapshot syncs.
 * Lets agents trigger schema+seed using Worker TIDB_* without injecting
 * those secrets into the agent shell.
 */

import { authorizeLeaderboardSync, d1, type LeaderboardEnv } from "./leaderboard";
import {
  hasTidbConfig,
  readTidbConfig,
  tidbConnect,
  type TidbEnv,
} from "./tidb";

export type TidbAdminEnv = LeaderboardEnv & TidbEnv;

export const authorizeTidbAdmin = authorizeLeaderboardSync;

const FORBIDDEN = new Set([
  "sys",
  "mysql",
  "information_schema",
  "performance_schema",
  "metrics_schema",
]);

const MIGRATE_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS games (
  id VARCHAR(64) NOT NULL,
  title VARCHAR(512) NOT NULL,
  title_lower VARCHAR(512) NOT NULL,
  console_system VARCHAR(64) NOT NULL DEFAULT '',
  cover_art_url VARCHAR(2048) NULL,
  ra_game_id INT NULL,
  updated_at DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  KEY idx_games_title_lower (title_lower),
  KEY idx_games_console (console_system),
  KEY idx_games_ra_game_id (ra_game_id)
)`,
  `CREATE TABLE IF NOT EXISTS ra_achievements (
  id INT NOT NULL,
  ra_game_id INT NOT NULL,
  title VARCHAR(512) NOT NULL,
  description VARCHAR(2048) NOT NULL DEFAULT '',
  points INT NOT NULL DEFAULT 0,
  badge_name VARCHAR(128) NULL,
  display_order INT NOT NULL DEFAULT 0,
  flags INT NULL,
  type VARCHAR(64) NULL,
  updated_at DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  KEY idx_ra_achievements_game (ra_game_id),
  KEY idx_ra_achievements_game_order (ra_game_id, display_order)
)`,
  `CREATE TABLE IF NOT EXISTS catalog_meta (
  meta_key VARCHAR(64) NOT NULL,
  meta_value VARCHAR(512) NOT NULL,
  PRIMARY KEY (meta_key)
)`,
];

function assertAppDatabase(env: TidbEnv): string | { error: string } {
  const cfg = readTidbConfig(env);
  if (!cfg) return { error: "tidb secrets missing" };
  if (FORBIDDEN.has(cfg.database.toLowerCase())) {
    return {
      error: `TIDB_DATABASE=${cfg.database} is a system schema; set TIDB_DATABASE=vexis`,
    };
  }
  return cfg.database;
}

async function execSql(
  env: TidbEnv,
  sql: string,
  args: unknown[] = [],
): Promise<{ ok: true } | { ok: false; error: string }> {
  const conn = tidbConnect(env);
  if (!conn) return { ok: false, error: "tidb connect failed" };
  try {
    await conn.execute(sql, args);
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      error: message.replace(/password=[^&\s]+/gi, "password=***").slice(0, 300),
    };
  }
}

export async function migrateTidbCatalog(
  env: TidbAdminEnv,
): Promise<{
  ok: boolean;
  database?: string;
  statements?: number;
  error?: string;
}> {
  if (!hasTidbConfig(env)) {
    return { ok: false, error: "tidb secrets missing" };
  }
  const db = assertAppDatabase(env);
  if (typeof db !== "string") return { ok: false, error: db.error };

  let applied = 0;
  for (const stmt of MIGRATE_STATEMENTS) {
    const r = await execSql(env, stmt);
    if (!r.ok) return { ok: false, database: db, statements: applied, error: r.error };
    applied += 1;
  }
  return { ok: true, database: db, statements: applied };
}

type CatalogGameRow = {
  id: string;
  title: string;
  title_lower: string;
  console_system: string;
  cover_art_url: string | null;
  ra_game_id: number | null;
};

async function readGamesFromD1(
  env: TidbAdminEnv,
): Promise<CatalogGameRow[]> {
  const db = d1(env);
  if (!db) return [];
  try {
    const result = await db
      .prepare(
        `SELECT id, title, title_lower, console_system, cover_art_url, ra_game_id
         FROM games_library_snapshots
         ORDER BY title ASC
         LIMIT 2000`,
      )
      .all<CatalogGameRow>();
    return result.results ?? [];
  } catch {
    return [];
  }
}

/** Metadata-only fallback from static store-catalog.json (no ROM URLs stored). */
async function readGamesFromStoreCatalog(
  env: TidbAdminEnv & { ASSETS?: { fetch(input: RequestInfo | URL): Promise<Response> } },
): Promise<CatalogGameRow[]> {
  if (!env.ASSETS) return [];
  try {
    const res = await env.ASSETS.fetch(
      new Request("https://assets.local/store-catalog.json"),
    );
    if (!res.ok) return [];
    const parsed = (await res.json()) as {
      games?: Array<{
        id?: string;
        title?: string;
        console?: string;
        coverUrl?: string;
      }>;
    };
    const games = Array.isArray(parsed.games) ? parsed.games : [];
    const out: CatalogGameRow[] = [];
    for (const g of games) {
      const id = String(g.id || "").trim();
      const title = String(g.title || "").trim();
      if (!id || !title) continue;
      out.push({
        id,
        title,
        title_lower: title.toLowerCase(),
        console_system: String(g.console || "").trim(),
        cover_art_url:
          typeof g.coverUrl === "string" && g.coverUrl.trim()
            ? g.coverUrl.trim()
            : null,
        ra_game_id: null,
      });
    }
    return out;
  } catch {
    return [];
  }
}

export async function seedTidbCatalogFromD1(
  env: TidbAdminEnv & { ASSETS?: { fetch(input: RequestInfo | URL): Promise<Response> } },
): Promise<{
  ok: boolean;
  database?: string;
  games?: number;
  source?: "d1" | "store-catalog";
  error?: string;
  syncedAt?: string;
}> {
  if (!hasTidbConfig(env)) {
    return { ok: false, error: "tidb secrets missing" };
  }
  const dbName = assertAppDatabase(env);
  if (typeof dbName !== "string") return { ok: false, error: dbName.error };

  let rows = await readGamesFromD1(env);
  let source: "d1" | "store-catalog" = "d1";
  if (rows.length === 0) {
    rows = await readGamesFromStoreCatalog(env);
    source = "store-catalog";
  }
  if (rows.length === 0) {
    return {
      ok: false,
      database: dbName,
      error: "no games in D1 or store-catalog.json",
    };
  }

  // Ensure schema exists (idempotent).
  const migrated = await migrateTidbCatalog(env);
  if (!migrated.ok) {
    return { ok: false, database: dbName, error: migrated.error };
  }

  const syncedAt = new Date().toISOString();
  const mysqlAt = syncedAt.slice(0, 23).replace("T", " ");
  let upserted = 0;

  for (const g of rows) {
    const id = String(g.id || "").trim();
    const title = String(g.title || "").trim();
    if (!id || !title) continue;
    const r = await execSql(
      env,
      `INSERT INTO games
         (id, title, title_lower, console_system, cover_art_url, ra_game_id, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         title = VALUES(title),
         title_lower = VALUES(title_lower),
         console_system = VALUES(console_system),
         cover_art_url = VALUES(cover_art_url),
         ra_game_id = VALUES(ra_game_id),
         updated_at = VALUES(updated_at)`,
      [
        id,
        title,
        String(g.title_lower || title).toLowerCase(),
        String(g.console_system || ""),
        g.cover_art_url,
        g.ra_game_id,
        mysqlAt,
      ],
    );
    if (!r.ok) {
      return {
        ok: false,
        database: dbName,
        games: upserted,
        error: r.error,
      };
    }
    upserted += 1;
  }

  const meta = await execSql(
    env,
    `INSERT INTO catalog_meta (meta_key, meta_value) VALUES ('synced_at', ?)
     ON DUPLICATE KEY UPDATE meta_value = VALUES(meta_value)`,
    [syncedAt],
  );
  if (!meta.ok) {
    return {
      ok: false,
      database: dbName,
      games: upserted,
      error: meta.error,
    };
  }

  return {
    ok: true,
    database: dbName,
    games: upserted,
    source,
    syncedAt,
  };
}
