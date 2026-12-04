#!/usr/bin/env node
/**
 * One-shot seed: copy existing games catalog into TiDB `games`.
 *
 * Reads (in order):
 *   1) Worker GET /api/games-library?limit=200  (D1-backed today)
 *   2) Optional local store-catalog.json titles (metadata only — no ROM URLs written)
 *
 * Optional RA achievement defs when RA_USERNAME + RA_API_KEY are set:
 *   pulls API_GetGameExtended for each game with ra_game_id and upserts ra_achievements.
 *
 * Requires TIDB_HOST, TIDB_USER, TIDB_PASSWORD, TIDB_DATABASE (TIDB_PORT default 4000).
 * Safe to re-run (UPSERT by primary key). Does not invent secret values.
 *
 * Usage (from repo root, after schema applied):
 *   node infra/tidb/seed-catalog.mjs
 *   WORKER_ORIGIN=https://vexis.vexisos.workers.dev node infra/tidb/seed-catalog.mjs --dry-run
 */

import { createConnection } from "node:net";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "../..");

const DRY_RUN = process.argv.includes("--dry-run");
const WORKER_ORIGIN = (
  process.env.WORKER_ORIGIN ||
  "https://vexis.vexisos.workers.dev"
).replace(/\/$/, "");

const FORBIDDEN_DBS = new Set([
  "sys",
  "mysql",
  "information_schema",
  "performance_schema",
  "metrics_schema",
]);

function requireEnv(name) {
  const v = process.env[name]?.trim() ?? "";
  if (!v) {
    console.error(`Missing env ${name}. Set TIDB_* (and optional RA_*) then retry.`);
    process.exit(1);
  }
  return v;
}

function assertAppDatabase(name) {
  const n = String(name || "").trim();
  if (FORBIDDEN_DBS.has(n.toLowerCase())) {
    console.error(
      `TIDB_DATABASE=${n} is a system schema. Do not seed catalog tables into it.`,
    );
    console.error(
      "Jacob action: set TIDB_DATABASE=vexis on Worker + Cursor (after CREATE DATABASE vexis / migrate).",
    );
    process.exit(2);
  }
  return n;
}

function tidbConfig() {
  return {
    host: requireEnv("TIDB_HOST"),
    port: Number(process.env.TIDB_PORT?.trim() || "4000") || 4000,
    user: requireEnv("TIDB_USER"),
    password: requireEnv("TIDB_PASSWORD"),
    database: assertAppDatabase(requireEnv("TIDB_DATABASE")),
  };
}

async function fetchGamesFromWorker() {
  const url = `${WORKER_ORIGIN}/api/games-library?limit=200`;
  const res = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "vexis-tidb-seed/1" },
  });
  if (!res.ok) {
    throw new Error(`Worker games-library failed (${res.status})`);
  }
  const body = await res.json();
  const entries = Array.isArray(body?.entries) ? body.entries : [];
  return entries
    .map((e) => ({
      id: String(e.id || "").trim(),
      title: String(e.title || "").trim(),
      title_lower: String(e.title_lower || e.title || "")
        .trim()
        .toLowerCase(),
      console_system: String(e.console_system || "").trim(),
      cover_art_url:
        typeof e.cover_art_url === "string" && e.cover_art_url.trim()
          ? e.cover_art_url.trim()
          : null,
      ra_game_id:
        Number.isFinite(Number(e.ra_game_id)) && Number(e.ra_game_id) > 0
          ? Math.floor(Number(e.ra_game_id))
          : null,
    }))
    .filter((e) => e.id && e.title);
}

function loadStoreCatalogFallback() {
  const candidates = [
    join(ROOT, "apps/web/public/store-catalog.json"),
    join(ROOT, "apps/desktop/public/store-catalog.json"),
  ];
  for (const path of candidates) {
    if (!existsSync(path)) continue;
    try {
      const parsed = JSON.parse(readFileSync(path, "utf8"));
      const games = Array.isArray(parsed?.games) ? parsed.games : [];
      return games
        .map((g) => ({
          id: String(g.id || "").trim(),
          title: String(g.title || "").trim(),
          title_lower: String(g.title || "")
            .trim()
            .toLowerCase(),
          console_system: String(g.console || "").trim(),
          cover_art_url:
            typeof g.coverUrl === "string" && g.coverUrl.trim()
              ? g.coverUrl.trim()
              : null,
          ra_game_id: null,
        }))
        .filter((e) => e.id && e.title);
    } catch {
      /* try next */
    }
  }
  return [];
}

/**
 * Minimal MySQL text protocol helper via raw TCP — avoids adding mysql2
 * until Jacob runs seed with secrets. Prefer `mysql2` if already installed.
 */
async function withMysql2OrFail(cfg, run) {
  let mysql;
  try {
    mysql = await import("mysql2/promise");
  } catch {
    console.error(
      "Install mysql2 to seed (devDependency): pnpm add -Dw mysql2",
    );
    console.error(
      "Or apply rows manually after: curl the Worker catalog and INSERT.",
    );
    process.exit(1);
  }
  const conn = await mysql.createConnection({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    database: cfg.database,
    ssl: { rejectUnauthorized: true },
  });
  try {
    return await run(conn);
  } finally {
    await conn.end();
  }
}

async function upsertGames(conn, games) {
  const syncedAt = new Date().toISOString().slice(0, 23).replace("T", " ");
  let n = 0;
  for (const g of games) {
    if (DRY_RUN) {
      console.log(`[dry-run] games upsert ${g.id} ${g.title}`);
      n += 1;
      continue;
    }
    await conn.execute(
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
        g.id,
        g.title,
        g.title_lower,
        g.console_system,
        g.cover_art_url,
        g.ra_game_id,
        syncedAt,
      ],
    );
    n += 1;
  }
  if (!DRY_RUN) {
    await conn.execute(
      `INSERT INTO catalog_meta (meta_key, meta_value) VALUES ('synced_at', ?)
       ON DUPLICATE KEY UPDATE meta_value = VALUES(meta_value)`,
      [new Date().toISOString()],
    );
  }
  return n;
}

async function fetchRaExtended(raGameId, user, key) {
  const url =
    `https://retroachievements.org/API/API_GetGameExtended.php` +
    `?z=${encodeURIComponent(user)}&y=${encodeURIComponent(key)}&i=${raGameId}`;
  const res = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "vexis-tidb-seed/1" },
  });
  if (!res.ok) return null;
  return res.json();
}

async function upsertRaAchievements(conn, games, user, key) {
  const syncedAt = new Date().toISOString().slice(0, 23).replace("T", " ");
  let n = 0;
  const seenGames = new Set();
  for (const g of games) {
    if (!g.ra_game_id || seenGames.has(g.ra_game_id)) continue;
    seenGames.add(g.ra_game_id);
    const ext = await fetchRaExtended(g.ra_game_id, user, key);
    const ach = ext?.Achievements;
    if (!ach || typeof ach !== "object") continue;
    let order = 0;
    for (const raw of Object.values(ach)) {
      const id = Math.floor(Number(raw?.ID ?? raw?.id));
      const title = String(raw?.Title ?? "").trim();
      if (!Number.isFinite(id) || id <= 0 || !title) continue;
      order += 1;
      const row = {
        id,
        ra_game_id: g.ra_game_id,
        title,
        description: String(raw?.Description ?? ""),
        points: Math.max(0, Math.floor(Number(raw?.Points ?? 0)) || 0),
        badge_name:
          typeof raw?.BadgeName === "string" && raw.BadgeName.trim()
            ? raw.BadgeName.trim()
            : null,
        display_order: order,
        flags:
          raw?.Flags == null || !Number.isFinite(Number(raw.Flags))
            ? null
            : Math.floor(Number(raw.Flags)),
        type:
          typeof raw?.Type === "string" && raw.Type.trim()
            ? raw.Type.trim()
            : null,
      };
      if (DRY_RUN) {
        console.log(`[dry-run] ra_achievements upsert ${row.id} ${row.title}`);
        n += 1;
        continue;
      }
      await conn.execute(
        `INSERT INTO ra_achievements
           (id, ra_game_id, title, description, points, badge_name,
            display_order, flags, type, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           ra_game_id = VALUES(ra_game_id),
           title = VALUES(title),
           description = VALUES(description),
           points = VALUES(points),
           badge_name = VALUES(badge_name),
           display_order = VALUES(display_order),
           flags = VALUES(flags),
           type = VALUES(type),
           updated_at = VALUES(updated_at)`,
        [
          row.id,
          row.ra_game_id,
          row.title,
          row.description,
          row.points,
          row.badge_name,
          row.display_order,
          row.flags,
          row.type,
          syncedAt,
        ],
      );
      n += 1;
    }
  }
  return n;
}

function probeTcp(host, port, ms = 5000) {
  return new Promise((resolve) => {
    const socket = createConnection({ host, port }, () => {
      socket.end();
      resolve(true);
    });
    socket.setTimeout(ms);
    socket.on("timeout", () => {
      socket.destroy();
      resolve(false);
    });
    socket.on("error", () => resolve(false));
  });
}

async function main() {
  console.log("Vexis TiDB catalog seed");
  console.log(`Worker origin: ${WORKER_ORIGIN}`);
  console.log(DRY_RUN ? "Mode: dry-run (no writes)" : "Mode: upsert");

  const cfg = tidbConfig();
  const reachable = await probeTcp(cfg.host, cfg.port);
  if (!reachable) {
    console.error(
      `Cannot reach ${cfg.host}:${cfg.port}. Check TiDB Cloud allowlist / public endpoint.`,
    );
    process.exit(1);
  }

  let games = [];
  try {
    games = await fetchGamesFromWorker();
    console.log(`Worker catalog: ${games.length} games`);
  } catch (err) {
    console.warn(`Worker fetch failed: ${err instanceof Error ? err.message : err}`);
  }
  if (games.length === 0) {
    games = loadStoreCatalogFallback();
    console.log(`Store-catalog fallback: ${games.length} games (metadata only)`);
  }
  if (games.length === 0) {
    console.error("No games to seed. Warm D1 via /api/games-library/sync first.");
    process.exit(1);
  }

  const raUser = process.env.RA_USERNAME?.trim() || "";
  const raKey = process.env.RA_API_KEY?.trim() || "";

  await withMysql2OrFail(cfg, async (conn) => {
    const g = await upsertGames(conn, games);
    console.log(`games upserted: ${g}`);
    if (raUser && raKey) {
      const a = await upsertRaAchievements(conn, games, raUser, raKey);
      console.log(`ra_achievements upserted: ${a}`);
    } else {
      console.log(
        "Skipping ra_achievements (set RA_USERNAME + RA_API_KEY to pull defs).",
      );
    }
  });

  console.log("Done. Verify:");
  console.log(`  curl ${WORKER_ORIGIN}/api/health`);
  console.log(`  curl '${WORKER_ORIGIN}/api/games-library?limit=5'`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
