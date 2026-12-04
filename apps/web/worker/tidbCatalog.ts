/**
 * Cold catalog reads from TiDB (games + ra_achievements defs).
 * Prefer these when TIDB_* secrets are present; callers fall back to D1.
 */

import { type GamesLibraryEntry } from "./gamesLibraryMap";
import { type TidbEnv, tidbExecute } from "./tidb";

type GamesRow = {
  id: string;
  title: string;
  title_lower: string;
  console_system: string;
  cover_art_url: string | null;
  ra_game_id: number | null;
};

function rowToGamesEntry(row: GamesRow): GamesLibraryEntry | null {
  const id = String(row.id || "").trim();
  const title = String(row.title || "").trim();
  if (!id || !title) return null;
  const ra = Number(row.ra_game_id);
  return {
    id,
    title,
    title_lower: String(row.title_lower || title).toLowerCase(),
    console_system: String(row.console_system ?? "").trim(),
    cover_art_url:
      typeof row.cover_art_url === "string" && row.cover_art_url.trim()
        ? row.cover_art_url.trim()
        : null,
    ra_game_id: Number.isFinite(ra) && ra > 0 ? Math.floor(ra) : null,
  };
}

async function readCatalogSyncedAt(env: TidbEnv): Promise<string | null> {
  const rows = await tidbExecute<{ meta_value: string }>(
    env,
    `SELECT meta_value FROM catalog_meta WHERE meta_key = ? LIMIT 1`,
    ["synced_at"],
  );
  if (!rows || rows.length === 0) return null;
  const v = rows[0]?.meta_value;
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

export async function tidbReadGamesByIds(
  env: TidbEnv,
  ids: string[],
): Promise<{ entries: GamesLibraryEntry[]; syncedAt: string | null } | null> {
  const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))].slice(
    0,
    50,
  );
  if (unique.length === 0) {
    return { entries: [], syncedAt: await readCatalogSyncedAt(env) };
  }
  const placeholders = unique.map(() => "?").join(",");
  const [rows, syncedAt] = await Promise.all([
    tidbExecute<GamesRow>(
      env,
      `SELECT id, title, title_lower, console_system, cover_art_url, ra_game_id
       FROM games WHERE id IN (${placeholders})`,
      unique,
    ),
    readCatalogSyncedAt(env),
  ]);
  if (!rows) return null;
  const entries = rows
    .map(rowToGamesEntry)
    .filter((e): e is GamesLibraryEntry => Boolean(e));
  return { entries, syncedAt };
}

export async function tidbSearchGames(
  env: TidbEnv,
  query: string,
  limit = 10,
): Promise<{ entries: GamesLibraryEntry[]; syncedAt: string | null } | null> {
  const q = query.trim();
  const cap = Math.min(25, Math.max(1, Math.floor(limit) || 10));
  if (!q) return { entries: [], syncedAt: await readCatalogSyncedAt(env) };
  const like = `%${q.toLowerCase().replace(/%/g, "")}%`;
  const [rows, syncedAt] = await Promise.all([
    tidbExecute<GamesRow>(
      env,
      `SELECT id, title, title_lower, console_system, cover_art_url, ra_game_id
       FROM games
       WHERE title_lower LIKE ?
       ORDER BY title ASC
       LIMIT ?`,
      [like, Math.min(50, cap * 3)],
    ),
    readCatalogSyncedAt(env),
  ]);
  if (!rows) return null;
  const needle = q.toLowerCase();
  const entries = rows
    .map(rowToGamesEntry)
    .filter((e): e is GamesLibraryEntry => Boolean(e))
    .filter((e) => e.title_lower.includes(needle))
    .slice(0, cap);
  return { entries, syncedAt };
}

export async function tidbListGames(
  env: TidbEnv,
  limit = 50,
): Promise<{ entries: GamesLibraryEntry[]; syncedAt: string | null } | null> {
  const cap = Math.min(200, Math.max(1, Math.floor(limit) || 50));
  const [rows, syncedAt] = await Promise.all([
    tidbExecute<GamesRow>(
      env,
      `SELECT id, title, title_lower, console_system, cover_art_url, ra_game_id
       FROM games
       ORDER BY title ASC
       LIMIT ?`,
      [cap],
    ),
    readCatalogSyncedAt(env),
  ]);
  if (!rows) return null;
  const entries = rows
    .map(rowToGamesEntry)
    .filter((e): e is GamesLibraryEntry => Boolean(e));
  return { entries, syncedAt };
}

export type RaAchievementDef = {
  id: number;
  ra_game_id: number;
  title: string;
  description: string;
  points: number;
  badge_name: string | null;
  display_order: number;
  flags: number | null;
  type: string | null;
};

type RaAchRow = {
  id: number;
  ra_game_id: number;
  title: string;
  description: string;
  points: number;
  badge_name: string | null;
  display_order: number;
  flags: number | null;
  type: string | null;
};

function rowToRaAchievement(row: RaAchRow): RaAchievementDef | null {
  const id = Math.floor(Number(row.id));
  const raGameId = Math.floor(Number(row.ra_game_id));
  const title = String(row.title || "").trim();
  if (!Number.isFinite(id) || id <= 0 || !Number.isFinite(raGameId) || !title) {
    return null;
  }
  return {
    id,
    ra_game_id: raGameId,
    title,
    description: String(row.description ?? ""),
    points: Math.max(0, Math.floor(Number(row.points ?? 0)) || 0),
    badge_name:
      typeof row.badge_name === "string" && row.badge_name.trim()
        ? row.badge_name.trim()
        : null,
    display_order: Math.floor(Number(row.display_order ?? 0)) || 0,
    flags:
      row.flags == null || !Number.isFinite(Number(row.flags))
        ? null
        : Math.floor(Number(row.flags)),
    type:
      typeof row.type === "string" && row.type.trim() ? row.type.trim() : null,
  };
}

export async function tidbListRaAchievementsByGame(
  env: TidbEnv,
  raGameId: number,
): Promise<{ entries: RaAchievementDef[]; syncedAt: string | null } | null> {
  const gid = Math.floor(Number(raGameId));
  if (!Number.isFinite(gid) || gid <= 0) {
    return { entries: [], syncedAt: await readCatalogSyncedAt(env) };
  }
  const [rows, syncedAt] = await Promise.all([
    tidbExecute<RaAchRow>(
      env,
      `SELECT id, ra_game_id, title, description, points, badge_name,
              display_order, flags, type
       FROM ra_achievements
       WHERE ra_game_id = ?
       ORDER BY display_order ASC, id ASC
       LIMIT 500`,
      [gid],
    ),
    readCatalogSyncedAt(env),
  ]);
  if (!rows) return null;
  const entries = rows
    .map(rowToRaAchievement)
    .filter((e): e is RaAchievementDef => Boolean(e));
  return { entries, syncedAt };
}

export async function tidbReadRaAchievementsByIds(
  env: TidbEnv,
  ids: number[],
): Promise<{ entries: RaAchievementDef[]; syncedAt: string | null } | null> {
  const unique = [
    ...new Set(
      ids
        .map((n) => Math.floor(Number(n)))
        .filter((n) => Number.isFinite(n) && n > 0),
    ),
  ].slice(0, 100);
  if (unique.length === 0) {
    return { entries: [], syncedAt: await readCatalogSyncedAt(env) };
  }
  const placeholders = unique.map(() => "?").join(",");
  const [rows, syncedAt] = await Promise.all([
    tidbExecute<RaAchRow>(
      env,
      `SELECT id, ra_game_id, title, description, points, badge_name,
              display_order, flags, type
       FROM ra_achievements
       WHERE id IN (${placeholders})`,
      unique,
    ),
    readCatalogSyncedAt(env),
  ]);
  if (!rows) return null;
  const entries = rows
    .map(rowToRaAchievement)
    .filter((e): e is RaAchievementDef => Boolean(e));
  return { entries, syncedAt };
}
