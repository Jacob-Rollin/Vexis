/**
 * D1 leaderboard_snapshots — Appwrite profiles → edge snapshot.
 *
 * Cron (or POST /api/leaderboard/sync with API key) reads Appwrite once,
 * writes D1. GET /api/leaderboard serves D1 only (no Appwrite on the hot path).
 */

export interface LeaderboardEnv {
  /** Binding name `vexis-db` (hyphen → bracket access). */
  "vexis-db"?: D1Database;
  APPWRITE_API_KEY?: string;
  APPWRITE_ENDPOINT?: string;
  APPWRITE_PROJECT_ID?: string;
  APPWRITE_DATABASE_ID?: string;
}

export type LeaderboardEntry = {
  id: string;
  user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  vx_score: number;
  sync_level: number;
};

type AppwriteDoc = {
  $id: string;
  user_id?: string;
  username?: string;
  display_name?: string | null;
  avatar_url?: string | null;
  vx_score?: number | null;
  sync_level?: number | null;
};

const DEFAULT_ENDPOINT = "https://nyc.cloud.appwrite.io/v1";
const DEFAULT_PROJECT = "6b0cc6c7002339fafca8";
const DEFAULT_DATABASE = "vexis";
const PROFILES = "profiles";
const SNAPSHOT_LIMIT = 100;

/** Fields mirrored from `PROFILE_LEADERBOARD_SELECT` in packages/shared. */
const LEADERBOARD_SELECT = [
  "user_id",
  "username",
  "display_name",
  "avatar_url",
  "vx_score",
  "sync_level",
] as const;

/**
 * Appwrite Cloud 1.7+ REST queries are JSON strings (SDK `Query.*` encoding),
 * not the legacy `method("attr", value)` form. Matches `appwrite` ^18 Query.toString().
 */
export function awQuery(
  method: string,
  attribute?: string,
  values?: unknown,
): string {
  const body: {
    method: string;
    attribute?: string;
    values?: unknown[];
  } = { method };
  if (attribute !== undefined) body.attribute = attribute;
  if (values !== undefined) {
    body.values = Array.isArray(values) ? values : [values];
  }
  return JSON.stringify(body);
}

/** Same filters as `listVxLeaderboard` in packages/shared (SDK Query.*). */
export function buildLeaderboardListQueries(
  limit = SNAPSHOT_LIMIT,
): string[] {
  return [
    awQuery("greaterThan", "vx_score", 0),
    awQuery("orderDesc", "vx_score"),
    awQuery("select", undefined, [...LEADERBOARD_SELECT]),
    awQuery("limit", undefined, limit),
  ];
}

export function d1(env: LeaderboardEnv): D1Database | null {
  return env["vexis-db"] ?? null;
}

export function hasLeaderboardD1(env: LeaderboardEnv): boolean {
  return Boolean(d1(env));
}

function appwriteConfig(env: LeaderboardEnv): {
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

export function mapAppwriteDocToEntry(doc: AppwriteDoc): LeaderboardEntry | null {
  const userId = String(doc.user_id ?? doc.$id ?? "").trim();
  const username = String(doc.username ?? "").trim();
  const vx = Math.max(0, Math.floor(Number(doc.vx_score ?? 0)));
  if (!userId || !username || vx <= 0) return null;
  return {
    id: doc.$id || userId,
    user_id: userId,
    username,
    display_name:
      typeof doc.display_name === "string" && doc.display_name.trim()
        ? doc.display_name.trim()
        : null,
    avatar_url:
      typeof doc.avatar_url === "string" && doc.avatar_url.trim()
        ? doc.avatar_url.trim()
        : null,
    vx_score: vx,
    sync_level: Math.max(1, Math.floor(Number(doc.sync_level ?? 1))),
  };
}

async function fetchAppwriteLeaderboard(
  env: LeaderboardEnv,
): Promise<LeaderboardEntry[]> {
  const cfg = appwriteConfig(env);
  if (!cfg) {
    throw new Error("APPWRITE_API_KEY missing");
  }

  const url = new URL(
    `${cfg.endpoint}/databases/${cfg.databaseId}/collections/${PROFILES}/documents`,
  );
  for (const q of buildLeaderboardListQueries(SNAPSHOT_LIMIT)) {
    // Appwrite REST accepts repeated `queries[]` (SDK array → form encoding).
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

  const payload = (await res.json()) as { documents?: AppwriteDoc[] };
  const docs = Array.isArray(payload.documents) ? payload.documents : [];
  const entries: LeaderboardEntry[] = [];
  const seen = new Set<string>();
  for (const doc of docs) {
    const entry = mapAppwriteDocToEntry(doc);
    if (!entry || seen.has(entry.user_id)) continue;
    seen.add(entry.user_id);
    entries.push(entry);
  }
  entries.sort((a, b) => b.vx_score - a.vx_score);
  return entries;
}

export async function syncLeaderboardSnapshot(
  env: LeaderboardEnv,
): Promise<{ ok: boolean; count: number; error?: string; syncedAt?: string }> {
  const db = d1(env);
  if (!db) {
    return { ok: false, count: 0, error: "vexis-db binding missing" };
  }
  if (!appwriteConfig(env)) {
    return { ok: false, count: 0, error: "APPWRITE_API_KEY missing" };
  }

  try {
    const entries = await fetchAppwriteLeaderboard(env);
    const syncedAt = new Date().toISOString();
    const stmts: D1PreparedStatement[] = [
      db.prepare("DELETE FROM leaderboard_snapshots"),
    ];
    for (const e of entries) {
      stmts.push(
        db
          .prepare(
            `INSERT INTO leaderboard_snapshots
              (user_id, username, display_name, avatar_url, vx_score, sync_level, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            e.user_id,
            e.username,
            e.display_name,
            e.avatar_url,
            e.vx_score,
            e.sync_level,
            syncedAt,
          ),
      );
    }
    stmts.push(
      db
        .prepare(
          `INSERT INTO leaderboard_meta (key, value) VALUES ('synced_at', ?)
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

export async function readLeaderboardSnapshot(
  env: LeaderboardEnv,
  limit = 20,
): Promise<{
  entries: LeaderboardEntry[];
  syncedAt: string | null;
} | null> {
  const db = d1(env);
  if (!db) return null;

  const cap = Math.min(100, Math.max(1, Math.floor(limit) || 20));
  try {
    const [rowsResult, metaResult] = await Promise.all([
      db
        .prepare(
          `SELECT user_id, username, display_name, avatar_url, vx_score, sync_level
           FROM leaderboard_snapshots
           ORDER BY vx_score DESC
           LIMIT ?`,
        )
        .bind(cap)
        .all<{
          user_id: string;
          username: string;
          display_name: string | null;
          avatar_url: string | null;
          vx_score: number;
          sync_level: number;
        }>(),
      db
        .prepare(`SELECT value FROM leaderboard_meta WHERE key = 'synced_at'`)
        .first<{ value: string }>(),
    ]);

    const entries: LeaderboardEntry[] = (rowsResult.results ?? []).map(
      (row) => ({
        id: row.user_id,
        user_id: row.user_id,
        username: row.username,
        display_name: row.display_name,
        avatar_url: row.avatar_url,
        vx_score: Number(row.vx_score ?? 0),
        sync_level: Math.max(1, Number(row.sync_level ?? 1)),
      }),
    );

    return {
      entries,
      syncedAt: metaResult?.value ?? null,
    };
  } catch {
    // Table missing until migrations apply — treat as unbound.
    return null;
  }
}

export type LeaderboardJson = {
  ok: boolean;
  source: "d1";
  entries: LeaderboardEntry[];
  syncedAt: string | null;
  limit: number;
  error?: string;
};

export async function buildLeaderboardResponse(
  env: LeaderboardEnv,
  limit: number,
): Promise<{ status: number; body: LeaderboardJson }> {
  const snap = await readLeaderboardSnapshot(env, limit);
  if (!snap) {
    return {
      status: 503,
      body: {
        ok: false,
        source: "d1",
        entries: [],
        syncedAt: null,
        limit,
        error: "leaderboard snapshot unavailable",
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
      limit,
    },
  };
}

/** Authorize manual sync with the same Appwrite API key (never logged). */
export function authorizeLeaderboardSync(
  request: Request,
  env: LeaderboardEnv,
): boolean {
  const key = env.APPWRITE_API_KEY?.trim();
  if (!key) return false;
  const auth = request.headers.get("Authorization")?.trim() ?? "";
  if (auth.toLowerCase().startsWith("bearer ") && auth.slice(7).trim() === key) {
    return true;
  }
  const headerKey = request.headers.get("X-Appwrite-Key")?.trim() ?? "";
  return headerKey === key;
}
