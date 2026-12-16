/**
 * Vexis Worker — static assets + /api/game-metadata + D1 snapshots // pragma: allowlist secret
 * (leaderboard, medals-catalog, profile-cards, medal-unlock-counts,
 * games-library) + optional TiDB cold catalog (games / ra_achievements).
 *
 * Secrets (dashboard / `wrangler secret put`, never Build env):
 *   RA_USERNAME, RA_API_KEY, STEAMGRIDDB_API_KEY, APPWRITE_API_KEY
 *   TIDB_HOST, TIDB_PORT, TIDB_USER, TIDB_PASSWORD, TIDB_DATABASE
 *
 * Assets binding: ASSETS (required once `main` is set).
 * Optional: METADATA_CACHE KV; D1 binding `vexis-db` for snapshots. // pragma: allowlist secret
 * TiDB: when TIDB_* present, catalog GETs prefer TiDB; else D1 / existing.
 */

import {
  cleanRomTitle,
  emptyGameMetadata,
  type GameMetadataResponse,
} from "./metadata";
import {
  canonicalizeRaGameId,
  pickRaGameIdFromList,
  pickSgdbSearchGameId,
  resolveRaConsoleId,
  type RaListGame,
} from "./raLookup";
import { resolveLibretroThumbnailRepo } from "../../../packages/shared/src/roms/libretroThumbnails";
import { fetchWikidataMeta } from "./wikidata";
import {
  authorizeLeaderboardSync,
  buildLeaderboardResponse,
  hasLeaderboardD1,
  syncLeaderboardSnapshot,
} from "./leaderboard";
import {
  authorizeMedalsCatalogSync,
  buildMedalsCatalogResponse,
  syncMedalsCatalogSnapshot,
} from "./medalsCatalog";
import {
  authorizeProfileCardsSync,
  buildProfileCardsResponse,
  syncProfileCardsSnapshot,
} from "./profileCards";
import {
  authorizeMedalUnlockCountsSync,
  buildMedalUnlockCountsResponse,
  syncMedalUnlockCountsSnapshot,
} from "./medalUnlockCounts";
import {
  authorizeGamesLibrarySync,
  buildGamesLibraryResponse,
  syncGamesLibrarySnapshot,
} from "./gamesLibrary";
import { buildRaAchievementsResponse } from "./raAchievementsCatalog";
import {
  authorizeTidbAdmin,
  migrateTidbCatalog,
  seedTidbCatalogFromD1,
} from "./tidbAdmin";
import { hasTidbConfig } from "./tidbConfig";
import {
  RA_PROGRESS_NEG_TTL_SECONDS,
  RA_PROGRESS_USER_RATE_WINDOW_SECONDS,
  raProgressMustHonorNegativeCache,
  raProgressRateExceeded,
  raProgressSoftFailPayload,
} from "./raProgressGuard";

export interface Env {
  ASSETS: Fetcher;
  METADATA_CACHE?: KVNamespace;
  /** D1 — uncomment binding in wrangler.toml after `wrangler d1 create vexis-db`. */ // pragma: allowlist secret
  "vexis-db"?: D1Database; // pragma: allowlist secret
  RA_USERNAME?: string;
  RA_API_KEY?: string;
  STEAMGRIDDB_API_KEY?: string;
  /** Server-only — D1 snapshot cron / sync. Never NEXT_PUBLIC_*. */
  APPWRITE_API_KEY?: string;
  APPWRITE_ENDPOINT?: string;
  APPWRITE_PROJECT_ID?: string;
  APPWRITE_DATABASE_ID?: string;
  /** TiDB Cloud cold catalog — set all four required; PORT optional (default 4000). */
  TIDB_HOST?: string;
  TIDB_PORT?: string;
  TIDB_USER?: string;
  TIDB_PASSWORD?: string;
  TIDB_DATABASE?: string;
}

const CACHE_TTL_SECONDS = 60 * 60 * 24; // 24h
const RELEASES_CACHE_TTL_SECONDS = 60 * 5; // 5m
/**
 * User progress turns over during play — keep edge cache short.
 * Award sync / post-session always pass `fresh=1` to bypass this entirely.
 * Was 15m; that left mid-session unlocks invisible to MedalRuntime polls.
 */
const RA_PROGRESS_CACHE_TTL_SECONDS = 60 * 2; // 2m
const UA = "Vexis/1.0 (worker; personal-library-metadata)"; // pragma: allowlist secret
/** Bump when enrichment shape / sources change so stale KV misses refresh. */
// v9: PS2/system-aware disc matching — sequels no longer collapse to base PS1 art.
const CACHE_KEY_VERSION = "gm:v9";
const RA_PROGRESS_CACHE_VERSION = "rap:v2";

const SYSTEM_EXT: Record<string, string> = {
  nes: ".nes",
  snes: ".sfc",
  n64: ".z64",
  "nintendo 64": ".z64",
  nintendo64: ".z64",
  "ultra 64": ".z64",
  ultra64: ".z64",
  "game boy": ".gb",
  gb: ".gb",
  gbc: ".gbc",
  "game boy color": ".gbc",
  gba: ".gba",
  genesis: ".md",
  megadrive: ".md",
  "mega drive": ".md",
  sms: ".sms",
  "master system": ".sms",
  ps1: ".cue",
  playstation: ".cue",
  "playstation 1": ".cue",
  ps2: ".iso",
  "playstation 2": ".iso",
  psp: ".pbp",
};

function corsHeaders(origin: string | null): HeadersInit {
  return {
    "Access-Control-Allow-Origin": origin || "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers":
      "Content-Type, Accept, Authorization, X-Appwrite-Key",
    "Access-Control-Max-Age": "86400",
  };
}

function jsonResponse(
  body: unknown,
  status: number,
  origin: string | null,
  extra?: HeadersInit,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=300",
      ...corsHeaders(origin),
      ...extra,
    },
  });
}

function cacheKey(url: URL): string {
  const keys = [
    "title",
    "system",
    "extension",
    "md5",
    "crc32",
    "raGameId",
  ] as const;
  const parts = keys
    .map((k) => `${k}=${(url.searchParams.get(k) || "").trim().toLowerCase()}`)
    .join("&");
  return `${CACHE_KEY_VERSION}:${parts}`;
}

function edgeCache(): Cache | null {
  try {
    return (
      (globalThis as { caches?: { default?: Cache } }).caches?.default ?? null
    );
  } catch {
    return null;
  }
}

function edgeCacheRequest(kind: string, key: string): Request {
  return new Request(`https://vexis-edge-cache.internal/${kind}/${key}`); // pragma: allowlist secret
}

async function readEdgeJson<T>(kind: string, key: string): Promise<T | null> {
  try {
    const cache = edgeCache();
    if (!cache) return null;
    const hit = await cache.match(edgeCacheRequest(kind, key));
    if (!hit || !hit.ok) return null;
    return (await hit.json()) as T;
  } catch {
    return null;
  }
}

async function writeEdgeJson(
  kind: string,
  key: string,
  value: unknown,
  ttlSeconds: number,
): Promise<void> {
  try {
    const cache = edgeCache();
    if (!cache) return;
    await cache.put(
      edgeCacheRequest(kind, key),
      new Response(JSON.stringify(value), {
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": `public, max-age=${ttlSeconds}`,
        },
      }),
    );
  } catch {
    // ignore
  }
}

async function readCache(
  env: Env,
  key: string,
): Promise<GameMetadataResponse | null> {
  const fromEdge = await readEdgeJson<GameMetadataResponse>("gm", key);
  if (fromEdge) return fromEdge;
  try {
    if (env.METADATA_CACHE) {
      const raw = await env.METADATA_CACHE.get(key, "text");
      if (raw) return JSON.parse(raw) as GameMetadataResponse;
    }
  } catch {
    // ignore
  }
  return null;
}

async function writeCache(
  env: Env,
  key: string,
  value: GameMetadataResponse,
): Promise<void> {
  await writeEdgeJson("gm", key, value, CACHE_TTL_SECONDS);
  try {
    if (env.METADATA_CACHE) {
      await env.METADATA_CACHE.put(key, JSON.stringify(value), {
        expirationTtl: CACHE_TTL_SECONDS,
      });
    }
  } catch {
    // ignore
  }
}

function libretroCandidates(title: string): string[] {
  const base = title.replace(/[_\.]+/g, " ").replace(/\s+/g, " ").trim();
  if (!base || base.length < 2) return [];
  const regions = [
    "",
    " (USA)",
    " (Europe)",
    " (Japan)",
    " (World)",
    " (USA, Europe)",
    " (Japan, USA)",
  ];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const region of regions) {
    const name = `${base}${region}`;
    if (seen.has(name)) continue;
    seen.add(name);
    out.push(name);
  }
  return out;
}

function libretroUrl(
  repo: string,
  folder: string,
  name: string,
): string {
  return `https://raw.githubusercontent.com/libretro-thumbnails/${repo}/master/${folder}/${encodeURIComponent(`${name}.png`)}`;
}

async function headOk(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, {
      method: "HEAD",
      headers: { "User-Agent": UA },
    });
    if (res.ok) return true;
    if (res.status === 403 || res.status === 405) {
      const get = await fetch(url, {
        method: "GET",
        headers: { "User-Agent": UA, Range: "bytes=0-0" },
      });
      return get.ok || get.status === 206;
    }
  } catch {
    // offline
  }
  return false;
}

async function tryLibretro(
  title: string,
  extension: string,
  folder: "Named_Boxarts" | "Named_Titles" | "Named_Snaps",
  system: string | null,
): Promise<string | null> {
  const repo = resolveLibretroThumbnailRepo(extension, system);
  if (!repo) return null;
  for (const name of libretroCandidates(title)) {
    const url = libretroUrl(repo, folder, name);
    if (await headOk(url)) return url;
  }
  return null;
}

/**
 * Libretro Named_Snaps are region-suffixed near-dupes (USA/Japan/Europe of the
 * same title). Prefer a single best hit — blank → USA → World → Europe → Japan —
 * rather than padding the gallery with regional clones.
 */
async function tryLibretroSnaps(
  title: string,
  extension: string,
  system: string | null,
  limit = 1,
): Promise<string[]> {
  const repo = resolveLibretroThumbnailRepo(extension, system);
  if (!repo) return [];
  const out: string[] = [];
  for (const name of libretroCandidates(title)) {
    if (out.length >= limit) break;
    const url = libretroUrl(repo, "Named_Snaps", name);
    if (await headOk(url)) out.push(url);
  }
  return out;
}

async function softRaGameId(md5: string): Promise<number | null> {
  if (!/^[a-f0-9]{32}$/i.test(md5)) return null;
  try {
    const url = `https://retroachievements.org/dorequest.php?r=gameid&m=${encodeURIComponent(md5.toLowerCase())}`;
    const res = await fetch(url, {
      headers: { "User-Agent": UA, Accept: "application/json" },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      Success?: boolean;
      GameID?: number | string;
    };
    if (!data?.Success) return null;
    // Compatible hashes return the real id; untested/incompatible return
    // realId+1.1e9 / +1e9 / +1.2e9. Always store the real set id for medals.
    return canonicalizeRaGameId(Number(data.GameID));
  } catch {
    return null;
  }
}

type RaExtended = {
  Title?: string;
  ConsoleID?: number | string;
  Developer?: string;
  Publisher?: string;
  Genre?: string;
  Released?: string;
  ImageIcon?: string;
  ImageTitle?: string;
  ImageIngame?: string;
  ImageBoxArt?: string;
};

async function fetchRaExtended(
  env: Env,
  raGameId: number,
): Promise<RaExtended | null> {
  const user = env.RA_USERNAME?.trim();
  const key = env.RA_API_KEY?.trim();
  if (!user || !key) return null;
  try {
    const url =
      `https://retroachievements.org/API/API_GetGameExtended.php` +
      `?z=${encodeURIComponent(user)}&y=${encodeURIComponent(key)}&i=${raGameId}`;
    const res = await fetch(url, {
      headers: { "User-Agent": UA, Accept: "application/json" },
    });
    if (!res.ok) return null;
    return (await res.json()) as RaExtended;
  } catch {
    return null;
  }
}

async function readCacheText(key: string): Promise<string | null> {
  try {
    // Cloudflare Cache API — works without a KV binding.
    const cache = (globalThis as { caches?: { default?: Cache } }).caches
      ?.default;
    if (!cache) return null;
    const hit = await cache.match(
      new Request(`https://ra-cache.vexis.internal/${key}`), // pragma: allowlist secret
    );
    if (!hit || !hit.ok) return null;
    return await hit.text();
  } catch {
    return null;
  }
}

async function writeCacheText(key: string, value: string): Promise<void> {
  try {
    const cache = (globalThis as { caches?: { default?: Cache } }).caches
      ?.default;
    if (!cache) return;
    await cache.put(
      new Request(`https://ra-cache.vexis.internal/${key}`), // pragma: allowlist secret
      new Response(value, {
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": `public, max-age=${CACHE_TTL_SECONDS}`,
        },
      }),
    );
  } catch {
    // ignore
  }
}

/**
 * Title → RA game id via GetGameList for the mapped console.
 * Requires secrets. List responses are Cache-API cached (docs: aggressively cache).
 */
async function softRaGameIdByTitle(
  env: Env,
  title: string,
  consoleId: number,
): Promise<number | null> {
  const user = env.RA_USERNAME?.trim();
  const key = env.RA_API_KEY?.trim();
  if (!user || !key || !title.trim()) return null;

  const listCacheKey = `ra-gamelist:f1:c${consoleId}`;
  let games: RaListGame[] | null = null;

  const cached = await readCacheText(listCacheKey);
  if (cached) {
    try {
      games = JSON.parse(cached) as RaListGame[];
    } catch {
      games = null;
    }
  }

  if (!games) {
    try {
      // f=1 → games with achievements only (smaller + better catalog quality).
      const url =
        `https://retroachievements.org/API/API_GetGameList.php` +
        `?z=${encodeURIComponent(user)}&y=${encodeURIComponent(key)}` +
        `&i=${consoleId}&f=1`;
      const res = await fetch(url, {
        headers: { "User-Agent": UA, Accept: "application/json" },
      });
      if (!res.ok) return null;
      const data = (await res.json()) as RaListGame[] | { Success?: boolean };
      if (!Array.isArray(data)) return null;
      games = data;
      await writeCacheText(listCacheKey, JSON.stringify(games));
    } catch {
      return null;
    }
  }

  return pickRaGameIdFromList(games, title);
}

function raMediaUrl(path: string | undefined | null): string | null {
  if (!path || typeof path !== "string") return null;
  const p = path.trim();
  if (!p) return null;
  if (/^https?:\/\//i.test(p)) return p;
  if (p.startsWith("//")) return `https:${p}`;
  return `https://media.retroachievements.org${p.startsWith("/") ? "" : "/"}${p}`;
}

type SgdbGrid = { url?: string; thumb?: string };

function sgdbImageUrl(entry: SgdbGrid | undefined): string | null {
  if (!entry) return null;
  const url = entry.url || entry.thumb;
  return typeof url === "string" && url.trim() ? url.trim() : null;
}

/**
 * SteamGridDB has no screenshots endpoint (grids/heroes/logos/icons only).
 * Heroes → bannerUrl only; never stuff heroes into screenshots.
 */
async function fetchSteamGridDb(
  env: Env,
  title: string,
): Promise<{ cover: string | null; banner: string | null }> {
  const key = env.STEAMGRIDDB_API_KEY?.trim();
  if (!key || !title.trim()) {
    return { cover: null, banner: null };
  }
  const headers = {
    Authorization: `Bearer ${key}`,
    "User-Agent": UA,
    Accept: "application/json",
  };
  try {
    const searchUrl = `https://www.steamgriddb.com/api/v2/search/autocomplete/${encodeURIComponent(title.trim())}`;
    const searchRes = await fetch(searchUrl, { headers });
    if (!searchRes.ok) return { cover: null, banner: null };
    const searchJson = (await searchRes.json()) as {
      success?: boolean;
      data?: Array<{ id?: number; name?: string }>;
    };
    const gameId = pickSgdbSearchGameId(searchJson?.data, title);
    if (!gameId) return { cover: null, banner: null };

    const [gridsRes, heroesRes] = await Promise.all([
      fetch(
        `https://www.steamgriddb.com/api/v2/grids/game/${gameId}?dimensions=600x900`,
        { headers },
      ),
      fetch(
        `https://www.steamgriddb.com/api/v2/heroes/game/${gameId}?types=static&dimensions=1920x620&limit=1`,
        { headers },
      ),
    ]);

    let cover: string | null = null;
    let banner: string | null = null;

    if (gridsRes.ok) {
      const grids = (await gridsRes.json()) as {
        data?: SgdbGrid[];
      };
      cover = sgdbImageUrl(grids?.data?.[0]);
    }
    if (heroesRes.ok) {
      const heroes = (await heroesRes.json()) as {
        data?: SgdbGrid[];
      };
      banner = sgdbImageUrl(heroes?.data?.[0]);
    }
    return { cover, banner };
  } catch {
    return { cover: null, banner: null };
  }
}

function mergeScreenshotUrls(
  ...groups: Array<string | null | undefined | string[]>
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const group of groups) {
    const list = Array.isArray(group) ? group : group ? [group] : [];
    for (const raw of list) {
      const url = typeof raw === "string" ? raw.trim() : "";
      if (!url || seen.has(url)) continue;
      seen.add(url);
      out.push(url);
      if (out.length >= 8) return out;
    }
  }
  return out;
}

function resolveExtension(
  extension: string | null,
  system: string | null,
): string {
  if (extension?.startsWith(".")) return extension.toLowerCase();
  if (extension) return `.${extension.toLowerCase()}`;
  if (system) {
    const hit = SYSTEM_EXT[system.trim().toLowerCase()];
    if (hit) return hit;
  }
  return "";
}

async function handleGameMetadata(
  request: Request,
  env: Env,
): Promise<Response> {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  if (request.method !== "GET") {
    return jsonResponse({ error: "Method not allowed" }, 405, origin);
  }

  const url = new URL(request.url);
  const rawTitle = (url.searchParams.get("title") || "").trim();
  const title = rawTitle ? cleanRomTitle(rawTitle) || rawTitle : "";
  const system = (url.searchParams.get("system") || "").trim() || null;
  const extension = resolveExtension(
    url.searchParams.get("extension"),
    system,
  );
  const md5 = (url.searchParams.get("md5") || "").trim().toLowerCase();
  const raParam = Number(url.searchParams.get("raGameId") || "");
  let raGameId = canonicalizeRaGameId(
    Number.isFinite(raParam) && raParam > 0 ? Math.floor(raParam) : null,
  );

  if (!title && !md5 && raGameId == null) {
    return jsonResponse(
      { error: "Provide title, md5, or raGameId" },
      400,
      origin,
    );
  }

  const key = cacheKey(url);
  const cached = await readCache(env, key);
  if (cached) {
    return jsonResponse(
      { ...cached, cached: true },
      200,
      origin,
      { "Cache-Control": `public, max-age=${CACHE_TTL_SECONDS}` },
    );
  }

  const hasRaSecrets = Boolean(
    env.RA_USERNAME?.trim() && env.RA_API_KEY?.trim(),
  );
  const hasSgdb = Boolean(env.STEAMGRIDDB_API_KEY?.trim());
  const sources: string[] = [];
  const result = emptyGameMetadata({
    title: title || null,
    system,
    enriched: hasRaSecrets || hasSgdb,
  });

  // Hash is authoritative — override a stale client raGameId from a prior
  // wrong-console title match (PS2 sequels pinned to PS1 base ids).
  if (md5) {
    const fromHash = await softRaGameId(md5);
    if (fromHash) {
      if (raGameId != null && raGameId !== fromHash) {
        sources.push("ra-hash-override");
      } else {
        sources.push("ra-hash");
      }
      raGameId = fromHash;
    }
  }

  const expectedConsoleId = resolveRaConsoleId(extension, system);

  // Title-only clients (smoke / web) never send md5 — resolve via console gamelist.
  if (!raGameId && title && hasRaSecrets) {
    if (expectedConsoleId) {
      raGameId = await softRaGameIdByTitle(env, title, expectedConsoleId);
      if (raGameId) sources.push("ra-title");
    }
  }
  result.raGameId = raGameId;

  // Art roles (do not cross-wire):
  //   cover  = true box art (RA ImageBoxArt → Libretro Named_Boxarts → SGDB grid → RA icon)
  //   banner = true wide hero only (SGDB 1920×620). Named_Titles / RA ImageTitle are
  //            often native-res title screens (e.g. KI SNES 256×224) — keep those in
  //            titleScreenUrl, never Home object-cover heroes (RGU-469).
  //   shots  = RA ImageIngame + ImageTitle, then Libretro Named_Snaps to reach ≥3
  // RA Web API v1 exposes a single ImageIngame; the site Media Library is not public yet.
  let raBoxArt: string | null = null;
  let raIcon: string | null = null;
  let raTitleArt: string | null = null;
  const raShots: string[] = [];

  if (raGameId && hasRaSecrets) {
    let ra = await fetchRaExtended(env, raGameId);
    // Stale client id from wrong console (PS1 id for a PS2 shelf ROM).
    if (ra && expectedConsoleId) {
      const raConsole = Number(ra.ConsoleID);
      if (
        Number.isFinite(raConsole) &&
        raConsole > 0 &&
        raConsole !== expectedConsoleId
      ) {
        sources.push("ra-console-mismatch");
        raGameId = null;
        result.raGameId = null;
        ra = null;
        if (title) {
          const rematch = await softRaGameIdByTitle(
            env,
            title,
            expectedConsoleId,
          );
          if (rematch) {
            raGameId = rematch;
            result.raGameId = rematch;
            sources.push("ra-title-rematch");
            ra = await fetchRaExtended(env, rematch);
          }
        }
      }
    }
    if (ra) {
      sources.push("ra-extended");
      result.title = ra.Title?.trim() || result.title;
      const developer = ra.Developer?.trim();
      const publisher = ra.Publisher?.trim();
      const genre = ra.Genre?.trim();
      if (developer) result.developer = developer;
      if (publisher) result.publisher = publisher;
      if (genre) result.genre = genre;
      if (ra.Released) {
        const y = String(ra.Released).match(/(19|20)\d{2}/);
        result.year = y ? y[0]! : String(ra.Released).slice(0, 16);
      }
      // Prefer short RA labels (e.g. Publisher "Nintendo") over Wikidata studio names.
      if (!result.developer && publisher) {
        result.developer = publisher;
        sources.push("publisher-as-developer");
      }
      raBoxArt = raMediaUrl(ra.ImageBoxArt);
      raIcon = raMediaUrl(ra.ImageIcon);
      raTitleArt = raMediaUrl(ra.ImageTitle);
      const ingame = raMediaUrl(ra.ImageIngame);
      // Title first, then In-Game — matches Game Details Title/Gameplay labels.
      if (raTitleArt) raShots.push(raTitleArt);
      if (ingame && ingame !== raTitleArt) raShots.push(ingame);
    }
  }

  let sgdbCover: string | null = null;
  let sgdbBanner: string | null = null;
  if (title && hasSgdb) {
    const sgdb = await fetchSteamGridDb(env, title);
    sgdbCover = sgdb.cover;
    sgdbBanner = sgdb.banner;
    if (sgdbCover || sgdbBanner) sources.push("steamgriddb");
  }

  let libretroBox: string | null = null;
  let libretroTitleScreen: string | null = null;
  let libretroShots: string[] = [];
  if (title && extension) {
    // Only probe Libretro boxart when RA did not already supply box art.
    if (!raBoxArt) {
      libretroBox = await tryLibretro(
        title,
        extension,
        "Named_Boxarts",
        system,
      );
      if (libretroBox) sources.push("libretro-boxart");
    }
    // Always probe Named_Titles for gallery TITLE detection — even when SGDB
    // owns the wide banner (heroes are not title screens). Soft-reject
    // Named_Titles as Home heroes stays (RGU-469 / prefs).
    libretroTitleScreen = await tryLibretro(
      title,
      extension,
      "Named_Titles",
      system,
    );
    if (libretroTitleScreen) sources.push("libretro-titles");
    // Fill toward ≥3 screenshots. Prefer distinct Libretro snaps when RA
    // only supplied 1–2 frames (ImageIngame ± ImageTitle).
    const needSnaps = Math.max(0, 3 - raShots.length);
    if (needSnaps > 0) {
      libretroShots = await tryLibretroSnaps(
        title,
        extension,
        system,
        needSnaps + 2,
      );
      if (libretroShots.length) sources.push("libretro-snaps");
    }
  }

  // Cover: prefer real box art; SGDB 600x900 grid is Steam-cover style (after box sources).
  result.coverUrl = raBoxArt || libretroBox || sgdbCover || raIcon;
  // Banner: SteamGridDB heroes only. Title screens stay on titleScreenUrl.
  result.bannerUrl = sgdbBanner;
  // Title-screen asset for Game Details TITLE badge (never an SGDB hero).
  result.titleScreenUrl = libretroTitleScreen || raTitleArt;

  // Screenshots: real title asset first (when present), then gameplay stills.
  // Drop RA ImageTitle from the gameplay list whenever a title asset exists so
  // the logo is never also labeled Gameplay. Never stuff SGDB heroes into shots.
  const titleShot = result.titleScreenUrl;
  const gameplayRa = raShots.filter(
    (url) => url !== titleShot && url !== raTitleArt,
  );
  const mergedShots = mergeScreenshotUrls(
    titleShot ? [titleShot, ...gameplayRa] : gameplayRa,
    libretroShots,
  );
  result.screenshots = mergedShots.filter(
    (url) => url !== result.coverUrl && url !== result.bannerUrl,
  );
  if (!result.screenshots.length) {
    result.screenshots = mergedShots;
  }
  // If filtering against cover/banner dropped us below 3, re-merge without filter.
  // Keep titleShot in the list when present so TITLE detection still works.
  if (result.screenshots.length < 3) {
    if (mergedShots.length > result.screenshots.length) {
      result.screenshots = mergedShots;
    }
  }
  // Banner filter may have removed Named_Titles when it also served as banner.
  // Re-attach the title asset so Highlights can still TITLE-badge it.
  if (
    titleShot &&
    !result.screenshots.includes(titleShot) &&
    titleShot !== result.coverUrl
  ) {
    result.screenshots = mergeScreenshotUrls([titleShot], result.screenshots);
  }

  // Wikidata only when RA (incl. publisher-as-developer) left text fields blank.
  // SGDB has no developer field; TheGamesDB would need a new Worker secret (skipped).
  if (
    title &&
    (!result.developer || !result.publisher || !result.genre || !result.year)
  ) {
    const wd = await fetchWikidataMeta(title, system, extension, UA);
    if (wd) {
      let used = false;
      if (!result.developer && wd.developer) {
        result.developer = wd.developer;
        used = true;
      }
      if (!result.publisher && wd.publisher) {
        result.publisher = wd.publisher;
        used = true;
      }
      if (!result.genre && wd.genre) {
        result.genre = wd.genre;
        used = true;
      }
      if (!result.year && wd.year) {
        result.year = wd.year;
        used = true;
      }
      if (used) sources.push("wikidata");
    }
  }

  result.sources = sources;
  result.cached = false;
  await writeCache(env, key, result);
  return jsonResponse(result, 200, origin, {
    "Cache-Control": `public, max-age=${CACHE_TTL_SECONDS}`,
  });
}

/**
 * Thin GitHub releases proxy — 5m edge cache so Updates / download CTAs
 * don't burn Worker subrequests on every page view.
 */
async function handleReleasesLatest(
  request: Request,
): Promise<Response> {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  if (request.method !== "GET") {
    return jsonResponse({ error: "Method not allowed" }, 405, origin);
  }

  const cacheKey = "github:Jacob-Rollin/Vexis:latest"; // pragma: allowlist secret
  const cached = await readEdgeJson<unknown>("releases", cacheKey);
  if (cached) {
    return jsonResponse(cached, 200, origin, {
      "Cache-Control": `public, max-age=${RELEASES_CACHE_TTL_SECONDS}`,
      "X-Vexis-Cache": "HIT", // pragma: allowlist secret
    });
  }

  try {
    const res = await fetch(
      "https://api.github.com/repos/Jacob-Rollin/Vexis/releases/latest", // pragma: allowlist secret
      {
        headers: {
          Accept: "application/vnd.github+json",
          "User-Agent": UA,
          "X-GitHub-Api-Version": "2022-11-28",
        },
      },
    );
    if (!res.ok) {
      return jsonResponse(
        { error: `GitHub ${res.status}` },
        res.status === 404 ? 404 : 502,
        origin,
        { "Cache-Control": "no-store" },
      );
    }
    const raw = (await res.json()) as Record<string, unknown>;
    const assets = Array.isArray(raw.assets)
      ? (raw.assets as Array<Record<string, unknown>>).map((a) => ({
          name: a.name,
          browser_download_url: a.browser_download_url,
          size: a.size,
          content_type: a.content_type,
        }))
      : [];
    const slim = {
      tag_name: raw.tag_name ?? null,
      name: raw.name ?? null,
      published_at: raw.published_at ?? null,
      html_url: raw.html_url ?? null,
      body: typeof raw.body === "string" ? raw.body.slice(0, 4000) : null,
      assets,
      cached: false,
    };
    await writeEdgeJson("releases", cacheKey, slim, RELEASES_CACHE_TTL_SECONDS);
    return jsonResponse(slim, 200, origin, {
      "Cache-Control": `public, max-age=${RELEASES_CACHE_TTL_SECONDS}`,
      "X-Vexis-Cache": "MISS", // pragma: allowlist secret
    });
  } catch {
    return jsonResponse(
      { error: "Could not reach GitHub releases" },
      502,
      origin,
      { "Cache-Control": "no-store" },
    );
  }
}

function normalizeApiPath(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith("/")) {
    return pathname.slice(0, -1);
  }
  return pathname;
}

type RaProgressAchievement = {
  ID?: number;
  Title?: string;
  Description?: string;
  Points?: number;
  BadgeName?: string;
  DisplayOrder?: number;
  DateEarned?: string;
  DateEarnedHardcore?: string;
  type?: string | null;
};

type RaProgressRaw = {
  ID?: number;
  Title?: string;
  ConsoleName?: string;
  NumAchievements?: number;
  NumAwardedToUser?: number;
  NumAwardedToUserHardcore?: number;
  UserCompletion?: string;
  UserCompletionHardcore?: string;
  Achievements?: Record<string, RaProgressAchievement> | [];
};

type RaProgressPayload = {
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
  badges: Array<{
    id: number;
    title: string;
    description: string;
    points: number;
    badgeUrl: string;
    earned: boolean;
    earnedHardcore: boolean;
    displayOrder: number;
  }>;
  cached: boolean;
  enriched: boolean;
};

function parseCompletionPercent(raw: string | null | undefined): number {
  if (!raw || typeof raw !== "string") return 0;
  const n = Number.parseFloat(raw.replace("%", "").trim());
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, n));
}

function raBadgeAbsolute(
  badgeName: string | undefined | null,
  locked: boolean,
): string | null {
  if (!badgeName || typeof badgeName !== "string") return null;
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
  return `https://media.retroachievements.org/Badge/${id}${locked ? "_lock" : ""}.png`;
}

async function fetchRaUserProgress(
  env: Env,
  username: string,
  raGameId: number,
): Promise<RaProgressRaw | null> {
  const z = env.RA_USERNAME?.trim();
  const y = env.RA_API_KEY?.trim();
  if (!z || !y) return null;
  try {
    const url =
      `https://retroachievements.org/API/API_GetGameInfoAndUserProgress.php` +
      `?z=${encodeURIComponent(z)}&y=${encodeURIComponent(y)}` +
      `&u=${encodeURIComponent(username)}&g=${raGameId}`;
    const res = await fetch(url, {
      headers: { "User-Agent": UA, Accept: "application/json" },
    });
    if (!res.ok) return null;
    return (await res.json()) as RaProgressRaw;
  } catch {
    return null;
  }
}

/**
 * GET /api/ra-progress?u=<raUsername>&raGameId=<id>[&fresh=1]
 * Uses Worker RA secrets; edge-cached for display; absolute https badge icons.
 * Clients sync hardcore unlocks via this payload → Convex importRaHardcoreBatch.
 * Pass fresh=1 (or nocache=1) to bypass edge cache after play / for awards.
 */
async function handleRaProgress(
  request: Request,
  env: Env,
): Promise<Response> {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  if (request.method !== "GET") {
    return jsonResponse({ error: "Method not allowed" }, 405, origin);
  }

  const url = new URL(request.url);
  const username = (url.searchParams.get("u") || url.searchParams.get("username") || "")
    .trim()
    .slice(0, 64);
  const raParam = Number(url.searchParams.get("raGameId") || "");
  const raGameId = canonicalizeRaGameId(
    Number.isFinite(raParam) && raParam > 0 ? Math.floor(raParam) : null,
  );
  const freshParam = (
    url.searchParams.get("fresh") ||
    url.searchParams.get("nocache") ||
    ""
  )
    .trim()
    .toLowerCase();
  const bypassCache =
    freshParam === "1" ||
    freshParam === "true" ||
    freshParam === "yes";

  if (!username || raGameId == null) {
    return jsonResponse(
      { error: "Provide u (RA username) and raGameId" },
      400,
      origin,
    );
  }

  const hasRaSecrets = Boolean(
    env.RA_USERNAME?.trim() && env.RA_API_KEY?.trim(),
  );
  if (!hasRaSecrets) {
    return jsonResponse(
      {
        ...({
          raGameId,
          username,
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
        } satisfies RaProgressPayload),
        error: "RA secrets not configured",
      },
      200,
      origin,
      { "Cache-Control": "no-store" },
    );
  }

  const cacheKey = `${RA_PROGRESS_CACHE_VERSION}:${username.toLowerCase()}:${raGameId}`;
  const negKey = `${cacheKey}:neg`;
  const rateKey = `rap-rl:v1:${username.toLowerCase()}`;

  // Per-username soft ceiling — Free Workers die when clients retry 502s.
  const rateHits =
    (await readEdgeJson<{ n: number }>("rap-rl", rateKey))?.n ?? 0;
  if (raProgressRateExceeded(rateHits)) {
    return jsonResponse(
      raProgressSoftFailPayload(
        username,
        raGameId,
        "Rate limited — retry later",
        true,
      ),
      429,
      origin,
      {
        "Cache-Control": `public, max-age=${RA_PROGRESS_NEG_TTL_SECONDS}`,
        "Retry-After": String(RA_PROGRESS_USER_RATE_WINDOW_SECONDS),
        "X-Vexis-Cache": "RATE", // pragma: allowlist secret
      },
    );
  }

  if (!bypassCache) {
    const cached = await readEdgeJson<RaProgressPayload>("rap", cacheKey);
    if (cached) {
      return jsonResponse(
        { ...cached, cached: true },
        200,
        origin,
        {
          "Cache-Control": `public, max-age=${RA_PROGRESS_CACHE_TTL_SECONDS}`,
          "X-Vexis-Cache": "HIT", // pragma: allowlist secret
        },
      );
    }
  }

  // fresh=1 may skip positive cache, but never skip negative — 2026-12-04
  // dogfood burned ~69k Worker req/hr on /api/ra-progress → 502 retry storms.
  if (raProgressMustHonorNegativeCache(bypassCache)) {
    const neg = await readEdgeJson<{ error: string }>("rap-neg", negKey);
    if (neg) {
      return jsonResponse(
        raProgressSoftFailPayload(
          username,
          raGameId,
          neg.error || "Could not load RA progress",
          true,
        ),
        200,
        origin,
        {
          "Cache-Control": `public, max-age=${RA_PROGRESS_NEG_TTL_SECONDS}`,
          "X-Vexis-Cache": "NEG", // pragma: allowlist secret
        },
      );
    }
  }

  await writeEdgeJson(
    "rap-rl",
    rateKey,
    { n: rateHits + 1 },
    RA_PROGRESS_USER_RATE_WINDOW_SECONDS,
  );

  const raw = await fetchRaUserProgress(env, username, raGameId);
  if (!raw) {
    const error = "Could not load RA progress";
    await writeEdgeJson(
      "rap-neg",
      negKey,
      { error },
      RA_PROGRESS_NEG_TTL_SECONDS,
    );
    // Soft 200 (not 502) so clients that ignore status still see enriched:false
    // and our edge negative cache can absorb the retry wave.
    return jsonResponse(
      raProgressSoftFailPayload(username, raGameId, error),
      200,
      origin,
      {
        "Cache-Control": `public, max-age=${RA_PROGRESS_NEG_TTL_SECONDS}`,
        "Retry-After": String(RA_PROGRESS_NEG_TTL_SECONDS),
        "X-Vexis-Cache": "NEG-STORE", // pragma: allowlist secret
      },
    );
  }

  const achMap =
    raw.Achievements && !Array.isArray(raw.Achievements)
      ? raw.Achievements
      : {};
  const badges: RaProgressPayload["badges"] = [];
  for (const entry of Object.values(achMap)) {
    if (!entry || typeof entry !== "object") continue;
    const id = Number(entry.ID);
    if (!Number.isFinite(id) || id <= 0) continue;
    const earned = Boolean(entry.DateEarned || entry.DateEarnedHardcore);
    const earnedHardcore = Boolean(entry.DateEarnedHardcore);
    const badgeUrl = raBadgeAbsolute(entry.BadgeName, !earned);
    if (!badgeUrl) continue;
    badges.push({
      id: Math.floor(id),
      title: String(entry.Title ?? "").slice(0, 128),
      description: String(entry.Description ?? "").slice(0, 512),
      points: Number(entry.Points ?? 0) || 0,
      badgeUrl,
      earned,
      earnedHardcore,
      displayOrder: Number(entry.DisplayOrder ?? 0) || 0,
    });
  }
  badges.sort((a, b) => a.displayOrder - b.displayOrder || a.id - b.id);

  const numAchievements =
    Number(raw.NumAchievements) ||
    badges.length ||
    0;
  const numAwarded = Number(raw.NumAwardedToUser) || 0;
  const numAwardedHardcore = Number(raw.NumAwardedToUserHardcore) || 0;
  const userCompletion =
    typeof raw.UserCompletion === "string" ? raw.UserCompletion : null;
  let completionPercent = parseCompletionPercent(userCompletion);
  if (!completionPercent && numAchievements > 0) {
    completionPercent = Math.round((numAwarded / numAchievements) * 1000) / 10;
  }

  const payload: RaProgressPayload = {
    raGameId,
    username,
    title: typeof raw.Title === "string" ? raw.Title : null,
    consoleName: typeof raw.ConsoleName === "string" ? raw.ConsoleName : null,
    numAchievements,
    numAwarded,
    numAwardedHardcore,
    completionPercent,
    userCompletion,
    userCompletionHardcore:
      typeof raw.UserCompletionHardcore === "string"
        ? raw.UserCompletionHardcore
        : null,
    badges,
    cached: false,
    enriched: true,
  };

  await writeEdgeJson("rap", cacheKey, payload, RA_PROGRESS_CACHE_TTL_SECONDS);
  return jsonResponse(payload, 200, origin, {
    // Fresh award sync must not be re-cached by browsers/CDN as the stale URL.
    "Cache-Control": bypassCache
      ? "no-store"
      : `public, max-age=${RA_PROGRESS_CACHE_TTL_SECONDS}`,
    "X-Vexis-Cache": bypassCache ? "BYPASS" : "MISS", // pragma: allowlist secret
  });
}

type RaHardcoreBatchItem = {
  id: number;
  title: string;
  description: string;
  points: number;
  badgeUrl: string | null;
  gameId: string | null;
  hardcore: true;
};

/**
 * GET /api/ra-hardcore-batch?u=<raUsername>
 * Platform RA secrets → every hardcore unlock we can discover for that user
 * (earned-between + completed-games progress walk). Used by Convex on RA link.
 */
async function handleRaHardcoreBatch(
  request: Request,
  env: Env,
): Promise<Response> {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  if (request.method !== "GET") {
    return jsonResponse({ error: "Method not allowed" }, 405, origin);
  }

  const url = new URL(request.url);
  const username = (
    url.searchParams.get("u") ||
    url.searchParams.get("username") ||
    ""
  )
    .trim()
    .slice(0, 64);
  const light =
    url.searchParams.get("light") === "1" ||
    url.searchParams.get("mode") === "recent";
  const recentDaysRaw = Number(url.searchParams.get("recentDays") || "0");
  const recentDays =
    Number.isFinite(recentDaysRaw) && recentDaysRaw > 0
      ? Math.min(90, Math.floor(recentDaysRaw))
      : light
        ? 14
        : 0;

  if (!username) {
    return jsonResponse({ error: "Provide u (RA username)" }, 400, origin);
  }

  const z = env.RA_USERNAME?.trim();
  const y = env.RA_API_KEY?.trim();
  if (!z || !y) {
    return jsonResponse(
      { username, items: [], error: "RA secrets not configured", truncated: false },
      200,
      origin,
      { "Cache-Control": "no-store" },
    );
  }

  const auth =
    `z=${encodeURIComponent(z)}&y=${encodeURIComponent(y)}` +
    `&u=${encodeURIComponent(username)}`;
  const byId = new Map<number, RaHardcoreBatchItem>();
  let truncated = false;

  const pushBadge = (opts: {
    id: number;
    title?: string;
    description?: string;
    points?: number;
    badgeName?: string;
    gameId?: number | string | null;
  }) => {
    const id = Math.floor(Number(opts.id));
    if (!Number.isFinite(id) || id <= 0) return;
    byId.set(id, {
      id,
      title: String(opts.title || `Achievement ${id}`).slice(0, 128),
      description: String(opts.description || "").slice(0, 512),
      points: Number(opts.points ?? 0) || 0,
      badgeUrl: raBadgeAbsolute(opts.badgeName, false),
      gameId: opts.gameId != null ? String(opts.gameId) : null,
      hardcore: true,
    });
  };

  // 1) Earned-between (full history, or recent window when light=1).
  try {
    const to = Math.floor(Date.now() / 1000) + 86400;
    const from =
      recentDays > 0 ? to - recentDays * 86400 : 946684800;
    const betweenUrl =
      `https://retroachievements.org/API/API_GetAchievementsEarnedBetween.php?${auth}` +
      `&f=${from}&t=${to}`;
    const res = await fetch(betweenUrl, {
      headers: { "User-Agent": UA, Accept: "application/json" },
    });
    if (res.ok) {
      const raw = (await res.json()) as Array<{
        AchievementID?: number;
        HardcoreMode?: number | string | boolean;
        Title?: string;
        Description?: string;
        Points?: number;
        BadgeName?: string;
        GameID?: number;
      }>;
      if (Array.isArray(raw)) {
        for (const row of raw) {
          const hc = row.HardcoreMode;
          const hardcore =
            hc === true ||
            hc === 1 ||
            hc === "1" ||
            String(hc).toLowerCase() === "true";
          if (!hardcore) continue;
          pushBadge({
            id: Number(row.AchievementID),
            title: row.Title,
            description: row.Description,
            points: row.Points,
            badgeName: row.BadgeName,
            gameId: row.GameID,
          });
        }
      }
    }
  } catch {
    /* continue */
  }

  // 2) Completed games → per-game progress (full import only; skip on light).
  if (!light) {
    try {
      const completedUrl =
        `https://retroachievements.org/API/API_GetUserCompletedGames.php?${auth}`;
      const res = await fetch(completedUrl, {
        headers: { "User-Agent": UA, Accept: "application/json" },
      });
      if (res.ok) {
        const games = (await res.json()) as Array<{
          GameID?: number;
          NumAwardedHardcore?: number | string;
        }>;
        const targets = Array.isArray(games)
          ? games
              .map((g) => ({
                id: Math.floor(Number(g.GameID)),
                hc: Number(g.NumAwardedHardcore ?? 0) || 0,
              }))
              .filter((g) => g.id > 0 && g.hc > 0)
          : [];
        // Cap to stay under Workers CPU — Convex action + user RA key walks the rest.
        const MAX_GAMES = 40;
        if (targets.length > MAX_GAMES) truncated = true;
        for (const game of targets.slice(0, MAX_GAMES)) {
          try {
            const progressUrl =
              `https://retroachievements.org/API/API_GetGameInfoAndUserProgress.php?${auth}` +
              `&g=${game.id}`;
            const pr = await fetch(progressUrl, {
              headers: { "User-Agent": UA, Accept: "application/json" },
            });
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
              pushBadge({
                id: Number(entry.ID),
                title: entry.Title,
                description: entry.Description,
                points: entry.Points,
                badgeName: entry.BadgeName,
                gameId: game.id,
              });
            }
          } catch {
            /* next game */
          }
        }
      }
    } catch {
      /* continue */
    }
  }

  // 3) Recent safety net (always — cheap catch-up for new unlocks).
  try {
    const recentCount = light ? 100 : 500;
    const recentUrl =
      `https://retroachievements.org/API/API_GetUserRecentAchievements.php?${auth}&c=${recentCount}`;
    const res = await fetch(recentUrl, {
      headers: { "User-Agent": UA, Accept: "application/json" },
    });
    if (res.ok) {
      const raw = (await res.json()) as Array<{
        AchievementID?: number;
        HardcoreMode?: number | string | boolean;
        Title?: string;
        Description?: string;
        Points?: number;
        BadgeName?: string;
        GameID?: number;
      }>;
      if (Array.isArray(raw)) {
        for (const row of raw) {
          const hc = row.HardcoreMode;
          const hardcore =
            hc === true ||
            hc === 1 ||
            hc === "1" ||
            String(hc).toLowerCase() === "true";
          if (!hardcore) continue;
          pushBadge({
            id: Number(row.AchievementID),
            title: row.Title,
            description: row.Description,
            points: row.Points,
            badgeName: row.BadgeName,
            gameId: row.GameID,
          });
        }
      }
    }
  } catch {
    /* ignore */
  }

  return jsonResponse(
    {
      username,
      items: [...byId.values()],
      truncated,
      enriched: true,
    },
    200,
    origin,
    { "Cache-Control": "no-store" },
  );
}

async function handleLeaderboardGet(
  request: Request,
  env: Env,
): Promise<Response> {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  if (request.method !== "GET") {
    return jsonResponse({ error: "method_not_allowed" }, 405, origin, {
      "Cache-Control": "no-store",
      Allow: "GET, OPTIONS",
    });
  }
  const url = new URL(request.url);
  const rawLimit = Number(url.searchParams.get("limit") || "20");
  const limit = Number.isFinite(rawLimit) ? rawLimit : 20;
  const { status, body } = await buildLeaderboardResponse(env, limit);
  return jsonResponse(body, status, origin, {
    "Cache-Control":
      status === 200 ? "public, max-age=60" : "no-store",
  });
}

async function handleLeaderboardSync(
  request: Request,
  env: Env,
): Promise<Response> {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  if (request.method !== "POST") {
    return jsonResponse({ error: "method_not_allowed" }, 405, origin, {
      "Cache-Control": "no-store",
      Allow: "POST, OPTIONS",
    });
  }
  if (!authorizeLeaderboardSync(request, env)) {
    return jsonResponse({ ok: false, error: "unauthorized" }, 401, origin, {
      "Cache-Control": "no-store",
    });
  }
  const result = await syncLeaderboardSnapshot(env);
  return jsonResponse(result, result.ok ? 200 : 503, origin, {
    "Cache-Control": "no-store",
  });
}

async function handleMedalsCatalogGet(
  request: Request,
  env: Env,
): Promise<Response> {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  if (request.method !== "GET") {
    return jsonResponse({ error: "method_not_allowed" }, 405, origin, {
      "Cache-Control": "no-store",
      Allow: "GET, OPTIONS",
    });
  }
  const { status, body } = await buildMedalsCatalogResponse(env);
  return jsonResponse(body, status, origin, {
    // Static catalog snapshot — align with game-metadata (24h). Cron still refreshes D1.
    "Cache-Control":
      status === 200 ? `public, max-age=${CACHE_TTL_SECONDS}` : "no-store",
  });
}

async function handleMedalsCatalogSync(
  request: Request,
  env: Env,
): Promise<Response> {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  if (request.method !== "POST") {
    return jsonResponse({ error: "method_not_allowed" }, 405, origin, {
      "Cache-Control": "no-store",
      Allow: "POST, OPTIONS",
    });
  }
  if (!authorizeMedalsCatalogSync(request, env)) {
    return jsonResponse({ ok: false, error: "unauthorized" }, 401, origin, {
      "Cache-Control": "no-store",
    });
  }
  const result = await syncMedalsCatalogSnapshot(env);
  return jsonResponse(result, result.ok ? 200 : 503, origin, {
    "Cache-Control": "no-store",
  });
}

async function handleProfileCardsGet(
  request: Request,
  env: Env,
): Promise<Response> {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  if (request.method !== "GET") {
    return jsonResponse({ error: "method_not_allowed" }, 405, origin, {
      "Cache-Control": "no-store",
      Allow: "GET, OPTIONS",
    });
  }
  const { status, body } = await buildProfileCardsResponse(
    env,
    new URL(request.url),
  );
  return jsonResponse(body, status, origin, {
    "Cache-Control":
      status === 200 ? "public, max-age=60" : "no-store",
  });
}

async function handleProfileCardsSync(
  request: Request,
  env: Env,
): Promise<Response> {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  if (request.method !== "POST") {
    return jsonResponse({ error: "method_not_allowed" }, 405, origin, {
      "Cache-Control": "no-store",
      Allow: "POST, OPTIONS",
    });
  }
  if (!authorizeProfileCardsSync(request, env)) {
    return jsonResponse({ ok: false, error: "unauthorized" }, 401, origin, {
      "Cache-Control": "no-store",
    });
  }
  const result = await syncProfileCardsSnapshot(env);
  return jsonResponse(result, result.ok ? 200 : 503, origin, {
    "Cache-Control": "no-store",
  });
}

async function handleMedalUnlockCountsGet(
  request: Request,
  env: Env,
): Promise<Response> {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  if (request.method !== "GET") {
    return jsonResponse({ error: "method_not_allowed" }, 405, origin, {
      "Cache-Control": "no-store",
      Allow: "GET, OPTIONS",
    });
  }
  const { status, body } = await buildMedalUnlockCountsResponse(env);
  return jsonResponse(body, status, origin, {
    "Cache-Control":
      status === 200 ? "public, max-age=120" : "no-store",
  });
}

async function handleMedalUnlockCountsSync(
  request: Request,
  env: Env,
): Promise<Response> {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  if (request.method !== "POST") {
    return jsonResponse({ error: "method_not_allowed" }, 405, origin, {
      "Cache-Control": "no-store",
      Allow: "POST, OPTIONS",
    });
  }
  if (!authorizeMedalUnlockCountsSync(request, env)) {
    return jsonResponse({ ok: false, error: "unauthorized" }, 401, origin, {
      "Cache-Control": "no-store",
    });
  }
  const result = await syncMedalUnlockCountsSnapshot(env);
  return jsonResponse(result, result.ok ? 200 : 503, origin, {
    "Cache-Control": "no-store",
  });
}

async function handleGamesLibraryGet(
  request: Request,
  env: Env,
): Promise<Response> {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  if (request.method !== "GET") {
    return jsonResponse({ error: "method_not_allowed" }, 405, origin, {
      "Cache-Control": "no-store",
      Allow: "GET, OPTIONS",
    });
  }
  const { status, body } = await buildGamesLibraryResponse(
    env,
    new URL(request.url),
  );
  return jsonResponse(body, status, origin, {
    "Cache-Control":
      status === 200 ? "public, max-age=120" : "no-store",
  });
}

async function handleGamesLibrarySync(
  request: Request,
  env: Env,
): Promise<Response> {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  if (request.method !== "POST") {
    return jsonResponse({ error: "method_not_allowed" }, 405, origin, {
      "Cache-Control": "no-store",
      Allow: "POST, OPTIONS",
    });
  }
  if (!authorizeGamesLibrarySync(request, env)) {
    return jsonResponse({ ok: false, error: "unauthorized" }, 401, origin, {
      "Cache-Control": "no-store",
    });
  }
  const result = await syncGamesLibrarySnapshot(env);
  return jsonResponse(result, result.ok ? 200 : 503, origin, {
    "Cache-Control": "no-store",
  });
}

async function handleRaAchievementsGet(
  request: Request,
  env: Env,
): Promise<Response> {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  if (request.method !== "GET") {
    return jsonResponse({ error: "method_not_allowed" }, 405, origin, {
      "Cache-Control": "no-store",
      Allow: "GET, OPTIONS",
    });
  }
  const { status, body } = await buildRaAchievementsResponse(
    env,
    new URL(request.url),
  );
  return jsonResponse(body, status, origin, {
    // Static game achievement definitions — 24h browser/edge Cache-Control.
    "Cache-Control":
      status === 200 ? `public, max-age=${CACHE_TTL_SECONDS}` : "no-store",
  });
}

async function handleTidbCatalogMigrate(
  request: Request,
  env: Env,
): Promise<Response> {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  if (request.method !== "POST") {
    return jsonResponse({ error: "method_not_allowed" }, 405, origin, {
      "Cache-Control": "no-store",
      Allow: "POST, OPTIONS",
    });
  }
  if (!authorizeTidbAdmin(request, env)) {
    return jsonResponse({ ok: false, error: "unauthorized" }, 401, origin, {
      "Cache-Control": "no-store",
    });
  }
  const result = await migrateTidbCatalog(env);
  return jsonResponse(result, result.ok ? 200 : 503, origin, {
    "Cache-Control": "no-store",
  });
}

async function handleTidbCatalogSeed(
  request: Request,
  env: Env,
): Promise<Response> {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  if (request.method !== "POST") {
    return jsonResponse({ error: "method_not_allowed" }, 405, origin, {
      "Cache-Control": "no-store",
      Allow: "POST, OPTIONS",
    });
  }
  if (!authorizeTidbAdmin(request, env)) {
    return jsonResponse({ ok: false, error: "unauthorized" }, 401, origin, {
      "Cache-Control": "no-store",
    });
  }
  const result = await seedTidbCatalogFromD1(env);
  return jsonResponse(result, result.ok ? 200 : 503, origin, {
    "Cache-Control": "no-store",
  });
}

function logCron(
  label: string,
  result: { ok: boolean; count: number; error?: string; syncedAt?: string },
): void {
  if (!result.ok) {
    console.warn(`[${label}] cron sync skipped/failed:`, result.error ?? "unknown");
  } else {
    console.log(
      `[${label}] cron synced ${result.count} rows at ${result.syncedAt}`,
    );
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const apiPath = normalizeApiPath(url.pathname);

    if (apiPath === "/api/game-metadata") {
      return handleGameMetadata(request, env);
    }

    if (apiPath === "/api/ra-progress") {
      return handleRaProgress(request, env);
    }

    if (apiPath === "/api/ra-hardcore-batch") {
      return handleRaHardcoreBatch(request, env);
    }

    if (apiPath === "/api/leaderboard") {
      return handleLeaderboardGet(request, env);
    }

    if (apiPath === "/api/leaderboard/sync") {
      return handleLeaderboardSync(request, env);
    }

    if (apiPath === "/api/medals-catalog") {
      return handleMedalsCatalogGet(request, env);
    }

    if (apiPath === "/api/medals-catalog/sync") {
      return handleMedalsCatalogSync(request, env);
    }

    if (apiPath === "/api/profile-cards") {
      return handleProfileCardsGet(request, env);
    }

    if (apiPath === "/api/profile-cards/sync") {
      return handleProfileCardsSync(request, env);
    }

    if (apiPath === "/api/medal-unlock-counts") {
      return handleMedalUnlockCountsGet(request, env);
    }

    if (apiPath === "/api/medal-unlock-counts/sync") {
      return handleMedalUnlockCountsSync(request, env);
    }

    if (apiPath === "/api/games-library") {
      return handleGamesLibraryGet(request, env);
    }

    if (apiPath === "/api/games-library/sync") {
      return handleGamesLibrarySync(request, env);
    }

    if (apiPath === "/api/ra-achievements") {
      return handleRaAchievementsGet(request, env);
    }

    if (apiPath === "/api/tidb-catalog/migrate") {
      return handleTidbCatalogMigrate(request, env);
    }

    if (apiPath === "/api/tidb-catalog/seed") {
      return handleTidbCatalogSeed(request, env);
    }

    if (
      apiPath === "/api/releases/latest" ||
      apiPath === "/api/news/latest"
    ) {
      return handleReleasesLatest(request);
    }

    // Health for smoke tests — accept with or without trailing slash.
    // Trailing slash previously fell through to static Next "Signal lost" 404.
    if (apiPath === "/api/health") {
      return jsonResponse(
        {
          ok: true,
          service: "vexis", // pragma: allowlist secret
          hasRaSecrets: Boolean(
            env.RA_USERNAME?.trim() && env.RA_API_KEY?.trim(),
          ),
          hasSteamGridDb: Boolean(env.STEAMGRIDDB_API_KEY?.trim()),
          hasKv: Boolean(env.METADATA_CACHE),
          hasD1: hasLeaderboardD1(env),
          hasTidb: hasTidbConfig(env),
          hasAppwriteKey: Boolean(env.APPWRITE_API_KEY?.trim()),
        },
        200,
        request.headers.get("Origin"),
        { "Cache-Control": "no-store" },
      );
    }

    if (!env.ASSETS) {
      return new Response("ASSETS binding missing", { status: 500 });
    }
    return env.ASSETS.fetch(request);
  },

  async scheduled(
    _event: ScheduledEvent,
    env: Env,
    ctx: ExecutionContext,
  ): Promise<void> {
    ctx.waitUntil(
      Promise.all([
        syncLeaderboardSnapshot(env).then((r) => logCron("leaderboard", r)),
        syncMedalsCatalogSnapshot(env).then((r) =>
          logCron("medals-catalog", r),
        ),
        syncProfileCardsSnapshot(env).then((r) =>
          logCron("profile-cards", r),
        ),
        syncMedalUnlockCountsSnapshot(env).then((r) =>
          logCron("medal-unlock-counts", r),
        ),
        syncGamesLibrarySnapshot(env).then((r) =>
          logCron("games-library", r),
        ),
      ]),
    );
  },
};
