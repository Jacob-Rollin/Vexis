"use node";

import { getAuthUserId } from "@convex-dev/auth/server";
import { makeFunctionReference } from "convex/server";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { action } from "./_generated/server";

// String refs avoid circular `internal` ↔ this module type inference.
const loadLinkContext = makeFunctionReference<"query">(
  "raLinkContext:load",
);
const importRaBatch = makeFunctionReference<"mutation">(
  "medals:importRaHardcoreBatchInternal",
);

const DEFAULT_WORKER =
  process.env.VEXIS_WORKER_ORIGIN?.trim() ||
  "https://vexis.vexisos.workers.dev";

type BatchItem = {
  achievementId: number;
  title: string;
  description?: string;
  points: number;
  badgeUrl?: string | null;
  gameId?: string | null;
  hardcore?: boolean;
};

type WorkerBatchResponse = {
  items?: Array<{
    id: number;
    title?: string;
    description?: string;
    points?: number;
    badgeUrl?: string | null;
    gameId?: number | string | null;
    hardcore?: boolean;
  }>;
  error?: string;
  truncated?: boolean;
};

type RaRecentRow = {
  AchievementID?: number;
  HardcoreMode?: number | string | boolean;
  Title?: string;
  Description?: string;
  Points?: number;
  BadgeName?: string;
  GameID?: number;
};

function badgeUrlFromName(badgeName: string | undefined): string | null {
  if (!badgeName) return null;
  const raw = badgeName.trim();
  if (!raw) return null;
  if (/^https?:\/\//i.test(raw)) return raw;
  if (raw.startsWith("//")) return `https:${raw}`;
  if (/^\/?Badge\//i.test(raw)) {
    const path = raw.startsWith("/") ? raw : `/${raw}`;
    return `https://media.retroachievements.org${path}`;
  }
  const id = raw.replace(/\.png$/i, "").replace(/_lock$/i, "");
  if (!id) return null;
  return `https://media.retroachievements.org/Badge/${id}.png`;
}

function isHardcoreFlag(hc: unknown): boolean {
  return (
    hc === true ||
    hc === 1 ||
    hc === "1" ||
    String(hc).toLowerCase() === "true"
  );
}

function mapWorkerItems(
  items: NonNullable<WorkerBatchResponse["items"]>,
): BatchItem[] {
  return items
    .filter((i) => i.hardcore !== false && Number(i.id) > 0)
    .map((i) => ({
      achievementId: Math.floor(Number(i.id)),
      title: String(i.title || `Achievement ${i.id}`),
      description: i.description ? String(i.description) : undefined,
      points: Number(i.points ?? 0) || 0,
      badgeUrl: i.badgeUrl ?? null,
      gameId: i.gameId != null ? String(i.gameId) : null,
      hardcore: true,
    }));
}

async function fetchFromWorker(
  username: string,
  opts?: { light?: boolean; recentDays?: number },
): Promise<{
  items: BatchItem[];
  truncated: boolean;
}> {
  const q = new URLSearchParams();
  q.set("u", username);
  if (opts?.light) q.set("light", "1");
  if (opts?.recentDays && opts.recentDays > 0) {
    q.set("recentDays", String(Math.floor(opts.recentDays)));
  }
  const url = `${DEFAULT_WORKER}/api/ra-hardcore-batch?${q.toString()}`;
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) return { items: [], truncated: false };
  const data = (await res.json()) as WorkerBatchResponse;
  if (data.error || !data.items?.length) {
    return { items: [], truncated: Boolean(data.truncated) };
  }
  return {
    items: mapWorkerItems(data.items),
    truncated: Boolean(data.truncated),
  };
}

async function fetchFromUserKey(
  username: string,
  apiKey: string,
): Promise<BatchItem[]> {
  const byId = new Map<number, BatchItem>();

  const pushRows = (raw: unknown) => {
    if (!Array.isArray(raw)) return;
    for (const row of raw as RaRecentRow[]) {
      const id = Number(row.AchievementID);
      if (!Number.isFinite(id) || id <= 0) continue;
      if (!isHardcoreFlag(row.HardcoreMode)) continue;
      byId.set(Math.floor(id), {
        achievementId: Math.floor(id),
        title: String(row.Title || `Achievement ${id}`),
        description: row.Description ? String(row.Description) : undefined,
        points: Number(row.Points ?? 0) || 0,
        badgeUrl: badgeUrlFromName(row.BadgeName),
        gameId: row.GameID != null ? String(row.GameID) : null,
        hardcore: true,
      });
    }
  };

  const headers = {
    Accept: "application/json",
    "User-Agent": "VexisConvex/1.0",
  };
  const auth =
    `z=${encodeURIComponent(username)}&y=${encodeURIComponent(apiKey)}` +
    `&u=${encodeURIComponent(username)}`;

  const from = 946684800;
  const to = Math.floor(Date.now() / 1000) + 86400;
  try {
    const betweenUrl =
      `https://retroachievements.org/API/API_GetAchievementsEarnedBetween.php?${auth}` +
      `&f=${from}&t=${to}`;
    const res = await fetch(betweenUrl, { headers });
    if (res.ok) pushRows(await res.json());
  } catch {
    /* fall through */
  }

  try {
    const recentUrl =
      `https://retroachievements.org/API/API_GetUserRecentAchievements.php?${auth}&c=500`;
    const res = await fetch(recentUrl, { headers });
    if (res.ok) pushRows(await res.json());
  } catch {
    /* ignore */
  }

  try {
    const completedUrl =
      `https://retroachievements.org/API/API_GetUserCompletedGames.php?${auth}`;
    const res = await fetch(completedUrl, { headers });
    if (res.ok) {
      const games = (await res.json()) as Array<{
        GameID?: number;
        NumAwardedHardcore?: number | string;
      }>;
      if (Array.isArray(games)) {
        const targets = games
          .map((g) => ({
            id: Math.floor(Number(g.GameID)),
            hc: Number(g.NumAwardedHardcore ?? 0) || 0,
          }))
          .filter((g) => g.id > 0 && g.hc > 0)
          .slice(0, 200);

        for (const game of targets) {
          const progressUrl =
            `https://retroachievements.org/API/API_GetGameInfoAndUserProgress.php?${auth}` +
            `&g=${game.id}`;
          try {
            const pr = await fetch(progressUrl, { headers });
            if (!pr.ok) continue;
            const raw = (await pr.json()) as {
              Achievements?: Record<
                string,
                {
                  ID?: number;
                  Title?: string;
                  Description?: string;
                  Points?: number;
                  BadgeName?: string;
                  DateEarnedHardcore?: string;
                }
              >;
            };
            const map = raw.Achievements;
            if (!map || Array.isArray(map)) continue;
            for (const entry of Object.values(map)) {
              if (!entry?.DateEarnedHardcore) continue;
              const id = Number(entry.ID);
              if (!Number.isFinite(id) || id <= 0) continue;
              byId.set(Math.floor(id), {
                achievementId: Math.floor(id),
                title: String(entry.Title || `Achievement ${id}`),
                description: entry.Description
                  ? String(entry.Description)
                  : undefined,
                points: Number(entry.Points ?? 0) || 0,
                badgeUrl: badgeUrlFromName(entry.BadgeName),
                gameId: String(game.id),
                hardcore: true,
              });
            }
          } catch {
            /* next game */
          }
        }
      }
    }
  } catch {
    /* ignore */
  }

  return [...byId.values()];
}

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    out.push(arr.slice(i, i + size));
  }
  return out;
}

const syncResultValidator = v.object({
  ok: v.boolean(),
  source: v.union(
    v.literal("worker"),
    v.literal("user_key"),
    v.literal("none"),
  ),
  scanned: v.number(),
  awarded: v.number(),
  alreadyHad: v.number(),
  skipped: v.number(),
  vx_score: v.number(),
  sync_level: v.number(),
  truncated: v.optional(v.boolean()),
  awardedMedalIds: v.optional(v.array(v.string())),
  error: v.optional(v.string()),
});

type SyncResult = {
  ok: boolean;
  source: "worker" | "user_key" | "none";
  scanned: number;
  awarded: number;
  alreadyHad: number;
  skipped: number;
  vx_score: number;
  sync_level: number;
  truncated?: boolean;
  awardedMedalIds?: string[];
  error?: string;
};

async function runHardcoreImport(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  loose: any,
  opts: { light?: boolean; recentDays?: number },
): Promise<SyncResult> {
  const userId = (await getAuthUserId(loose)) as Id<"users"> | null;
  if (!userId) {
    return {
      ok: false,
      source: "none",
      scanned: 0,
      awarded: 0,
      alreadyHad: 0,
      skipped: 0,
      vx_score: 0,
      sync_level: 1,
      awardedMedalIds: [],
      error: "Not authenticated",
    };
  }

  const pub = (await loose.runQuery(loadLinkContext, {
    userId,
  })) as {
    ra_username: string | null;
    ra_api_key: string | null;
    vx_score: number;
    sync_level: number;
  } | null;
  if (!pub?.ra_username) {
    return {
      ok: false,
      source: "none",
      scanned: 0,
      awarded: 0,
      alreadyHad: 0,
      skipped: 0,
      vx_score: Number(pub?.vx_score ?? 0),
      sync_level: Number(pub?.sync_level ?? 1),
      awardedMedalIds: [],
      error: "Link a RetroAchievements username first",
    };
  }

  const username = String(pub.ra_username).trim();
  let items: BatchItem[] = [];
  let source: "worker" | "user_key" | "none" = "none";
  let truncated = false;

  const worker = await fetchFromWorker(username, {
    light: opts.light,
    recentDays: opts.recentDays,
  });
  if (worker.items.length) {
    items = worker.items;
    source = "worker";
    truncated = worker.truncated;
  }

  const key = pub.ra_api_key?.trim();
  if (key) {
    // Full key walk only on full import; light path uses recent API only.
    const fromKey = opts.light
      ? await fetchRecentFromUserKey(username, key)
      : await fetchFromUserKey(username, key);
    if (fromKey.length) {
      const byId = new Map<number, BatchItem>();
      for (const item of items) byId.set(item.achievementId, item);
      for (const item of fromKey) byId.set(item.achievementId, item);
      items = [...byId.values()];
      if (source === "none") source = "user_key";
    }
  }

  if (!items.length) {
    return {
      ok: false,
      source,
      scanned: 0,
      awarded: 0,
      alreadyHad: 0,
      skipped: 0,
      vx_score: Number(pub.vx_score ?? 0),
      sync_level: Number(pub.sync_level ?? 1),
      truncated,
      awardedMedalIds: [],
      error:
        "No hardcore unlocks found. Check RA username/key and Worker RA secrets.",
    };
  }

  let awarded = 0;
  let alreadyHad = 0;
  let skipped = 0;
  let vx_score = Number(pub.vx_score ?? 0);
  let sync_level = Number(pub.sync_level ?? 1);
  const awardedMedalIds: string[] = [];

  for (const part of chunk(items, 40)) {
    const result = (await loose.runMutation(importRaBatch, {
      userId,
      items: part,
    })) as {
      awarded: number;
      alreadyHad: number;
      skipped: number;
      vx_score: number;
      sync_level: number;
      awardedMedalIds?: string[];
    };
    awarded += result.awarded;
    alreadyHad += result.alreadyHad;
    skipped += result.skipped;
    vx_score = result.vx_score;
    sync_level = result.sync_level;
    if (result.awardedMedalIds?.length) {
      awardedMedalIds.push(...result.awardedMedalIds);
    }
  }

  return {
    ok: true,
    source,
    scanned: items.length,
    awarded,
    alreadyHad,
    skipped,
    vx_score,
    sync_level,
    truncated,
    awardedMedalIds,
  };
}

/** Recent hardcore only (user-key recent API) — used by light web re-sync. */
async function fetchRecentFromUserKey(
  username: string,
  apiKey: string,
): Promise<BatchItem[]> {
  const byId = new Map<number, BatchItem>();
  const headers = {
    Accept: "application/json",
    "User-Agent": "VexisConvex/1.0",
  };
  const auth =
    `z=${encodeURIComponent(username)}&y=${encodeURIComponent(apiKey)}` +
    `&u=${encodeURIComponent(username)}`;
  try {
    const recentUrl =
      `https://retroachievements.org/API/API_GetUserRecentAchievements.php?${auth}&c=100`;
    const res = await fetch(recentUrl, { headers });
    if (!res.ok) return [];
    const raw = (await res.json()) as RaRecentRow[];
    if (!Array.isArray(raw)) return [];
    for (const row of raw) {
      const id = Number(row.AchievementID);
      if (!Number.isFinite(id) || id <= 0) continue;
      if (!isHardcoreFlag(row.HardcoreMode)) continue;
      byId.set(Math.floor(id), {
        achievementId: Math.floor(id),
        title: String(row.Title || `Achievement ${id}`),
        description: row.Description ? String(row.Description) : undefined,
        points: Number(row.Points ?? 0) || 0,
        badgeUrl: badgeUrlFromName(row.BadgeName),
        gameId: row.GameID != null ? String(row.GameID) : null,
        hardcore: true,
      });
    }
  } catch {
    /* ignore */
  }
  return [...byId.values()];
}

/**
 * After RA link: import all discoverable hardcore unlocks into user_medals
 * with award_key `ra:{id}:hc`. Worker batch first; user key fills gaps.
 */
export const syncHardcoreOnLink = action({
  args: {},
  returns: syncResultValidator,
  handler: async (ctx) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return await runHardcoreImport(ctx as any, {});
  },
});

/**
 * Light re-sync for web on-visit / periodic catch-up: Worker light batch
 * (recent window, no completed-games walk) + optional user-key recent API.
 */
export const syncRecentHardcore = action({
  args: {
    recentDays: v.optional(v.number()),
  },
  returns: syncResultValidator,
  handler: async (ctx, args) => {
    const days = Math.min(90, Math.max(1, Math.floor(args.recentDays ?? 14)));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return await runHardcoreImport(ctx as any, {
      light: true,
      recentDays: days,
    });
  },
});
