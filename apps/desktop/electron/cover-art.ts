import { app, net, protocol } from "electron";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  isHeroBannerWorthyDims,
  readRasterImageSize,
} from "./banner-disk-worthy";
import { findSidecarCover as findSidecarCoverPure } from "./rom-sidecars";

export { findSidecarScreenshots } from "./rom-sidecars";
export const findSidecarCover = findSidecarCoverPure;

/** CRC32 (No-Intro / libretro DAT friendly). */
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(buf: Buffer): string {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]!) & 0xff]! ^ (crc >>> 8);
  }
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, "0");
}

/** Hash ROM contents (CRC32 + SHA-1 + MD5). Large files stream in chunks. */
export function hashRomFile(filePath: string): {
  crc32: string;
  sha1: string;
  md5: string;
} {
  const sha1 = crypto.createHash("sha1");
  const md5 = crypto.createHash("md5");
  let crc = 0xffffffff;
  const fd = fs.openSync(filePath, "r");
  try {
    const buf = Buffer.alloc(1024 * 1024);
    let bytes = 0;
    while ((bytes = fs.readSync(fd, buf, 0, buf.length, null)) > 0) {
      const slice = buf.subarray(0, bytes);
      sha1.update(slice);
      md5.update(slice);
      for (let i = 0; i < bytes; i++) {
        crc = CRC_TABLE[(crc ^ slice[i]!) & 0xff]! ^ (crc >>> 8);
      }
    }
  } finally {
    fs.closeSync(fd);
  }
  return {
    crc32: ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, "0"),
    sha1: sha1.digest("hex"),
    md5: md5.digest("hex"),
  };
}

/**
 * Async hash with setImmediate yields every 8MB so multi-GB dumps cannot
 * wedge Electron main / IPC for the whole file (large-library enrich).
 */
export async function hashRomFileAsync(filePath: string): Promise<{
  crc32: string;
  sha1: string;
  md5: string;
}> {
  const sha1 = crypto.createHash("sha1");
  const md5 = crypto.createHash("md5");
  let crc = 0xffffffff;
  const fh = await fs.promises.open(filePath, "r");
  try {
    const buf = Buffer.alloc(1024 * 1024);
    let pos = 0;
    let chunks = 0;
    for (;;) {
      const { bytesRead } = await fh.read(buf, 0, buf.length, pos);
      if (bytesRead <= 0) break;
      pos += bytesRead;
      const slice = buf.subarray(0, bytesRead);
      sha1.update(slice);
      md5.update(slice);
      for (let i = 0; i < bytesRead; i++) {
        crc = CRC_TABLE[(crc ^ slice[i]!) & 0xff]! ^ (crc >>> 8);
      }
      chunks += 1;
      if (chunks % 8 === 0) {
        await new Promise<void>((r) => setImmediate(r));
      }
    }
  } finally {
    await fh.close();
  }
  return {
    crc32: ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, "0"),
    sha1: sha1.digest("hex"),
    md5: md5.digest("hex"),
  };
}

function coversRoot(): string {
  return path.join(app.getPath("userData"), "covers");
}

function bannersRoot(): string {
  return path.join(app.getPath("userData"), "banners");
}

function snapsRoot(): string {
  return path.join(app.getPath("userData"), "screenshots");
}

/** Custom protocol URL for cached local art (cover / banner / snap). */
export function artUrl(host: "local" | "banner" | "snap", id: string): string {
  return `vexis-art://${host}/${id}`; // pragma: allowlist secret
}

/** Return local banner protocol URL when a disk file already exists. */
export function localBannerArtUrlIfCached(gameId: string): string | null {
  const id = String(gameId || "").trim();
  if (!id) return null;
  return bannerFileForGame(id) ? artUrl("banner", id) : null;
}

/** Known art extensions written by storeCoverImage / scrape download. */
const CACHED_ART_EXTS = [
  "",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".bmp",
] as const;

/**
 * O(1) path probe — never readdirSync the whole covers/banners/snaps dir.
 * Large libraries used to pay O(N²) sync FS on Refresh heal + every *-art://
 * resolve (partner Not Responding class).
 */
function findCachedArt(root: string, gameId: string): string | null {
  const id = String(gameId || "").trim();
  if (!id || !fs.existsSync(root)) return null;
  for (const ext of CACHED_ART_EXTS) {
    const candidate = path.join(root, `${id}${ext}`);
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return candidate;
      }
    } catch {
      /* ignore */
    }
  }
  return null;
}

export function coverFileForGame(gameId: string): string | null {
  return findCachedArt(coversRoot(), gameId);
}

export function bannerFileForGame(gameId: string): string | null {
  return findCachedArt(bannersRoot(), gameId);
}

/** `gameId-0.ext` … local sidecar snaps cached under userData/screenshots. */
export function snapFileForGame(gameIdAndIndex: string): string | null {
  return findCachedArt(snapsRoot(), gameIdAndIndex);
}

function clearArtForGame(root: string, gameId: string): void {
  const id = String(gameId || "").trim();
  if (!id || !fs.existsSync(root)) return;
  // Probe known paths first (hot clear / Change Cover). Fallback readdir only
  // if a legacy odd extension remains.
  let removed = false;
  for (const ext of CACHED_ART_EXTS) {
    const candidate = path.join(root, `${id}${ext}`);
    try {
      if (fs.existsSync(candidate)) {
        fs.unlinkSync(candidate);
        removed = true;
      }
    } catch {
      /* ignore */
    }
  }
  if (removed) return;
  try {
    for (const name of fs.readdirSync(root)) {
      if (name === id || name.startsWith(`${id}.`)) {
        try {
          fs.unlinkSync(path.join(root, name));
        } catch {
          /* ignore */
        }
      }
    }
  } catch {
    /* ignore */
  }
}

/** Copy a user-picked image into the local covers cache. */
export function storeCoverImage(
  gameId: string,
  sourcePath: string,
): { coverArtUrl: string; filePath: string } {
  const ext = path.extname(sourcePath).toLowerCase() || ".png";
  const safeExt = [".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp"].includes(
    ext,
  )
    ? ext === ".jpeg"
      ? ".jpg"
      : ext
    : ".png";
  fs.mkdirSync(coversRoot(), { recursive: true });
  clearArtForGame(coversRoot(), gameId);
  const dest = path.join(coversRoot(), `${gameId}${safeExt}`);
  fs.copyFileSync(sourcePath, dest);
  // Cache-bust: same `*-art://local/<id>` path would otherwise keep the old
  // Chromium image after Change Cover replaces the file on disk.
  const bust = Date.now();
  return {
    coverArtUrl: `${artUrl("local", gameId)}?v=${bust}`,
    filePath: dest,
  };
}

/** Delete cached cover file(s) for a library game (Clear Cover). */
export function clearStoredCover(gameId: string): void {
  const id = String(gameId || "").trim();
  if (!id) return;
  clearArtForGame(coversRoot(), id);
}

/** Delete cached banner file(s) (ROM rematch / SGDB upgrade, RGU-471). */
export function clearStoredBanner(gameId: string): void {
  const id = String(gameId || "").trim();
  if (!id) return;
  clearArtForGame(bannersRoot(), id);
}

/**
 * True when the on-disk banner is wide enough for Home (SGDB-class).
 * Missing / unreadable / tiny Named_Titles → false (Refresh must re-scrape).
 */
export function isCachedBannerHeroWorthy(gameId: string): boolean {
  const file = bannerFileForGame(gameId);
  if (!file) return false;
  try {
    const fh = fs.openSync(file, "r");
    try {
      const buf = Buffer.alloc(64 * 1024);
      const n = fs.readSync(fh, buf, 0, buf.length, 0);
      const size = readRasterImageSize(buf.subarray(0, n));
      if (!size) return false;
      return isHeroBannerWorthyDims(size.width, size.height);
    } finally {
      fs.closeSync(fh);
    }
  } catch {
    return false;
  }
}

const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp"]);

/** Copy local sidecar snaps into userData and return art://snap URLs. */
export function storeScreenshotImages(
  gameId: string,
  sourcePaths: string[],
): string[] {
  if (!gameId || sourcePaths.length === 0) return [];
  fs.mkdirSync(snapsRoot(), { recursive: true });
  // Clear prior snaps for this game so Refresh does not leave stale indices.
  try {
    for (const name of fs.readdirSync(snapsRoot())) {
      if (name === gameId || name.startsWith(`${gameId}-`)) {
        try {
          fs.unlinkSync(path.join(snapsRoot(), name));
        } catch {
          /* ignore */
        }
      }
    }
  } catch {
    /* ignore */
  }

  const urls: string[] = [];
  let index = 0;
  for (const sourcePath of sourcePaths) {
    if (index >= 8) break;
    const ext = path.extname(sourcePath).toLowerCase() || ".png";
    const safeExt = IMAGE_EXTS.has(ext)
      ? ext === ".jpeg"
        ? ".jpg"
        : ext
      : ".png";
    const id = `${gameId}-${index}`;
    const dest = path.join(snapsRoot(), `${id}${safeExt}`);
    try {
      fs.copyFileSync(sourcePath, dest);
      urls.push(artUrl("snap", id));
      index += 1;
    } catch {
      /* skip unreadable */
    }
  }
  return urls;
}

/**
 * Libretro thumbnail GitHub repos (Named_* packs).
 * thumbnails.libretro.com is often incomplete; raw.githubusercontent.com is the
 * durable source used by many retro UIs. Aspect: Boxarts ≈ 3:4 (library tiles /
 * profile shelf); Titles ≈ native title screens for Highlights TITLE badges —
 * NOT Home full-bleed heroes (often 256×224; use SGDB heroes for banners).
 */
const LIBRETRO_REPO: Record<string, string> = {
  ".nes": "Nintendo_-_Nintendo_Entertainment_System",
  ".fds": "Nintendo_-_Nintendo_Entertainment_System",
  ".unf": "Nintendo_-_Nintendo_Entertainment_System",
  ".smc": "Nintendo_-_Super_Nintendo_Entertainment_System",
  ".sfc": "Nintendo_-_Super_Nintendo_Entertainment_System",
  ".fig": "Nintendo_-_Super_Nintendo_Entertainment_System",
  ".swc": "Nintendo_-_Super_Nintendo_Entertainment_System",
  ".n64": "Nintendo_-_Nintendo_64",
  ".z64": "Nintendo_-_Nintendo_64",
  ".v64": "Nintendo_-_Nintendo_64",
  ".gb": "Nintendo_-_Game_Boy",
  ".gbc": "Nintendo_-_Game_Boy_Color",
  ".gba": "Nintendo_-_Game_Boy_Advance",
  ".nds": "Nintendo_-_Nintendo_DS",
  ".dsi": "Nintendo_-_Nintendo_DS",
  ".3ds": "Nintendo_-_Nintendo_3DS",
  ".cia": "Nintendo_-_Nintendo_3DS",
  ".md": "Sega_-_Mega_Drive_-_Genesis",
  ".gen": "Sega_-_Mega_Drive_-_Genesis",
  ".smd": "Sega_-_Mega_Drive_-_Genesis",
  ".sms": "Sega_-_Master_System_-_Mark_III",
  ".gg": "Sega_-_Game_Gear",
  ".pce": "NEC_-_PC_Engine_-_TurboGrafx_16",
  ".iso": "Sony_-_PlayStation",
  ".cue": "Sony_-_PlayStation",
  ".chd": "Sony_-_PlayStation",
  ".pbp": "Sony_-_PlayStation_Portable",
  ".cso": "Sony_-_PlayStation_Portable",
};

export type LibretroArtKind = "boxart" | "banner" | "snap";

const ART_FOLDER: Record<LibretroArtKind, string> = {
  boxart: "Named_Boxarts",
  banner: "Named_Titles",
  snap: "Named_Snaps",
};

function sanitizeLibretroName(title: string): string {
  return title
    .replace(/[_\.]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** DAT-style name candidates — try regions because packs are named that way. */
export function libretroNameCandidates(title: string): string[] {
  const base = sanitizeLibretroName(title);
  if (!base || base.length < 2) return [];
  const regions = [
    "",
    " (USA)",
    " (Europe)",
    " (Japan)",
    " (World)",
    " (Europe) (En,Fr,De)",
    " (Europe) (En,Fr,De,Es,It)",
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

function libretroRawUrl(
  repo: string,
  folder: string,
  name: string,
): string {
  const encoded = encodeURIComponent(`${name}.png`).replace(/%20/g, "%20");
  return `https://raw.githubusercontent.com/libretro-thumbnails/${repo}/master/${folder}/${encoded}`;
}

/** Soft deadline so one hung CDN cannot stall the serial scrape queue. */
const ART_FETCH_TIMEOUT_MS = 8_000;

function artFetchSignal(timeoutMs = ART_FETCH_TIMEOUT_MS): AbortSignal {
  // Electron/Node 20+: AbortSignal.timeout is available; fall back for older.
  const AbortSignalAny = AbortSignal as typeof AbortSignal & {
    timeout?: (ms: number) => AbortSignal;
  };
  if (typeof AbortSignalAny.timeout === "function") {
    return AbortSignalAny.timeout(timeoutMs);
  }
  const ctrl = new AbortController();
  setTimeout(() => ctrl.abort(), timeoutMs);
  return ctrl.signal;
}

async function headOk(url: string): Promise<boolean> {
  try {
    const res = await net.fetch(url, {
      method: "HEAD",
      headers: { "User-Agent": "Vexis/1.0 (desktop; personal-library)" },
      signal: artFetchSignal(4_000),
    });
    if (res.ok) return true;
    // Some CDNs reject HEAD — try a ranged GET.
    if (res.status === 403 || res.status === 405) {
      const get = await net.fetch(url, {
        method: "GET",
        headers: {
          "User-Agent": "Vexis/1.0 (desktop; personal-library)",
          Range: "bytes=0-0",
        },
        signal: artFetchSignal(4_000),
      });
      return get.ok || get.status === 206;
    }
  } catch {
    // offline / blocked / timeout
  }
  return false;
}

/**
 * Best-effort Libretro Named_* URL. Filename + region heuristics only —
 * prefer sidecar / manual cover when unsure.
 */
export async function tryLibretroArtUrl(
  title: string,
  extension: string,
  kind: LibretroArtKind = "boxart",
): Promise<string | null> {
  const repo = LIBRETRO_REPO[extension.toLowerCase()];
  if (!repo) return null;
  const folder = ART_FOLDER[kind];
  for (const name of libretroNameCandidates(title)) {
    const url = libretroRawUrl(repo, folder, name);
    if (await headOk(url)) return url;
  }
  return null;
}

/** @deprecated Use tryLibretroArtUrl(..., "boxart") */
export async function tryLibretroBoxartUrl(
  title: string,
  extension: string,
): Promise<string | null> {
  return tryLibretroArtUrl(title, extension, "boxart");
}

/**
 * Best-effort Libretro Named_Snaps URLs for Game Details galleries.
 * Prefers distinct region hits up to `limit` (default 3).
 */
export async function tryLibretroSnapUrls(
  title: string,
  extension: string,
  limit = 3,
): Promise<string[]> {
  const repo = LIBRETRO_REPO[extension.toLowerCase()];
  if (!repo || limit <= 0) return [];
  const out: string[] = [];
  for (const name of libretroNameCandidates(title)) {
    if (out.length >= limit) break;
    const url = libretroRawUrl(repo, "Named_Snaps", name);
    if (await headOk(url)) out.push(url);
  }
  return out;
}

async function cacheRemoteArt(
  root: string,
  gameId: string,
  url: string,
  schemeHost: "local" | "banner",
): Promise<string | null> {
  try {
    const res = await net.fetch(url, {
      headers: { "User-Agent": "Vexis/1.0 (desktop; personal-library)" },
      signal: artFetchSignal(ART_FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    fs.mkdirSync(root, { recursive: true });
    clearArtForGame(root, gameId);
    const dest = path.join(root, `${gameId}.png`);
    fs.writeFileSync(dest, buf);
    return artUrl(schemeHost, gameId);
  } catch {
    // timeout / offline / disk — caller keeps the public https URL
    return null;
  }
}

/**
 * Download a remote cover into the local cache (personal library display only).
 */
export async function cacheRemoteCover(
  gameId: string,
  url: string,
): Promise<string | null> {
  return cacheRemoteArt(coversRoot(), gameId, url, "local");
}

/** Download a remote banner / title art into the local cache. */
export async function cacheRemoteBanner(
  gameId: string,
  url: string,
): Promise<string | null> {
  return cacheRemoteArt(bannersRoot(), gameId, url, "banner");
}

/** Must run before app.ready. */
export function registerCoverArtScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: "vexis-art",
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        bypassCSP: true,
        stream: true,
      },
    },
  ]);
}

function resolveArtRequest(requestUrl: string): string | null {
  const u = new URL(requestUrl);
  const host = u.hostname; // local | banner | snap
  const id = decodeURIComponent(u.pathname.replace(/^\//, ""));
  if (!id) return null;
  if (host === "banner") return bannerFileForGame(id);
  if (host === "snap") return snapFileForGame(id);
  return coverFileForGame(id);
}

/** Handle vexis-art://local/<gameId> and vexis-art://banner/<gameId>. */
export function installCoverArtProtocol(): void {
  protocol.handle("vexis-art", (request) => {
    try {
      const file = resolveArtRequest(request.url);
      if (!file) {
        return new Response("Not found", { status: 404 });
      }
      return net.fetch(pathToFileURL(file).href);
    } catch {
      return new Response("Bad request", { status: 400 });
    }
  });
}
