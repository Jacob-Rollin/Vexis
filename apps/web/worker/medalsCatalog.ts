/**
 * D1 medals_catalog_snapshots — Appwrite medals_catalog → edge snapshot.
 *
 * Cron (shared with leaderboard) or POST /api/medals-catalog/sync reads
 * Appwrite once, writes D1. GET /api/medals-catalog serves D1 only.
 */

import {
  authorizeLeaderboardSync,
  d1,
  type LeaderboardEnv,
} from "./leaderboard";
import {
  buildMedalsCatalogListQueries,
  mapAppwriteCatalogDoc,
  MEDALS_CATALOG_SNAPSHOT_LIMIT,
  type AppwriteCatalogDoc,
  type CatalogEntry,
} from "./medalsCatalogMap";

export type MedalsCatalogEnv = LeaderboardEnv;
export type { CatalogEntry };
export {
  buildMedalsCatalogListQueries,
  mapAppwriteCatalogDoc,
} from "./medalsCatalogMap";

const DEFAULT_ENDPOINT = "https://nyc.cloud.appwrite.io/v1";
const DEFAULT_PROJECT = "6b0cc6c7002339fafca8";
const DEFAULT_DATABASE = "vexis";
const COL_CATALOG = "medals_catalog";

function appwriteConfig(env: MedalsCatalogEnv): {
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

async function fetchAppwriteCatalog(
  env: MedalsCatalogEnv,
): Promise<CatalogEntry[]> {
  const cfg = appwriteConfig(env);
  if (!cfg) throw new Error("APPWRITE_API_KEY missing");

  const url = new URL(
    `${cfg.endpoint}/databases/${cfg.databaseId}/collections/${COL_CATALOG}/documents`,
  );
  for (const q of buildMedalsCatalogListQueries(MEDALS_CATALOG_SNAPSHOT_LIMIT)) {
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
      `Appwrite list medals_catalog failed (${res.status}): ${body.slice(0, 200)}`,
    );
  }

  const payload = (await res.json()) as { documents?: AppwriteCatalogDoc[] };
  const docs = Array.isArray(payload.documents) ? payload.documents : [];
  const entries: CatalogEntry[] = [];
  const seen = new Set<string>();
  for (const doc of docs) {
    const entry = mapAppwriteCatalogDoc(doc);
    if (!entry || seen.has(entry.id)) continue;
    seen.add(entry.id);
    entries.push(entry);
  }
  return entries;
}

export async function syncMedalsCatalogSnapshot(
  env: MedalsCatalogEnv,
): Promise<{ ok: boolean; count: number; error?: string; syncedAt?: string }> {
  const db = d1(env);
  if (!db) {
    return { ok: false, count: 0, error: "vexis-db binding missing" };
  }
  if (!appwriteConfig(env)) {
    return { ok: false, count: 0, error: "APPWRITE_API_KEY missing" };
  }

  try {
    const entries = await fetchAppwriteCatalog(env);
    const syncedAt = new Date().toISOString();
    const stmts: D1PreparedStatement[] = [
      db.prepare("DELETE FROM medals_catalog_snapshots"),
    ];
    for (const e of entries) {
      stmts.push(
        db
          .prepare(
            `INSERT INTO medals_catalog_snapshots
              (id, unlock_type, game_id, title, description, tier, vx_value, icon_name, is_secret, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            e.id,
            e.unlock_type,
            e.game_id,
            e.title,
            e.description,
            e.tier,
            e.vx_value,
            e.icon_name,
            e.is_secret ? 1 : 0,
            syncedAt,
          ),
      );
    }
    stmts.push(
      db
        .prepare(
          `INSERT INTO medals_catalog_meta (key, value) VALUES ('synced_at', ?)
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

export async function readMedalsCatalogSnapshot(
  env: MedalsCatalogEnv,
): Promise<{ entries: CatalogEntry[]; syncedAt: string | null } | null> {
  const db = d1(env);
  if (!db) return null;

  try {
    const [rowsResult, metaResult] = await Promise.all([
      db
        .prepare(
          `SELECT id, unlock_type, game_id, title, description, tier, vx_value, icon_name, is_secret
           FROM medals_catalog_snapshots
           ORDER BY title ASC
           LIMIT ?`,
        )
        .bind(MEDALS_CATALOG_SNAPSHOT_LIMIT)
        .all<{
          id: string;
          unlock_type: string;
          game_id: string | null;
          title: string;
          description: string;
          tier: string;
          vx_value: number;
          icon_name: string;
          is_secret: number;
        }>(),
      db
        .prepare(
          `SELECT value FROM medals_catalog_meta WHERE key = 'synced_at'`,
        )
        .first<{ value: string }>(),
    ]);

    const entries: CatalogEntry[] = (rowsResult.results ?? [])
      .map((row) =>
        mapAppwriteCatalogDoc({
          $id: row.id,
          unlock_type: row.unlock_type,
          game_id: row.game_id,
          title: row.title,
          description: row.description,
          tier: row.tier,
          vx_value: row.vx_value,
          icon_name: row.icon_name,
          is_secret: row.is_secret,
        }),
      )
      .filter((e): e is CatalogEntry => Boolean(e));

    return {
      entries,
      syncedAt: metaResult?.value ?? null,
    };
  } catch {
    return null;
  }
}

export type MedalsCatalogJson = {
  ok: boolean;
  source: "d1";
  entries: CatalogEntry[];
  syncedAt: string | null;
  error?: string;
};

export async function buildMedalsCatalogResponse(
  env: MedalsCatalogEnv,
): Promise<{ status: number; body: MedalsCatalogJson }> {
  const snap = await readMedalsCatalogSnapshot(env);
  if (!snap || snap.entries.length === 0) {
    return {
      status: 503,
      body: {
        ok: false,
        source: "d1",
        entries: [],
        syncedAt: snap?.syncedAt ?? null,
        error: "medals catalog snapshot unavailable",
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

export const authorizeMedalsCatalogSync = authorizeLeaderboardSync;
