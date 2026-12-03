/**
 * D1 medal_unlock_counts — Appwrite user_medals → anonymized aggregates.
 *
 * Cron / POST sync lists medal_id only (no user_id exposed on GET).
 * Personal ownership stays on Appwrite via listUserMedals.
 */

import {
  authorizeLeaderboardSync,
  d1,
  type LeaderboardEnv,
} from "./leaderboard";
import {
  aggregateUnlockCounts,
  buildUserMedalsPageQueries,
  USER_MEDALS_PAGE,
  USER_MEDALS_SNAPSHOT_LIMIT,
  type AppwriteUserMedalDoc,
  type UnlockCountEntry,
} from "./medalUnlockCountsMap";

export type MedalUnlockCountsEnv = LeaderboardEnv;
export type { UnlockCountEntry };
export {
  aggregateUnlockCounts,
  buildUserMedalsPageQueries,
} from "./medalUnlockCountsMap";

const DEFAULT_ENDPOINT = "https://nyc.cloud.appwrite.io/v1";
const DEFAULT_PROJECT = "6b0cc6c7002339fafca8";
const DEFAULT_DATABASE = "vexis";
const COL_USER_MEDALS = "user_medals";

function appwriteConfig(env: MedalUnlockCountsEnv): {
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

async function fetchUserMedalsPage(
  env: MedalUnlockCountsEnv,
  cursorAfterId?: string,
): Promise<AppwriteUserMedalDoc[]> {
  const cfg = appwriteConfig(env);
  if (!cfg) throw new Error("APPWRITE_API_KEY missing");

  const url = new URL(
    `${cfg.endpoint}/databases/${cfg.databaseId}/collections/${COL_USER_MEDALS}/documents`,
  );
  for (const q of buildUserMedalsPageQueries(USER_MEDALS_PAGE, cursorAfterId)) {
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
      `Appwrite list user_medals failed (${res.status}): ${body.slice(0, 200)}`,
    );
  }

  const payload = (await res.json()) as { documents?: AppwriteUserMedalDoc[] };
  return Array.isArray(payload.documents) ? payload.documents : [];
}

async function fetchAllUserMedalDocs(
  env: MedalUnlockCountsEnv,
): Promise<AppwriteUserMedalDoc[]> {
  const docs: AppwriteUserMedalDoc[] = [];
  let cursor: string | undefined;
  let pages = 0;
  const maxPages = Math.ceil(USER_MEDALS_SNAPSHOT_LIMIT / USER_MEDALS_PAGE);

  while (pages < maxPages) {
    const page = await fetchUserMedalsPage(env, cursor);
    pages += 1;
    if (page.length === 0) break;
    docs.push(...page);
    if (docs.length >= USER_MEDALS_SNAPSHOT_LIMIT || page.length < USER_MEDALS_PAGE) {
      break;
    }
    cursor = page[page.length - 1]?.$id;
    if (!cursor) break;
  }
  return docs.slice(0, USER_MEDALS_SNAPSHOT_LIMIT);
}

export async function syncMedalUnlockCountsSnapshot(
  env: MedalUnlockCountsEnv,
): Promise<{ ok: boolean; count: number; error?: string; syncedAt?: string }> {
  const db = d1(env);
  if (!db) {
    return { ok: false, count: 0, error: "vexis-db binding missing" };
  }
  if (!appwriteConfig(env)) {
    return { ok: false, count: 0, error: "APPWRITE_API_KEY missing" };
  }

  try {
    const docs = await fetchAllUserMedalDocs(env);
    const entries = aggregateUnlockCounts(docs);
    const syncedAt = new Date().toISOString();
    const stmts: D1PreparedStatement[] = [
      db.prepare("DELETE FROM medal_unlock_counts"),
    ];
    for (const e of entries) {
      stmts.push(
        db
          .prepare(
            `INSERT INTO medal_unlock_counts (medal_id, unlock_count, updated_at)
             VALUES (?, ?, ?)`,
          )
          .bind(e.medal_id, e.unlock_count, syncedAt),
      );
    }
    stmts.push(
      db
        .prepare(
          `INSERT INTO medal_unlock_counts_meta (key, value) VALUES ('synced_at', ?)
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

export async function readMedalUnlockCountsSnapshot(
  env: MedalUnlockCountsEnv,
): Promise<{ entries: UnlockCountEntry[]; syncedAt: string | null } | null> {
  const db = d1(env);
  if (!db) return null;

  try {
    const [rowsResult, metaResult] = await Promise.all([
      db
        .prepare(
          `SELECT medal_id, unlock_count
           FROM medal_unlock_counts
           ORDER BY unlock_count DESC, medal_id ASC`,
        )
        .all<{ medal_id: string; unlock_count: number }>(),
      db
        .prepare(
          `SELECT value FROM medal_unlock_counts_meta WHERE key = 'synced_at'`,
        )
        .first<{ value: string }>(),
    ]);

    const entries: UnlockCountEntry[] = (rowsResult.results ?? []).map(
      (row) => ({
        medal_id: row.medal_id,
        unlock_count: Math.max(0, Math.floor(Number(row.unlock_count ?? 0))),
      }),
    );

    return {
      entries,
      syncedAt: metaResult?.value ?? null,
    };
  } catch {
    return null;
  }
}

export type MedalUnlockCountsJson = {
  ok: boolean;
  source: "d1";
  entries: UnlockCountEntry[];
  syncedAt: string | null;
  error?: string;
};

export async function buildMedalUnlockCountsResponse(
  env: MedalUnlockCountsEnv,
): Promise<{ status: number; body: MedalUnlockCountsJson }> {
  const snap = await readMedalUnlockCountsSnapshot(env);
  if (!snap) {
    return {
      status: 503,
      body: {
        ok: false,
        source: "d1",
        entries: [],
        syncedAt: null,
        error: "medal unlock counts unavailable",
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

export const authorizeMedalUnlockCountsSync = authorizeLeaderboardSync;
