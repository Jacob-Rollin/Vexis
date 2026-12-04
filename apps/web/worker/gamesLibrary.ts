/**
 * Games library catalog — GET prefers TiDB cold warehouse when TIDB_* secrets
 * are set; falls back to D1 games_library_snapshots. Cron / POST sync still
 * writes D1 only (TiDB is seeded offline via infra/tidb/seed-catalog.mjs).
 *
 * Store browse already uses static /store-catalog.json (not this table).
 * user_games ownership stays Convex / Appwrite — never TiDB.
 */

import {
  authorizeLeaderboardSync,
  d1,
  type LeaderboardEnv,
} from "./leaderboard";
import {
  buildGamesLibraryPageQueries,
  GAMES_LIBRARY_PAGE,
  GAMES_LIBRARY_SNAPSHOT_LIMIT,
  mapAppwriteGamesLibraryDoc,
  matchGamesLibrarySearch,
  type AppwriteGamesLibraryDoc,
  type GamesLibraryEntry,
} from "./gamesLibraryMap";
import { hasTidbConfig, type TidbEnv } from "./tidbConfig";
import {
  tidbListGames,
  tidbReadGamesByIds,
  tidbSearchGames,
} from "./tidbCatalog";

export type GamesLibraryEnv = LeaderboardEnv & TidbEnv;
export type { GamesLibraryEntry };
export {
  buildGamesLibraryPageQueries,
  mapAppwriteGamesLibraryDoc,
  matchGamesLibrarySearch,
} from "./gamesLibraryMap";

const DEFAULT_ENDPOINT = "https://nyc.cloud.appwrite.io/v1";
const DEFAULT_PROJECT = "6b0cc6c7002339fafca8";
const DEFAULT_DATABASE = "vexis";
const COL_GAMES = "games_library";

function appwriteConfig(env: GamesLibraryEnv): {
  endpoint: string;
  projectId: string;
  databaseId: string;
  apiKey: string;
} | null {
  const apiKey = env.APPWRITE_API_KEY?.trim() ?? "";
  if (!apiKey) return null;
  return {
    endpoint: (env.APPWRITE_ENDPOINT?.trim() || DEFAULT_ENDPOINT).replace(
      /\/$/,
      "",
    ),
    projectId: env.APPWRITE_PROJECT_ID?.trim() || DEFAULT_PROJECT,
    databaseId: env.APPWRITE_DATABASE_ID?.trim() || DEFAULT_DATABASE,
    apiKey,
  };
}

async function fetchGamesPage(
  env: GamesLibraryEnv,
  cursorAfterId?: string,
): Promise<AppwriteGamesLibraryDoc[]> {
  const cfg = appwriteConfig(env);
  if (!cfg) throw new Error("APPWRITE_API_KEY missing");

  const url = new URL(
    `${cfg.endpoint}/databases/${cfg.databaseId}/collections/${COL_GAMES}/documents`,
  );
  for (const q of buildGamesLibraryPageQueries(
    GAMES_LIBRARY_PAGE,
    cursorAfterId,
  )) {
    url.searchParams.append("queries[]", q);
  }

  const res = await fetch(url.toString(), {
    method: "GET",
    headers: {
      "X-Appwrite-Project": cfg.projectId,
      "X-Appwrite-Key": cfg.apiKey,
      Accept: "application/json",
    },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(
      `Appwrite list games_library failed (${res.status}): ${body.slice(0, 200)}`,
    );
  }

  const payload = (await res.json()) as {
    documents?: AppwriteGamesLibraryDoc[];
  };
  return Array.isArray(payload.documents) ? payload.documents : [];
}

async function fetchAllGames(
  env: GamesLibraryEnv,
): Promise<GamesLibraryEntry[]> {
  const entries: GamesLibraryEntry[] = [];
  const seen = new Set<string>();
  let cursor: string | undefined;
  let pages = 0;
  const maxPages = Math.ceil(GAMES_LIBRARY_SNAPSHOT_LIMIT / GAMES_LIBRARY_PAGE);

  while (pages < maxPages) {
    const docs = await fetchGamesPage(env, cursor);
    pages += 1;
    if (docs.length === 0) break;
    for (const doc of docs) {
      const entry = mapAppwriteGamesLibraryDoc(doc);
      if (!entry || seen.has(entry.id)) continue;
      seen.add(entry.id);
      entries.push(entry);
      if (entries.length >= GAMES_LIBRARY_SNAPSHOT_LIMIT) break;
    }
    if (
      entries.length >= GAMES_LIBRARY_SNAPSHOT_LIMIT ||
      docs.length < GAMES_LIBRARY_PAGE
    ) {
      break;
    }
    cursor = docs[docs.length - 1]?.$id;
    if (!cursor) break;
  }
  return entries;
}

export async function syncGamesLibrarySnapshot(
  env: GamesLibraryEnv,
): Promise<{ ok: boolean; count: number; error?: string; syncedAt?: string }> {
  const db = d1(env);
  if (!db) {
    return { ok: false, count: 0, error: "vexis-db binding missing" };
  }
  if (!appwriteConfig(env)) {
    return { ok: false, count: 0, error: "APPWRITE_API_KEY missing" };
  }

  try {
    const entries = await fetchAllGames(env);
    const syncedAt = new Date().toISOString();
    const stmts: D1PreparedStatement[] = [
      db.prepare("DELETE FROM games_library_snapshots"),
    ];
    for (const e of entries) {
      stmts.push(
        db
          .prepare(
            `INSERT INTO games_library_snapshots
              (id, title, title_lower, console_system, cover_art_url, ra_game_id, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            e.id,
            e.title,
            e.title_lower,
            e.console_system,
            e.cover_art_url,
            e.ra_game_id,
            syncedAt,
          ),
      );
    }
    stmts.push(
      db
        .prepare(
          `INSERT INTO games_library_meta (key, value) VALUES ('synced_at', ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
        )
        .bind(syncedAt),
    );
    await db.batch(stmts);
    return { ok: true, count: entries.length, syncedAt };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, count: 0, error: message };
  }
}

type GamesRow = {
  id: string;
  title: string;
  title_lower: string;
  console_system: string;
  cover_art_url: string | null;
  ra_game_id: number | null;
};

function rowToEntry(row: GamesRow): GamesLibraryEntry | null {
  return mapAppwriteGamesLibraryDoc({
    $id: row.id,
    title: row.title,
    console_system: row.console_system,
    cover_art_url: row.cover_art_url,
    ra_game_id: row.ra_game_id,
  });
}

async function readSyncedAt(env: GamesLibraryEnv): Promise<string | null> {
  const db = d1(env);
  if (!db) return null;
  try {
    const meta = await db
      .prepare(`SELECT value FROM games_library_meta WHERE key = 'synced_at'`)
      .first<{ value: string }>();
    return meta?.value ?? null;
  } catch {
    return null;
  }
}

export async function readGamesLibraryByIds(
  env: GamesLibraryEnv,
  ids: string[],
): Promise<{ entries: GamesLibraryEntry[]; syncedAt: string | null } | null> {
  const db = d1(env);
  if (!db) return null;
  const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))].slice(
    0,
    50,
  );
  if (unique.length === 0) {
    return { entries: [], syncedAt: await readSyncedAt(env) };
  }

  try {
    const placeholders = unique.map(() => "?").join(",");
    const [rowsResult, syncedAt] = await Promise.all([
      db
        .prepare(
          `SELECT id, title, title_lower, console_system, cover_art_url, ra_game_id
           FROM games_library_snapshots WHERE id IN (${placeholders})`,
        )
        .bind(...unique)
        .all<GamesRow>(),
      readSyncedAt(env),
    ]);
    const entries = (rowsResult.results ?? [])
      .map(rowToEntry)
      .filter((e): e is GamesLibraryEntry => Boolean(e));
    return { entries, syncedAt };
  } catch {
    return null;
  }
}

export async function searchGamesLibrarySnapshot(
  env: GamesLibraryEnv,
  query: string,
  limit = 10,
): Promise<{ entries: GamesLibraryEntry[]; syncedAt: string | null } | null> {
  const db = d1(env);
  if (!db) return null;
  const q = query.trim();
  const cap = Math.min(25, Math.max(1, Math.floor(limit) || 10));
  if (!q) return { entries: [], syncedAt: await readSyncedAt(env) };

  try {
    const like = `%${q.toLowerCase().replace(/%/g, "")}%`;
    const [rowsResult, syncedAt] = await Promise.all([
      db
        .prepare(
          `SELECT id, title, title_lower, console_system, cover_art_url, ra_game_id
           FROM games_library_snapshots
           WHERE title_lower LIKE ?
           ORDER BY title ASC
           LIMIT ?`,
        )
        .bind(like, Math.min(50, cap * 3))
        .all<GamesRow>(),
      readSyncedAt(env),
    ]);
    const entries = (rowsResult.results ?? [])
      .map(rowToEntry)
      .filter((e): e is GamesLibraryEntry => Boolean(e))
      .filter((e) => matchGamesLibrarySearch(e, q))
      .slice(0, cap);
    return { entries, syncedAt };
  } catch {
    return null;
  }
}

export async function listGamesLibrarySnapshot(
  env: GamesLibraryEnv,
  limit = 50,
): Promise<{ entries: GamesLibraryEntry[]; syncedAt: string | null } | null> {
  const db = d1(env);
  if (!db) return null;
  const cap = Math.min(200, Math.max(1, Math.floor(limit) || 50));

  try {
    const [rowsResult, syncedAt] = await Promise.all([
      db
        .prepare(
          `SELECT id, title, title_lower, console_system, cover_art_url, ra_game_id
           FROM games_library_snapshots
           ORDER BY title ASC
           LIMIT ?`,
        )
        .bind(cap)
        .all<GamesRow>(),
      readSyncedAt(env),
    ]);
    const entries = (rowsResult.results ?? [])
      .map(rowToEntry)
      .filter((e): e is GamesLibraryEntry => Boolean(e));
    return { entries, syncedAt };
  } catch {
    return null;
  }
}

export type GamesLibrarySource = "tidb" | "d1";

export type GamesLibraryJson = {
  ok: boolean;
  source: GamesLibrarySource;
  entries: GamesLibraryEntry[];
  syncedAt: string | null;
  error?: string;
};

async function resolveGamesLibrarySnap(
  env: GamesLibraryEnv,
  kind: "ids" | "search" | "list",
  opts: { ids?: string[]; q?: string; limit: number },
): Promise<{
  source: GamesLibrarySource;
  entries: GamesLibraryEntry[];
  syncedAt: string | null;
} | null> {
  if (hasTidbConfig(env)) {
    let tidb:
      | { entries: GamesLibraryEntry[]; syncedAt: string | null }
      | null = null;
    if (kind === "ids") {
      tidb = await tidbReadGamesByIds(env, opts.ids ?? []);
    } else if (kind === "search") {
      tidb = await tidbSearchGames(env, opts.q ?? "", opts.limit);
    } else {
      tidb = await tidbListGames(env, opts.limit);
    }
    // Prefer TiDB when rows exist, or when catalog_meta says it was seeded
    // (empty search / by-ids are valid). Unseeded TiDB → fall through to D1.
    if (tidb && (tidb.entries.length > 0 || tidb.syncedAt)) {
      return { source: "tidb", ...tidb };
    }
  }

  let d1Snap:
    | { entries: GamesLibraryEntry[]; syncedAt: string | null }
    | null = null;
  if (kind === "ids") {
    d1Snap = await readGamesLibraryByIds(env, opts.ids ?? []);
  } else if (kind === "search") {
    d1Snap = await searchGamesLibrarySnapshot(env, opts.q ?? "", opts.limit);
  } else {
    d1Snap = await listGamesLibrarySnapshot(env, opts.limit);
  }
  if (!d1Snap) return null;
  return { source: "d1", ...d1Snap };
}

export async function buildGamesLibraryResponse(
  env: GamesLibraryEnv,
  url: URL,
): Promise<{ status: number; body: GamesLibraryJson }> {
  const idsRaw = (url.searchParams.get("ids") || "").trim();
  const q = (url.searchParams.get("q") || "").trim();
  const rawLimit = Number(url.searchParams.get("limit") || "50");
  const limit = Number.isFinite(rawLimit) ? rawLimit : 50;

  if (idsRaw) {
    const ids = idsRaw.split(",").map((s) => s.trim()).filter(Boolean);
    const snap = await resolveGamesLibrarySnap(env, "ids", { ids, limit });
    if (!snap) {
      return {
        status: 503,
        body: {
          ok: false,
          source: "d1",
          entries: [],
          syncedAt: null,
          error: "games library snapshot unavailable",
        },
      };
    }
    return {
      status: 200,
      body: {
        ok: true,
        source: snap.source,
        entries: snap.entries,
        syncedAt: snap.syncedAt,
      },
    };
  }

  if (q) {
    const snap = await resolveGamesLibrarySnap(env, "search", { q, limit });
    if (!snap) {
      return {
        status: 503,
        body: {
          ok: false,
          source: "d1",
          entries: [],
          syncedAt: null,
          error: "games library snapshot unavailable",
        },
      };
    }
    return {
      status: 200,
      body: {
        ok: true,
        source: snap.source,
        entries: snap.entries,
        syncedAt: snap.syncedAt,
      },
    };
  }

  const snap = await resolveGamesLibrarySnap(env, "list", { limit });
  if (!snap) {
    return {
      status: 503,
      body: {
        ok: false,
        source: "d1",
        entries: [],
        syncedAt: null,
        error: "games library snapshot unavailable",
      },
    };
  }
  return {
    status: 200,
    body: {
      ok: true,
      source: snap.source,
      entries: snap.entries,
      syncedAt: snap.syncedAt,
    },
  };
}

export const authorizeGamesLibrarySync = authorizeLeaderboardSync;
