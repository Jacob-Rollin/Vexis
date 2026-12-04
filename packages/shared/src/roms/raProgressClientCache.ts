/**
 * Short-lived client cache for Worker `/api/ra-progress`.
 * Unlocked achievements can change — keep TTL short; Worker edge is ~2m
 * (award/post-session paths pass `fresh=1` to bypass entirely).
 * Static game metadata belongs in durable library / Store caches instead.
 *
 * Kept free of relative TS imports so Node strip-types tests and `tsc` both work.
 */

export type RaProgressRequest = {
  username: string;
  raGameId: number;
  /** Bypass client + Worker edge cache (post-session / award sync). */
  fresh?: boolean;
};

export type RaProgressBadge = {
  id: number;
  title: string;
  description: string;
  points: number;
  badgeUrl: string;
  earned: boolean;
  earnedHardcore: boolean;
  displayOrder: number;
};

export type RaProgressResponse = {
  raGameId: number;
  username: string;
  title: string | null;
  consoleName: string | null;
  numAchievements: number;
  numAwarded: number;
  numAwardedHardcore: number;
  completionPercent: number;
  userCompletion: string | null;
  userCompletionHardcore: string | null;
  badges: RaProgressBadge[];
  cached: boolean;
  enriched: boolean;
};

/** ~2 minutes — enough to skip reopen/navigate dupes; still picks up new unlocks. */
export const RA_PROGRESS_CLIENT_TTL_MS = 2 * 60 * 1000;

type MemoryEntry = {
  expiresAt: number;
  data: RaProgressResponse;
};

const memory = new Map<string, MemoryEntry>();

function emptyRaProgress(
  partial?: Partial<RaProgressResponse>,
): RaProgressResponse {
  return {
    raGameId: 0,
    username: "",
    title: null,
    consoleName: null,
    numAchievements: 0,
    numAwarded: 0,
    numAwardedHardcore: 0,
    completionPercent: 0,
    userCompletion: null,
    userCompletionHardcore: null,
    badges: [],
    cached: false,
    enriched: false,
    ...partial,
  };
}

function buildRaProgressUrl(
  workerOrigin: string,
  params: RaProgressRequest,
): string {
  const base = workerOrigin.replace(/\/$/, "");
  const q = new URLSearchParams();
  const user = params.username.trim();
  if (user) q.set("u", user);
  if (
    typeof params.raGameId === "number" &&
    Number.isFinite(params.raGameId) &&
    params.raGameId > 0
  ) {
    q.set("raGameId", String(Math.floor(params.raGameId)));
  }
  if (params.fresh) q.set("fresh", "1");
  const query = q.toString();
  return `${base}/api/ra-progress${query ? `?${query}` : ""}`;
}

export function raProgressClientCacheKey(params: RaProgressRequest): string {
  const user = params.username.trim().toLowerCase();
  const id =
    typeof params.raGameId === "number" &&
    Number.isFinite(params.raGameId) &&
    params.raGameId > 0
      ? Math.floor(params.raGameId)
      : 0;
  return `${user}|${id}`;
}

export function readRaProgressClientCache(
  params: RaProgressRequest,
): RaProgressResponse | null {
  const key = raProgressClientCacheKey(params);
  const hit = memory.get(key);
  if (!hit) return null;
  if (hit.expiresAt <= Date.now()) {
    memory.delete(key);
    return null;
  }
  return hit.data;
}

export function writeRaProgressClientCache(
  params: RaProgressRequest,
  data: RaProgressResponse,
): void {
  if (!data || typeof data !== "object") return;
  const key = raProgressClientCacheKey(params);
  memory.set(key, {
    expiresAt: Date.now() + RA_PROGRESS_CLIENT_TTL_MS,
    data: {
      ...emptyRaProgress(),
      ...data,
      badges: Array.isArray(data.badges) ? data.badges : [],
      cached: true,
    },
  });
}

export function clearRaProgressClientCache(): void {
  memory.clear();
}

/** Drop one user+game entry (e.g. after a play session ends). */
export function invalidateRaProgressClientCache(
  params: RaProgressRequest,
): void {
  memory.delete(raProgressClientCacheKey(params));
}

/**
 * Fetch RA progress with in-memory short TTL. Always network after TTL;
 * Convex medal awards remain the unlock source of truth for VX.
 * Pass `fresh: true` (or opts.fresh) to bypass client + Worker edge cache.
 */
export async function fetchRaProgressCached(
  workerOrigin: string,
  params: RaProgressRequest,
  init?: RequestInit & { fresh?: boolean },
): Promise<RaProgressResponse | null> {
  const user = params.username.trim();
  if (
    !user ||
    typeof params.raGameId !== "number" ||
    !Number.isFinite(params.raGameId) ||
    params.raGameId <= 0
  ) {
    return null;
  }
  const fresh = Boolean(params.fresh || init?.fresh);
  if (!fresh) {
    const cached = readRaProgressClientCache(params);
    if (cached) return cached;
  } else {
    invalidateRaProgressClientCache(params);
  }

  const url = buildRaProgressUrl(workerOrigin, {
    username: user,
    raGameId: params.raGameId,
    fresh: fresh || undefined,
  });
  try {
    const { fresh: _freshOpt, ...fetchInit } = init || {};
    void _freshOpt;
    const res = await fetch(url, {
      ...fetchInit,
      cache: fresh ? "no-store" : fetchInit.cache,
      headers: {
        Accept: "application/json",
        ...(fresh ? { "Cache-Control": "no-cache" } : {}),
        ...(fetchInit.headers || {}),
      },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as RaProgressResponse & { error?: string };
    if (!data || typeof data !== "object") return null;
    if (!data.enriched && data.error) return null;
    const normalized: RaProgressResponse = {
      ...emptyRaProgress(),
      ...data,
      badges: Array.isArray(data.badges) ? data.badges : [],
    };
    writeRaProgressClientCache(params, normalized);
    return normalized;
  } catch {
    return null;
  }
}
