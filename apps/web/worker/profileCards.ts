/**
 * D1 profile_card_snapshots — Appwrite profiles → edge snapshot.
 *
 * Cron / POST /api/profile-cards/sync reads Appwrite once, writes D1.
 * GET serves D1 only (no Appwrite on the hot path). Live presence still
 * patches via Appwrite Realtime on the client.
 */

import {
  authorizeLeaderboardSync,
  d1,
  type LeaderboardEnv,
} from "./leaderboard";
import {
  buildProfileCardPageQueries,
  mapAppwriteProfileCardDoc,
  matchProfileSearch,
  PROFILE_CARD_PAGE,
  PROFILE_CARD_SNAPSHOT_LIMIT,
  type AppwriteProfileCardDoc,
  type ProfileCardEntry,
} from "./profileCardsMap";

export type ProfileCardsEnv = LeaderboardEnv;
export type { ProfileCardEntry };
export {
  buildProfileCardPageQueries,
  mapAppwriteProfileCardDoc,
  matchProfileSearch,
} from "./profileCardsMap";

const DEFAULT_ENDPOINT = "https://nyc.cloud.appwrite.io/v1";
const DEFAULT_PROJECT = "6b0cc6c7002339fafca8";
const DEFAULT_DATABASE = "vexis";
const PROFILES = "profiles";

function appwriteConfig(env: ProfileCardsEnv): {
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

async function fetchAppwriteProfilePage(
  env: ProfileCardsEnv,
  cursorAfterId?: string,
): Promise<AppwriteProfileCardDoc[]> {
  const cfg = appwriteConfig(env);
  if (!cfg) throw new Error("APPWRITE_API_KEY missing");

  const url = new URL(
    `${cfg.endpoint}/databases/${cfg.databaseId}/collections/${PROFILES}/documents`,
  );
  for (const q of buildProfileCardPageQueries(PROFILE_CARD_PAGE, cursorAfterId)) {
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
      `Appwrite list profiles failed (${res.status}): ${body.slice(0, 200)}`,
    );
  }

  const payload = (await res.json()) as { documents?: AppwriteProfileCardDoc[] };
  return Array.isArray(payload.documents) ? payload.documents : [];
}

async function fetchAllAppwriteProfiles(
  env: ProfileCardsEnv,
): Promise<ProfileCardEntry[]> {
  const entries: ProfileCardEntry[] = [];
  const seen = new Set<string>();
  let cursor: string | undefined;
  let pages = 0;
  const maxPages = Math.ceil(PROFILE_CARD_SNAPSHOT_LIMIT / PROFILE_CARD_PAGE);

  while (pages < maxPages) {
    const docs = await fetchAppwriteProfilePage(env, cursor);
    pages += 1;
    if (docs.length === 0) break;
    for (const doc of docs) {
      const entry = mapAppwriteProfileCardDoc(doc);
      if (!entry || seen.has(entry.user_id)) continue;
      seen.add(entry.user_id);
      entries.push(entry);
      if (entries.length >= PROFILE_CARD_SNAPSHOT_LIMIT) break;
    }
    if (
      entries.length >= PROFILE_CARD_SNAPSHOT_LIMIT ||
      docs.length < PROFILE_CARD_PAGE
    ) {
      break;
    }
    cursor = docs[docs.length - 1]?.$id;
    if (!cursor) break;
  }
  return entries;
}

export async function syncProfileCardsSnapshot(
  env: ProfileCardsEnv,
): Promise<{ ok: boolean; count: number; error?: string; syncedAt?: string }> {
  const db = d1(env);
  if (!db) {
    return { ok: false, count: 0, error: "vexis-db binding missing" };
  }
  if (!appwriteConfig(env)) {
    return { ok: false, count: 0, error: "APPWRITE_API_KEY missing" };
  }

  try {
    const entries = await fetchAllAppwriteProfiles(env);
    const syncedAt = new Date().toISOString();
    const stmts: D1PreparedStatement[] = [
      db.prepare("DELETE FROM profile_card_snapshots"),
    ];
    for (const e of entries) {
      stmts.push(
        db
          .prepare(
            `INSERT INTO profile_card_snapshots
              (user_id, username, username_lower, display_name, avatar_url, bio,
               status, current_game_title, current_console, ra_username,
               vx_score, sync_level, pinned_medals, banner_theme, favorite_system,
               is_founder, avatar_frame, play_streak_days, last_active_date,
               signature_game_title, signature_game_cover, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            e.user_id,
            e.username,
            e.username_lower,
            e.display_name,
            e.avatar_url,
            e.bio,
            e.status,
            e.current_game_title,
            e.current_console,
            e.ra_username,
            e.vx_score,
            e.sync_level,
            JSON.stringify(e.pinned_medals),
            e.banner_theme,
            e.favorite_system,
            e.is_founder ? 1 : 0,
            e.avatar_frame,
            e.play_streak_days,
            e.last_active_date,
            e.signature_game_title,
            e.signature_game_cover,
            syncedAt,
          ),
      );
    }
    stmts.push(
      db
        .prepare(
          `INSERT INTO profile_card_meta (key, value) VALUES ('synced_at', ?)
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

type ProfileCardRow = {
  user_id: string;
  username: string;
  username_lower: string;
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  status: string;
  current_game_title: string | null;
  current_console: string | null;
  ra_username: string | null;
  vx_score: number;
  sync_level: number;
  pinned_medals: string;
  banner_theme: string;
  favorite_system: string | null;
  is_founder: number;
  avatar_frame: string | null;
  play_streak_days: number;
  last_active_date: string | null;
  signature_game_title: string | null;
  signature_game_cover: string | null;
};

function rowToEntry(row: ProfileCardRow): ProfileCardEntry | null {
  return mapAppwriteProfileCardDoc({
    $id: row.user_id,
    user_id: row.user_id,
    username: row.username,
    display_name: row.display_name,
    avatar_url: row.avatar_url,
    bio: row.bio,
    status: row.status,
    current_game_title: row.current_game_title,
    current_console: row.current_console,
    ra_username: row.ra_username,
    vx_score: row.vx_score,
    sync_level: row.sync_level,
    pinned_medals: row.pinned_medals,
    banner_theme: row.banner_theme,
    favorite_system: row.favorite_system,
    is_founder: row.is_founder,
    avatar_frame: row.avatar_frame,
    play_streak_days: row.play_streak_days,
    last_active_date: row.last_active_date,
    signature_game_title: row.signature_game_title,
    signature_game_cover: row.signature_game_cover,
  });
}

async function readSyncedAt(env: ProfileCardsEnv): Promise<string | null> {
  const db = d1(env);
  if (!db) return null;
  try {
    const meta = await db
      .prepare(`SELECT value FROM profile_card_meta WHERE key = 'synced_at'`)
      .first<{ value: string }>();
    return meta?.value ?? null;
  } catch {
    return null;
  }
}

export async function readProfileCardsByIds(
  env: ProfileCardsEnv,
  ids: string[],
): Promise<{ entries: ProfileCardEntry[]; syncedAt: string | null } | null> {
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
          `SELECT * FROM profile_card_snapshots WHERE user_id IN (${placeholders})`,
        )
        .bind(...unique)
        .all<ProfileCardRow>(),
      readSyncedAt(env),
    ]);
    const entries = (rowsResult.results ?? [])
      .map(rowToEntry)
      .filter((e): e is ProfileCardEntry => Boolean(e));
    return { entries, syncedAt };
  } catch {
    return null;
  }
}

export async function readProfileCardByUsername(
  env: ProfileCardsEnv,
  username: string,
): Promise<{ entry: ProfileCardEntry | null; syncedAt: string | null } | null> {
  const db = d1(env);
  if (!db) return null;
  const handle = username.trim();
  if (!handle) return { entry: null, syncedAt: await readSyncedAt(env) };

  try {
    const [row, syncedAt] = await Promise.all([
      db
        .prepare(
          `SELECT * FROM profile_card_snapshots
           WHERE username = ? OR username_lower = ?
           LIMIT 1`,
        )
        .bind(handle, handle.toLowerCase())
        .first<ProfileCardRow>(),
      readSyncedAt(env),
    ]);
    return { entry: row ? rowToEntry(row) : null, syncedAt };
  } catch {
    return null;
  }
}

export async function searchProfileCards(
  env: ProfileCardsEnv,
  query: string,
  limit = 8,
): Promise<{ entries: ProfileCardEntry[]; syncedAt: string | null } | null> {
  const db = d1(env);
  if (!db) return null;
  const q = query.trim();
  const cap = Math.min(25, Math.max(1, Math.floor(limit) || 8));
  if (q.length < 2) {
    return { entries: [], syncedAt: await readSyncedAt(env) };
  }

  try {
    const like = `%${q.toLowerCase().replace(/%/g, "")}%`;
    const [rowsResult, syncedAt] = await Promise.all([
      db
        .prepare(
          `SELECT * FROM profile_card_snapshots
           WHERE username_lower LIKE ? OR lower(coalesce(display_name, '')) LIKE ?
           ORDER BY username ASC
           LIMIT ?`,
        )
        .bind(like, like, Math.min(50, cap * 3))
        .all<ProfileCardRow>(),
      readSyncedAt(env),
    ]);
    const entries = (rowsResult.results ?? [])
      .map(rowToEntry)
      .filter((e): e is ProfileCardEntry => Boolean(e))
      .filter((e) => matchProfileSearch(e, q))
      .slice(0, cap);
    return { entries, syncedAt };
  } catch {
    return null;
  }
}

export type ProfileCardsJson = {
  ok: boolean;
  source: "d1";
  entries: ProfileCardEntry[];
  syncedAt: string | null;
  error?: string;
};

export async function buildProfileCardsResponse(
  env: ProfileCardsEnv,
  url: URL,
): Promise<{ status: number; body: ProfileCardsJson }> {
  const idsRaw = (url.searchParams.get("ids") || "").trim();
  const username = (url.searchParams.get("username") || "").trim();
  const q = (url.searchParams.get("q") || "").trim();
  const rawLimit = Number(url.searchParams.get("limit") || "8");
  const limit = Number.isFinite(rawLimit) ? rawLimit : 8;

  if (idsRaw) {
    const ids = idsRaw.split(",").map((s) => s.trim()).filter(Boolean);
    const snap = await readProfileCardsByIds(env, ids);
    if (!snap) {
      return {
        status: 503,
        body: {
          ok: false,
          source: "d1",
          entries: [],
          syncedAt: null,
          error: "profile card snapshot unavailable",
        },
      };
    }
    return {
      status: 200,
      body: {
        ok: true,
        source: "d1",
        entries: snap.entries,
        syncedAt: snap.syncedAt,
      },
    };
  }

  if (username) {
    const snap = await readProfileCardByUsername(env, username);
    if (!snap) {
      return {
        status: 503,
        body: {
          ok: false,
          source: "d1",
          entries: [],
          syncedAt: null,
          error: "profile card snapshot unavailable",
        },
      };
    }
    return {
      status: 200,
      body: {
        ok: true,
        source: "d1",
        entries: snap.entry ? [snap.entry] : [],
        syncedAt: snap.syncedAt,
      },
    };
  }

  if (q) {
    const snap = await searchProfileCards(env, q, limit);
    if (!snap) {
      return {
        status: 503,
        body: {
          ok: false,
          source: "d1",
          entries: [],
          syncedAt: null,
          error: "profile card snapshot unavailable",
        },
      };
    }
    return {
      status: 200,
      body: {
        ok: true,
        source: "d1",
        entries: snap.entries,
        syncedAt: snap.syncedAt,
      },
    };
  }

  return {
    status: 400,
    body: {
      ok: false,
      source: "d1",
      entries: [],
      syncedAt: null,
      error: "provide ids, username, or q",
    },
  };
}

export const authorizeProfileCardsSync = authorizeLeaderboardSync;
