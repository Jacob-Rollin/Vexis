/**
 * Client cache for Worker `/api/ra-progress`.
 *
 * - Short in-memory TTL (~2m) for calm reopens while still picking up unlocks.
 * - Durable last-good (localStorage) for stale-while-revalidate across sessions.
 * - Soft-fail / rate-limit / negative cache returns last-good — never wipe a
 *   successful progress payload (icons + unlock state) on flaky RA/Worker.
 *
 * Kept free of relative value imports so Node strip-types tests and `tsc`
 * both work. Canonicalize is inlined — keep in sync with `raVirtualGameId.ts`.
 */

/** Mirror of canonicalizeRaGameId — Connect virtual id → real set id. */
function canonicalizeRaGameId(id: number | null | undefined): number | null {
  if (id == null) return null;
  let n = Math.floor(Number(id));
  if (!Number.isFinite(n) || n <= 0) return null;
  if (n > 1_200_000_000) n -= 1_200_000_000;
  else if (n > 1_100_000_000) n -= 1_100_000_000;
  else if (n > 1_000_000_000) n -= 1_000_000_000;
  return n > 0 ? n : null;
}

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

/**
 * ~2 minutes — mid-play / post-session warm window after a fresh fetch.
 * Idle catch-up uses {@link RA_PROGRESS_CLIENT_IDLE_TTL_MS} instead.
 */
export const RA_PROGRESS_CLIENT_TTL_MS = 2 * 60 * 1000;

/**
 * ~12 minutes — idle-only positive memory TTL so scrape-driven MedalRuntime
 * restarts and the 15 min idle poll reuse cache instead of edge-missing the
 * Worker between ticks (Free-tier). Mid-play still passes `fresh: true`.
 */
export const RA_PROGRESS_CLIENT_IDLE_TTL_MS = 12 * 60 * 1000;

/**
 * After Worker/RA failure (502/429/network), hold off re-hitting for a bit.
 * Matches Worker negative-cache window so Free-tier storms die quickly.
 */
export const RA_PROGRESS_CLIENT_NEG_TTL_MS = 45 * 1000;

/** Durable last-good across sessions — soft-fail keeps painting this. */
export const RA_PROGRESS_LAST_GOOD_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const RA_PROGRESS_LAST_GOOD_VERSION = "ra-progress-swr-v1";

type MemoryEntry = {
  expiresAt: number;
  data: RaProgressResponse;
};

type NegEntry = {
  expiresAt: number;
};

type LastGoodEnvelope = {
  v: number;
  appVersion: string;
  expiresAt: number;
  data: RaProgressResponse;
};

const memory = new Map<string, MemoryEntry>();
/** Last successful enriched payload — survives memory TTL + soft-fail. */
const lastGood = new Map<string, RaProgressResponse>();
const negative = new Map<string, NegEntry>();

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

function normalizeProgress(data: RaProgressResponse): RaProgressResponse {
  return {
    ...emptyRaProgress(),
    ...data,
    badges: Array.isArray(data.badges) ? data.badges : [],
  };
}

function isUsableProgress(
  data: RaProgressResponse | null | undefined,
): data is RaProgressResponse {
  if (!data || typeof data !== "object") return false;
  // Soft-fail / rate-limit payloads are enriched:false — never last-good.
  return Boolean(data.enriched);
}

function storage(): Storage | null {
  try {
    const g = globalThis as { localStorage?: Storage };
    if (!g.localStorage) return null;
    return g.localStorage;
  } catch {
    return null;
  }
}

function durableKey(cacheKey: string): string {
  return `vexis.swr.raProgress.${cacheKey}`; // pragma: allowlist secret
}

function readDurableLastGood(cacheKey: string): RaProgressResponse | null {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(durableKey(cacheKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LastGoodEnvelope;
    if (!parsed || typeof parsed !== "object") return null;
    if (parsed.appVersion !== RA_PROGRESS_LAST_GOOD_VERSION) return null;
    if (typeof parsed.expiresAt !== "number" || Date.now() >= parsed.expiresAt) {
      store.removeItem(durableKey(cacheKey));
      return null;
    }
    const data = normalizeProgress(parsed.data);
    return isUsableProgress(data) ? data : null;
  } catch {
    return null;
  }
}

function writeDurableLastGood(
  cacheKey: string,
  data: RaProgressResponse,
): void {
  const store = storage();
  if (!store) return;
  try {
    const envelope: LastGoodEnvelope = {
      v: 1,
      appVersion: RA_PROGRESS_LAST_GOOD_VERSION,
      expiresAt: Date.now() + RA_PROGRESS_LAST_GOOD_TTL_MS,
      data: normalizeProgress({ ...data, cached: true }),
    };
    store.setItem(durableKey(cacheKey), JSON.stringify(envelope));
  } catch {
    // Quota / private mode — ignore.
  }
}

function clearDurableLastGood(cacheKey: string): void {
  const store = storage();
  if (!store) return;
  try {
    store.removeItem(durableKey(cacheKey));
  } catch {
    // ignore
  }
}

function buildRaProgressUrl(
  workerOrigin: string,
  params: RaProgressRequest,
): string {
  const base = workerOrigin.replace(/\/$/, "");
  const q = new URLSearchParams();
  const user = params.username.trim();
  if (user) q.set("u", user);
  const raGameId = canonicalizeRaGameId(params.raGameId);
  if (raGameId != null) {
    q.set("raGameId", String(raGameId));
  }
  if (params.fresh) q.set("fresh", "1");
  const query = q.toString();
  return `${base}/api/ra-progress${query ? `?${query}` : ""}`;
}

export function raProgressClientCacheKey(params: RaProgressRequest): string {
  const user = params.username.trim().toLowerCase();
  const id = canonicalizeRaGameId(params.raGameId) ?? 0;
  return `${user}|${id}`;
}

/**
 * Idle harvest gate: when last-good progress shows every hardcore badge is
 * already in the Convex / progressStore unlock set (`ra-{achievementId}`),
 * skip Worker for that raGameId. Mid-play / post-session must still pass
 * `fresh: true` so live unlocks are not stuck behind this gate.
 *
 * No last-good → needs harvest (cannot map achievements → game without it).
 * Empty hardcore set in last-good → skip (nothing to import on idle).
 */
export function idleRaTargetAlreadyInConvex(
  username: string,
  raGameId: number,
  knownUnlockedIds: Iterable<string>,
): boolean {
  const user = username.trim();
  const id = canonicalizeRaGameId(raGameId);
  if (!user || id == null) return false;
  const lastGood = readRaProgressLastGood({ username: user, raGameId: id });
  if (!lastGood) return false;
  const known = new Set(
    [...knownUnlockedIds].map((medalId) => String(medalId || "").trim()),
  );
  const hardcore = (lastGood.badges || []).filter(
    (b) => b.earnedHardcore && Number(b.id) > 0,
  );
  if (hardcore.length === 0) return true;
  return hardcore.every((badge) =>
    known.has(`ra-${Math.floor(Number(badge.id))}`),
  );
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

/**
 * Last successful progress for this user+game (memory, then durable).
 * Used to paint Game Medals immediately and survive soft-fail revalidate.
 */
export function readRaProgressLastGood(
  params: RaProgressRequest,
): RaProgressResponse | null {
  const key = raProgressClientCacheKey(params);
  const mem = lastGood.get(key);
  if (mem && isUsableProgress(mem)) {
    return { ...normalizeProgress(mem), cached: true };
  }
  const durable = readDurableLastGood(key);
  if (durable) {
    lastGood.set(key, durable);
    return { ...durable, cached: true };
  }
  return null;
}

/**
 * Resolve RA badge art URL for an achievement id from in-memory / durable
 * last-good progress. Achievement id ≠ BadgeName — never invent CDN paths
 * from the numeric id alone (Friends Notifications swapped icons).
 * No network — paint-only.
 */
export function peekRaBadgeUrlForAchievement(
  achievementId: number | string | null | undefined,
): string | null {
  const raw =
    typeof achievementId === "string"
      ? achievementId.replace(/^ra-/i, "").trim()
      : achievementId;
  const id = Math.floor(Number(raw));
  if (!Number.isFinite(id) || id <= 0) return null;
  const scan = (data: RaProgressResponse | null | undefined): string | null => {
    if (!data?.badges?.length) return null;
    for (const b of data.badges) {
      if (Math.floor(Number(b.id)) !== id) continue;
      const url = typeof b.badgeUrl === "string" ? b.badgeUrl.trim() : "";
      if (url) return url;
    }
    return null;
  };
  for (const data of lastGood.values()) {
    const hit = scan(data);
    if (hit) return hit;
  }
  for (const entry of memory.values()) {
    const hit = scan(entry.data);
    if (hit) return hit;
  }
  const store = storage();
  if (!store) return null;
  const durablePrefix = durableKey("x").slice(0, -1);
  try {
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (!k || !k.startsWith(durablePrefix)) continue;
      const cacheKey = k.slice(durablePrefix.length);
      const hit = scan(readDurableLastGood(cacheKey));
      if (hit) return hit;
    }
  } catch {
    /* ignore */
  }
  return null;
}

/**
 * Resolve RA game id for an achievement from in-memory / durable last-good
 * progress. Used when peer trophies omit `game_id` so friend Profile medal
 * game badges can still soft-fill / join shelves. No network — paint-only.
 */
export function peekRaGameIdForAchievement(
  achievementId: number | string | null | undefined,
): number | null {
  const raw =
    typeof achievementId === "string"
      ? achievementId.replace(/^ra-/i, "").trim()
      : achievementId;
  const id = Math.floor(Number(raw));
  if (!Number.isFinite(id) || id <= 0) return null;
  const scan = (
    data: RaProgressResponse | null | undefined,
  ): number | null => {
    if (!data?.badges?.length) return null;
    for (const b of data.badges) {
      if (Math.floor(Number(b.id)) !== id) continue;
      return canonicalizeRaGameId(data.raGameId);
    }
    return null;
  };
  for (const data of lastGood.values()) {
    const hit = scan(data);
    if (hit != null) return hit;
  }
  for (const entry of memory.values()) {
    const hit = scan(entry.data);
    if (hit != null) return hit;
  }
  const store = storage();
  if (!store) return null;
  const durablePrefix = durableKey("x").slice(0, -1);
  try {
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (!k || !k.startsWith(durablePrefix)) continue;
      const cacheKey = k.slice(durablePrefix.length);
      const hit = scan(readDurableLastGood(cacheKey));
      if (hit != null) return hit;
    }
  } catch {
    /* ignore */
  }
  return null;
}

/**
 * Friend Profile medals: resolve a game title for an RA game id without a
 * username match. Scans in-memory last-good first, then durable keys ending
 * in `|raGameId`. No network — paint-only.
 */
export function peekRaProgressTitleByGameId(
  raGameId: number | null | undefined,
): string | null {
  const id = canonicalizeRaGameId(raGameId);
  if (id == null) return null;
  const suffix = `|${id}`;
  for (const [key, data] of lastGood) {
    if (!key.endsWith(suffix)) continue;
    const title = data?.title?.trim();
    if (title) return title;
  }
  const store = storage();
  if (!store) return null;
  // durableKey("x") → `${ns}.swr.raProgress.x` — strip the probe char.
  const durablePrefix = durableKey("x").slice(0, -1);
  try {
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (!k || !k.startsWith(durablePrefix)) continue;
      const cacheKey = k.slice(durablePrefix.length);
      if (!cacheKey.endsWith(suffix)) continue;
      const hit = readDurableLastGood(cacheKey);
      const title = hit?.title?.trim();
      if (title) return title;
    }
  } catch {
    /* ignore */
  }
  return null;
}

export function writeRaProgressClientCache(
  params: RaProgressRequest,
  data: RaProgressResponse,
  ttlMs: number = RA_PROGRESS_CLIENT_TTL_MS,
): void {
  if (!data || typeof data !== "object") return;
  if (!isUsableProgress(data)) return;
  const key = raProgressClientCacheKey(params);
  negative.delete(key);
  const normalized = {
    ...normalizeProgress(data),
    cached: true,
  };
  memory.set(key, {
    expiresAt: Date.now() + Math.max(1_000, ttlMs),
    data: normalized,
  });
  lastGood.set(key, normalized);
  writeDurableLastGood(key, normalized);
}

/** Record a failed fetch so callers do not hammer the Worker. */
export function writeRaProgressClientNegative(
  params: RaProgressRequest,
  ttlMs = RA_PROGRESS_CLIENT_NEG_TTL_MS,
): void {
  const key = raProgressClientCacheKey(params);
  negative.set(key, { expiresAt: Date.now() + Math.max(1_000, ttlMs) });
}

export function readRaProgressClientNegative(
  params: RaProgressRequest,
): boolean {
  const key = raProgressClientCacheKey(params);
  const hit = negative.get(key);
  if (!hit) return false;
  if (hit.expiresAt <= Date.now()) {
    negative.delete(key);
    return false;
  }
  return true;
}

export function clearRaProgressClientCache(): void {
  memory.clear();
  negative.clear();
  lastGood.clear();
}

/** Drop one user+game entry (e.g. after a play session ends). */
export function invalidateRaProgressClientCache(
  params: RaProgressRequest,
): void {
  const key = raProgressClientCacheKey(params);
  memory.delete(key);
  negative.delete(key);
  // Keep durable last-good so reopen still paints — only clear short TTL + neg.
}

/** Full wipe including durable last-good (tests / sign-out). */
export function clearRaProgressLastGood(params?: RaProgressRequest): void {
  if (!params) {
    lastGood.clear();
    const store = storage();
    if (!store) return;
    try {
      const prefix = "vexis.swr.raProgress."; // pragma: allowlist secret
      const keys: string[] = [];
      for (let i = 0; i < store.length; i++) {
        const k = store.key(i);
        if (k && k.startsWith(prefix)) keys.push(k);
      }
      for (const k of keys) store.removeItem(k);
    } catch {
      // ignore
    }
    return;
  }
  const key = raProgressClientCacheKey(params);
  lastGood.delete(key);
  clearDurableLastGood(key);
}

/**
 * Fetch RA progress with short memory TTL + durable last-good SWR.
 * Soft-fail / negative / network errors return last-good when available.
 * Pass `fresh: true` to bypass positive memory + Worker edge (post-session);
 * negative storm brake still applies, but last-good still paints.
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
  const stale = readRaProgressLastGood(params);

  if (!fresh) {
    const cached = readRaProgressClientCache(params);
    if (cached) return cached;
  } else {
    // Drop short TTL only — keep last-good for soft-fail paint.
    const key = raProgressClientCacheKey(params);
    memory.delete(key);
  }

  if (readRaProgressClientNegative(params)) {
    return stale;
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
    if (!res.ok) {
      writeRaProgressClientNegative(params);
      return stale;
    }
    const data = (await res.json()) as RaProgressResponse & { error?: string };
    if (!data || typeof data !== "object") {
      writeRaProgressClientNegative(params);
      return stale;
    }
    if (!data.enriched && data.error) {
      writeRaProgressClientNegative(params);
      return stale;
    }
    if (!isUsableProgress(data)) {
      writeRaProgressClientNegative(params);
      return stale;
    }
    const normalized = normalizeProgress(data);
    // Idle (fresh off): longer positive TTL. Mid-play / post-session fresh
    // keeps the short window so the next live poll stays responsive.
    writeRaProgressClientCache(
      params,
      normalized,
      fresh ? RA_PROGRESS_CLIENT_TTL_MS : RA_PROGRESS_CLIENT_IDLE_TTL_MS,
    );
    return normalized;
  } catch {
    writeRaProgressClientNegative(params);
    return stale;
  }
}
