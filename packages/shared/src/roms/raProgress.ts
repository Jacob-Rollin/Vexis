/**
 * Shared RetroAchievements user-progress Worker contract.
 * Clients call GET /api/ra-progress — never hold RA platform keys.
 * Display on Game Details / Home / Library; hardcore unlocks are also synced
 * into medals via `collectRaHardcoreUnlocks` → Convex `importRaHardcoreBatch`.
 *
 * Note: canonicalize is inlined (not imported) so Node `--experimental-strip-types`
 * tests resolve without `.ts` import extensions. Keep in sync with
 * `raVirtualGameId.ts` / Worker `raLookup.ts`.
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
  /** Linked RetroAchievements username (profiles.ra_username). */
  username: string;
  raGameId: number;
  /**
   * Bypass Worker edge cache — required for mid-play / post-session award sync
   * so new hardcore unlocks are not stuck behind the progress TTL.
   */
  fresh?: boolean;
};

export type RaProgressBadge = {
  id: number;
  title: string;
  description: string;
  points: number;
  /** Absolute https badge art URL. */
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
  /** 0–100 soft completion percent. */
  completionPercent: number;
  userCompletion: string | null;
  userCompletionHardcore: string | null;
  badges: RaProgressBadge[];
  cached: boolean;
  enriched: boolean;
};

/** Packaged / prod Worker origin used when desktop env overrides are unset. */
export const DEFAULT_GAME_METADATA_WORKER_ORIGIN =
  "https://vexis.vexisos.workers.dev";

export function raProgressQuery(params: RaProgressRequest): string {
  const q = new URLSearchParams();
  const user = params.username.trim();
  if (user) q.set("u", user);
  // Decode Connect virtual ids (untested / incompatible hashes) so progress
  // hits the real achievement set — e.g. KI USA → 1100000279 → 279.
  const raGameId = canonicalizeRaGameId(params.raGameId);
  if (raGameId != null) {
    q.set("raGameId", String(raGameId));
  }
  if (params.fresh) q.set("fresh", "1");
  return q.toString();
}

/** Build absolute Worker URL for browser / desktop fetch. */
export function raProgressUrl(
  workerOrigin: string,
  params: RaProgressRequest,
): string {
  const base = workerOrigin.replace(/\/$/, "");
  const query = raProgressQuery(params);
  return `${base}/api/ra-progress${query ? `?${query}` : ""}`;
}

export function emptyRaProgress(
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

/**
 * Absolute https badge URL from RA BadgeName or relative Badge path.
 * Locked (unearned) badges use `_lock` suffix on the CDN when available.
 */
export function raBadgeUrl(
  badgeName: string | undefined | null,
  opts?: { locked?: boolean },
): string | null {
  if (!badgeName || typeof badgeName !== "string") return null;
  const raw = badgeName.trim();
  if (!raw) return null;
  if (/^https?:\/\//i.test(raw) || raw.startsWith("//")) {
    try {
      const u = new URL(raw.startsWith("//") ? `https:${raw}` : raw);
      // Prefer media CDN for Badge art (site host also 200s, but keep one shape).
      if (
        /(^|\.)retroachievements\.org$/i.test(u.hostname) &&
        /^\/Badge\//i.test(u.pathname)
      ) {
        return `https://media.retroachievements.org${u.pathname}${u.search}`;
      }
      return u.toString();
    } catch {
      return raw.startsWith("//") ? `https:${raw}` : raw;
    }
  }
  // Already a /Badge/… path
  if (/^\/?Badge\//i.test(raw)) {
    const path = raw.startsWith("/") ? raw : `/${raw}`;
    return `https://media.retroachievements.org${path}`;
  }
  const id = raw.replace(/\.png$/i, "").replace(/_lock$/i, "");
  if (!id) return null;
  const suffix = opts?.locked ? "_lock" : "";
  return `https://media.retroachievements.org/Badge/${id}${suffix}.png`;
}

/**
 * True when a stored badge URL is the bare-name httpsArtUrl mangling
 * (`media.retroachievements.org/85541`) that 404s / ORB-blocks in browsers.
 */
export function isMangledRaBadgeUrl(
  badgeUrl: string | undefined | null,
): boolean {
  if (!badgeUrl || typeof badgeUrl !== "string") return false;
  const raw = badgeUrl.trim();
  if (!raw) return false;
  try {
    const absolute = raw.startsWith("//") ? `https:${raw}` : raw;
    if (!/^https?:\/\//i.test(absolute)) {
      // Bare BadgeName digits — not yet absolute, but not a usable img src.
      return /^\d+(_lock)?(\.png)?$/i.test(raw);
    }
    const u = new URL(absolute);
    return (
      /(^|\.)retroachievements\.org$/i.test(u.hostname) &&
      /^\/\d+(_lock)?(\.png)?$/i.test(u.pathname)
    );
  } catch {
    return false;
  }
}

/**
 * Heal trophy `badge_url` for `<img>` paint.
 * `httpsArtUrl` mangles bare BadgeNames (`85541` → media host `/85541` 404);
 * always prefer {@link raBadgeUrl}. Also rewrites already-mangled absolute paths.
 */
export function healRaBadgeArtUrl(
  badgeUrl: string | undefined | null,
): string | null {
  if (!badgeUrl || typeof badgeUrl !== "string") return null;
  const raw = badgeUrl.trim();
  if (!raw) return null;
  try {
    const absolute = raw.startsWith("//") ? `https:${raw}` : raw;
    if (/^https?:\/\//i.test(absolute)) {
      const u = new URL(absolute);
      // httpsArtUrl bare-name bug: media.retroachievements.org/85541
      if (
        /(^|\.)retroachievements\.org$/i.test(u.hostname) &&
        /^\/\d+(_lock)?(\.png)?$/i.test(u.pathname)
      ) {
        const id = u.pathname.replace(/^\/+/, "").replace(/\.png$/i, "");
        return raBadgeUrl(id);
      }
    }
  } catch {
    /* fall through */
  }
  return raBadgeUrl(raw);
}
