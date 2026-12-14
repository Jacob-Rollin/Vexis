/**
 * Shared Game Metadata Worker contract.
 * Clients call GET /api/game-metadata — never hold RA / SteamGridDB platform keys.
 */

export type GameMetadataRequest = {
  title?: string | null;
  system?: string | null;
  /** File extension including dot, e.g. `.z64` — helps Libretro pack pick. */
  extension?: string | null;
  md5?: string | null;
  crc32?: string | null;
  raGameId?: number | null;
};

export type GameMetadataResponse = {
  title: string | null;
  system: string | null;
  developer: string | null;
  publisher: string | null;
  genre: string | null;
  year: string | null;
  description: string | null;
  coverUrl: string | null;
  bannerUrl: string | null;
  /**
   * True title-screen / title asset (Libretro Named_Titles or RA ImageTitle).
   * Not a SteamGridDB hero. Used so Game Details can TITLE-badge only real
   * title art — never a gameplay still.
   */
  titleScreenUrl: string | null;
  screenshots: string[];
  raGameId: number | null;
  sources: string[];
  /** True when RA/SGDB platform secrets were available on the Worker. */
  enriched: boolean;
  cached: boolean;
};

export function gameMetadataQuery(params: GameMetadataRequest): string {
  const q = new URLSearchParams();
  if (params.title?.trim()) q.set("title", params.title.trim());
  if (params.system?.trim()) q.set("system", params.system.trim());
  if (params.extension?.trim()) q.set("extension", params.extension.trim());
  if (params.md5?.trim()) q.set("md5", params.md5.trim().toLowerCase());
  if (params.crc32?.trim()) q.set("crc32", params.crc32.trim().toLowerCase());
  if (
    typeof params.raGameId === "number" &&
    Number.isFinite(params.raGameId) &&
    params.raGameId > 0
  ) {
    q.set("raGameId", String(Math.floor(params.raGameId)));
  }
  return q.toString();
}

/** Build absolute Worker URL for browser / desktop fetch. */
export function gameMetadataUrl(
  workerOrigin: string,
  params: GameMetadataRequest,
): string {
  const base = workerOrigin.replace(/\/$/, "");
  const query = gameMetadataQuery(params);
  return `${base}/api/game-metadata${query ? `?${query}` : ""}`;
}

export function emptyGameMetadata(
  partial?: Partial<GameMetadataResponse>,
): GameMetadataResponse {
  return {
    title: null,
    system: null,
    developer: null,
    publisher: null,
    genre: null,
    year: null,
    description: null,
    coverUrl: null,
    bannerUrl: null,
    titleScreenUrl: null,
    screenshots: [],
    raGameId: null,
    sources: [],
    enriched: false,
    cached: false,
    ...partial,
  };
}

const RA_MEDIA_HOST = "https://media.retroachievements.org";
const RA_SITE_HOST = "https://retroachievements.org";

/**
 * Bare RA box-art ids (`001906`, `001906.png`) must live under `/Images/`.
 * Without that prefix the media CDN 404s — desktop web showed letter tiles +
 * broken-image glyphs while Worker metadata already returned good `/Images/` URLs.
 */
function raImageIdFilename(name: string): string | null {
  const m = name.trim().match(/^(\d+)(\.png)?$/i);
  if (!m) return null;
  return `${m[1]}.png`;
}

/**
 * Heal RetroAchievements media paths to absolute URLs.
 * RA APIs often return `/Images/…` (or bare relative paths) that must be
 * prefixed with media.retroachievements.org. Site-hosted `/Images/` http(s)
 * URLs are rewritten onto the media CDN; other http(s) URLs stay untouched.
 */
export function raMediaUrl(path: string | undefined | null): string | null {
  if (!path || typeof path !== "string") return null;
  const p = path.trim();
  if (!p) return null;
  if (/^https?:\/\//i.test(p) || p.startsWith("//")) {
    try {
      const u = new URL(p.startsWith("//") ? `https:${p}` : p);
      if (/(^|\.)retroachievements\.org$/i.test(u.hostname)) {
        // Already a proper Images/ or Badge/ CDN path.
        if (/^\/Images\//i.test(u.pathname) || /^\/Badge\//i.test(u.pathname)) {
          return `${RA_MEDIA_HOST}${u.pathname}${u.search}`;
        }
        // Mangled cover: media…/001906.png (no Images/) → 404 in browsers.
        const bare = raImageIdFilename(u.pathname.replace(/^\/+/, ""));
        if (bare) {
          return `${RA_MEDIA_HOST}/Images/${bare}${u.search}`;
        }
      }
      return u.toString();
    } catch {
      return p.startsWith("//") ? `https:${p}` : p;
    }
  }
  // Site-relative media sometimes omits the host but includes Images/.
  if (/^\/?Images\//i.test(p)) {
    return `${RA_MEDIA_HOST}${p.startsWith("/") ? "" : "/"}${p}`;
  }
  if (/^\/?Badge\//i.test(p)) {
    return `${RA_MEDIA_HOST}${p.startsWith("/") ? "" : "/"}${p}`;
  }
  // Bare numeric box-art id → /Images/<id>.png (not host/<id>.png which 404s).
  const bare = raImageIdFilename(p.replace(/^\/+/, ""));
  if (bare) {
    return `${RA_MEDIA_HOST}/Images/${bare}`;
  }
  if (p.startsWith("/")) {
    return `${RA_MEDIA_HOST}${p}`;
  }
  // Other bare filenames — prefer media CDN.
  return `${RA_MEDIA_HOST}/${p.replace(/^\/+/, "")}`;
}

/**
 * Public cover/banner URL for Cloud sync and web/mobile `<img>` tags.
 * Heals RA-relative paths and site `/Images/` hosts; accepts only http(s).
 * Rejects `vexis-art://`, `file://`, and other local schemes that desktop
 * uses for cached art.
 */
export function httpsArtUrl(path: string | undefined | null): string | null {
  if (!path || typeof path !== "string") return null;
  const p = path.trim();
  if (!p) return null;
  // Local / custom schemes are never browser-loadable.
  if (/^[a-z][a-z0-9+.-]*:/i.test(p) && !/^https?:/i.test(p)) return null;
  const healed = raMediaUrl(p);
  if (!healed || !/^https?:\/\//i.test(healed)) return null;
  return healed.slice(0, 2048);
}

/** True when the string is (or heals to) a public http(s) art URL. */
export function isPublicHttpsUrl(path: string | undefined | null): boolean {
  return httpsArtUrl(path) != null;
}

/**
 * True when a stored cover looks like the pre-heal mangled CDN shape
 * (`media…/001906.png` without `/Images/`) that 404s in browsers.
 * Durable client caches can pin this shape for 365d — treat as a miss.
 */
export function isMangledRaCoverUrl(
  path: string | undefined | null,
): boolean {
  if (!path || typeof path !== "string") return false;
  const raw = path.trim();
  if (!raw) return false;
  // Bare numeric box-art id (not yet absolute).
  if (/^\d+(\.png)?$/i.test(raw.replace(/^\/+/, ""))) return true;
  try {
    const absolute = raw.startsWith("//") ? `https:${raw}` : raw;
    if (!/^https?:\/\//i.test(absolute)) return false;
    const u = new URL(absolute);
    if (!/(^|\.)retroachievements\.org$/i.test(u.hostname)) return false;
    if (/^\/Images\//i.test(u.pathname) || /^\/Badge\//i.test(u.pathname)) {
      return false;
    }
    return raImageIdFilename(u.pathname.replace(/^\/+/, "")) != null;
  } catch {
    return false;
  }
}

/**
 * True title-screen / title asset URLs for Game Details TITLE badges.
 * Libretro Named_Titles counts by path. RetroAchievements ImageTitle must be
 * passed via titleHints (same CDN path as ImageIngame). SteamGridDB heroes
 * and Named_Snaps / gameplay stills never count.
 */
export function isTitleScreenAssetUrl(
  url: string | null | undefined,
): boolean {
  const healed = httpsArtUrl(url);
  if (!healed) return false;
  try {
    const u = new URL(healed);
    if (/Named_Titles/i.test(u.pathname)) return true;
    if (/steamgriddb\.com/i.test(u.hostname)) return false;
    return false;
  } catch {
    return /Named_Titles/i.test(healed);
  }
}

/**
 * SteamGridDB wide hero CDN URLs (typically 1920×620). Used to upgrade stale
 * Named_Titles banner remotes and force-replace soft-rejected disk caches
 * without ambient-painting https on Home (RGU-470).
 */
export function isSteamGridDbHeroUrl(
  url: string | null | undefined,
): boolean {
  const healed = httpsArtUrl(url);
  if (!healed) return false;
  try {
    const u = new URL(healed);
    if (!/(^|\.)steamgriddb\.com$/i.test(u.hostname)) return false;
    return /\/hero\//i.test(u.pathname);
  } catch {
    return /steamgriddb\.com\/hero\//i.test(healed);
  }
}

/**
 * Whether a remote banner slot can satisfy scrape "has public banner".
 * Libretro Named_Titles must not — those are title screens, not Home heroes.
 */
export function isWideHeroBannerRemoteUrl(
  url: string | null | undefined,
): boolean {
  const healed = httpsArtUrl(url);
  if (!healed) return false;
  return !isTitleScreenAssetUrl(healed);
}

/** Normalize a screenshot / art URL list: heal RA paths, keep http(s) only. */
export function normalizeMediaUrls(
  urls: ReadonlyArray<string | null | undefined> | null | undefined,
  limit = 8,
): string[] {
  if (!urls?.length) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of urls) {
    const healed = httpsArtUrl(raw);
    if (!healed) continue;
    if (seen.has(healed)) continue;
    seen.add(healed);
    out.push(healed);
    if (out.length >= limit) break;
  }
  return out;
}

/** Collapse Libretro regional near-dupes for gallery rails. */
function galleryDedupeKey(url: string): string {
  try {
    const u = new URL(url);
    const file = decodeURIComponent(u.pathname.split("/").pop() || "");
    const stem = file
      .replace(/\.(png|jpe?g|webp|gif)$/i, "")
      .replace(
        /\s*\((?:USA|Europe|Japan|World|En|Fr|De|Es|It|Nl|Pt|Ru|Ko|Zh)[^)]*\)/gi,
        "",
      )
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
    if (/Named_(Snaps|Titles|Boxarts)/i.test(u.pathname) && stem) {
      const kind = /Named_Titles/i.test(u.pathname)
        ? "titles"
        : /Named_Boxarts/i.test(u.pathname)
          ? "box"
          : "snaps";
      return `lr:${kind}:${stem}`;
    }
    return u.href.toLowerCase();
  } catch {
    return url.toLowerCase();
  }
}

/**
 * Game Details gallery: Title first (only when a real title asset exists),
 * then Gameplay, then extras. Never promotes a gameplay still to TITLE.
 */
export function orderGameDetailShots(
  urls: ReadonlyArray<string | null | undefined> | null | undefined,
  titleHints: ReadonlyArray<string | null | undefined> = [],
  limit = 8,
): {
  ordered: string[];
  feature: string[];
  rail: string[];
  titleUrl: string | null;
  gameplayUrl: string | null;
} {
  const raw = normalizeMediaUrls(urls, limit * 2);
  const shots: string[] = [];
  const seenKeys = new Set<string>();
  for (const u of raw) {
    const key = galleryDedupeKey(u);
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    shots.push(u);
    if (shots.length >= limit) break;
  }

  // Caller-supplied title-screen URLs (e.g. Worker titleScreenUrl / RA ImageTitle).
  // Hints are authoritative even when the CDN path looks like a generic RA image.
  const hints = new Set<string>();
  for (const h of titleHints) {
    const healed = httpsArtUrl(h);
    if (healed) hints.add(healed);
  }

  let titleUrl: string | null = null;
  for (const u of shots) {
    if (hints.has(u) || isTitleScreenAssetUrl(u)) {
      titleUrl = u;
      break;
    }
  }

  let gameplayUrl: string | null = null;
  for (const u of shots) {
    if (u === titleUrl) continue;
    if (/Named_Snaps/i.test(u)) {
      gameplayUrl = u;
      break;
    }
  }
  // Prefer a non-title still for Gameplay; never fill TITLE from leftovers.
  if (!gameplayUrl) {
    for (const u of shots) {
      if (u === titleUrl) continue;
      if (hints.has(u) || isTitleScreenAssetUrl(u)) continue;
      gameplayUrl = u;
      break;
    }
  }

  const used = new Set<string>();
  if (titleUrl) used.add(titleUrl);
  if (gameplayUrl) used.add(gameplayUrl);
  const rail = shots.filter((u) => !used.has(u));
  const feature = [titleUrl, gameplayUrl].filter(Boolean) as string[];
  return {
    ordered: [...feature, ...rail],
    feature,
    rail,
    titleUrl,
    gameplayUrl,
  };
}

/** @deprecated Prefer {@link raMediaUrl}; kept for call-site clarity. */
export function raSiteUrl(path: string | undefined | null): string | null {
  const healed = raMediaUrl(path);
  if (!healed) return null;
  if (healed.startsWith(RA_MEDIA_HOST) || healed.startsWith(RA_SITE_HOST)) {
    return healed;
  }
  return healed;
}
