import { app } from "electron";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { looksLikeDumpTitle } from "@retro-gaming/shared/roms/cleanTitle";
import {
  isGenericPs1DiscLabel,
  resolveConsoleSystem,
} from "@retro-gaming/shared/roms/consoleFromPath";
import {
  httpsArtUrl,
  isPublicHttpsUrl,
  isSteamGridDbHeroUrl,
  isTitleScreenAssetUrl,
  isWideHeroBannerRemoteUrl,
  normalizeMediaUrls,
} from "@retro-gaming/shared/roms/gameMetadata";
import {
  COVER_MATCH_REV,
  shouldHealWrongConsoleCover,
} from "./cover-match-heal";
import {
  canonicalizeRaGameId,
  decodeRaVirtualGameId,
  isRaVirtualGameId,
} from "@retro-gaming/shared/roms/raVirtualGameId";
import {
  cacheRemoteBanner,
  cacheRemoteCover,
  clearStoredBanner,
  clearStoredCover,
  hashRomFile,
  hashRomFileAsync,
  isCachedBannerHeroWorthy,
  localBannerArtUrlIfCached,
  storeCoverImage,
  storeScreenshotImages,
  tryLibretroArtUrl,
  tryLibretroSnapUrls,
} from "./cover-art";
import {
  findSidecarCover,
  findSidecarScreenshots,
} from "./rom-sidecars";
import { fetchGameMetadataFromWorker } from "./game-metadata-client";
import {
  clearExcludedPaths,
  excludeLibraryPath,
  isPathExcluded,
} from "./library-exclusions";
import {
  mergeLibraryScan,
  pruneMissingGames,
  type ScannedRom,
} from "./library-merge";
import {
  normalizeLibraryGameRef,
  resolveLibraryGameFrom,
  type LibraryGameRef,
} from "./library-resolve";
import {
  coalesceSiblingConsoleFolders,
  deriveLibraryTitleFromPath,
  expandLibraryScanRoots,
  isConsoleShelfFolderName,
  isJunkLibraryFolderTitle,
  isRomLibraryRootName,
  liftPerGameFoldersToConsoleShelf,
  preferParentOverRedundantChildren,
  walkRomFiles,
} from "./library-scan-roots";
import {
  persistLibraryMergeResult,
  shouldRefuseEmptyLibraryWrite,
  shouldSkipEmptyScanMerge,
} from "./library-wipe-guard";
import { resolveGameMetadata } from "./metadata";
import { lookupRaHashForRom } from "./ra-lookup";
import { loadSettings, saveSettings } from "./settings";
import { applyStoreCatalogCoversToLibrary } from "./store-catalog-load";

export type { LibraryGameRef } from "./library-resolve";
export {
  normalizeLibraryGameRef,
  normLibraryPath,
  resolveLibraryGameFrom,
} from "./library-resolve";

/** Home ambient only paints local `*-art://` / file — never leave https in bannerArtUrl. */
function isLocalDiskArtUrl(url: string | null | undefined): boolean {
  const u = (url || "").trim();
  if (!u || /^https?:\/\//i.test(u)) return false;
  return /^[a-z0-9.+-]+-art:\/\//i.test(u) || /^file:/i.test(u);
}

/**
 * Ensure bannerArtUrl is a local disk protocol URL when a remote banner exists.
 * Retries cache even if a prior scrape left https in bannerArtUrl (wash-only Home).
 * When `replace` is set, re-download from remote even if a disk file exists
 * (soft-rejected Named_Titles → SGDB hero upgrade, RGU-470).
 */
async function ensureLocalBannerArtUrl(
  gameId: string,
  current: string | null | undefined,
  remote: string | null | undefined,
  opts?: { replace?: boolean },
): Promise<string | null> {
  const source = httpsArtUrl(remote) || httpsArtUrl(current);
  // SGDB hero remote always wins over a leftover Named_Titles disk (rematch).
  if (
    opts?.replace ||
    (isSteamGridDbHeroUrl(remote) && localBannerArtUrlIfCached(gameId))
  ) {
    if (!source || isTitleScreenAssetUrl(source)) {
      if (opts?.replace) return null;
      // Fall through to trust worthy local if remote unusable.
    } else {
      return cacheRemoteBanner(gameId, source);
    }
  }
  // Stale library rows can keep `*-art://banner/<id>` after the PNG was
  // deleted — Home then paints --photo with a 404 and looks solid black.
  // Always verify disk before trusting a local protocol URL.
  if (isLocalDiskArtUrl(current) && localBannerArtUrlIfCached(gameId)) {
    return current!.trim();
  }
  const disk = localBannerArtUrlIfCached(gameId);
  if (disk) return disk;
  if (!source || isTitleScreenAssetUrl(source)) return null;
  return cacheRemoteBanner(gameId, source);
}

/** Common homebrew / dump extensions — user-supplied files only. */
export const ROM_EXTENSIONS = new Set([
  ".nes",
  ".fds",
  ".unf",
  ".smc",
  ".sfc",
  ".fig",
  ".swc",
  ".n64",
  ".z64",
  ".v64",
  ".gb",
  ".gbc",
  ".gba",
  ".nds",
  ".dsi",
  ".3ds",
  ".cia",
  ".cxi",
  ".md",
  ".gen",
  ".smd",
  ".bin",
  ".sms",
  ".gg",
  ".pce",
  ".sgx",
  ".ngp",
  ".ngc",
  ".ws",
  ".wsc",
  ".iso",
  ".cue",
  ".chd",
  ".gdi",
  ".cdi",
  ".rvz",
  ".wia",
  ".wbfs",
  ".wad",
  ".nsp",
  ".xci",
  ".pbp",
  ".cso",
  ".vpk",
  ".psx",
  ".m3u",
  ".zip",
  ".7z",
]);

const EXT_SYSTEM: Record<string, string> = {
  ".nes": "NES",
  ".fds": "NES",
  ".unf": "NES",
  ".smc": "SNES",
  ".sfc": "SNES",
  ".fig": "SNES",
  ".swc": "SNES",
  ".n64": "N64",
  ".z64": "N64",
  ".v64": "N64",
  ".gb": "Game Boy",
  ".gbc": "Game Boy Color",
  ".gba": "GBA",
  ".nds": "DS",
  ".dsi": "DSi",
  ".3ds": "3DS",
  ".cia": "3DS",
  ".cxi": "3DS",
  ".md": "Genesis",
  ".gen": "Genesis",
  ".smd": "Genesis",
  ".sms": "Master System",
  ".gg": "Game Gear",
  ".pce": "PC Engine",
  ".sgx": "PC Engine",
  ".ngp": "Neo Geo Pocket",
  ".ngc": "Neo Geo Pocket",
  ".ws": "WonderSwan",
  ".wsc": "WonderSwan",
  // Disc dumps — real console pills (never "Binary" / "Disc image").
  ".iso": "PS1",
  ".cue": "PS1",
  ".chd": "PS1",
  ".bin": "PS1",
  ".gdi": "Dreamcast",
  ".cdi": "Dreamcast",
  ".rvz": "GameCube / Wii",
  ".wia": "GameCube / Wii",
  ".wbfs": "Wii",
  ".wad": "Wii",
  ".nsp": "Switch",
  ".xci": "Switch",
  ".pbp": "PSP / PS1",
  ".cso": "PSP",
  ".vpk": "PS Vita",
  ".psx": "PS1",
  ".m3u": "Playlist",
  ".zip": "Archive",
  ".7z": "Archive",
};

const LEGACY_DISC_SYSTEMS = new Set([
  "binary / disc",
  "binary/disc",
  "binary",
  "disc",
  "disc image",
]);

function consoleSystemForRom(filePath: string, extension: string): string {
  const ext = (extension || "").toLowerCase();
  const fromExt = EXT_SYSTEM[ext] ?? "Unknown";
  return resolveConsoleSystem({
    extension: ext,
    filePath,
    extensionSystem: fromExt,
  });
}

export { COVER_MATCH_REV, shouldHealWrongConsoleCover } from "./cover-match-heal";

function migrateConsoleSystem(game: LocalGame): LocalGame {
  const label = (game.consoleSystem || "").trim();
  const ext = (game.extension || "").toLowerCase();
  const pathResolved = consoleSystemForRom(game.filePath || "", ext);

  // Heal PS2 (etc.) shelf dumps that were stamped PS1 from extension alone.
  if (
    isGenericPs1DiscLabel(label) &&
    pathResolved &&
    pathResolved !== label &&
    pathResolved !== "PS1"
  ) {
    return { ...game, consoleSystem: pathResolved };
  }

  if (!LEGACY_DISC_SYSTEMS.has(label.toLowerCase())) return game;
  const next =
    pathResolved && pathResolved !== "Unknown"
      ? pathResolved
      : EXT_SYSTEM[ext] &&
          !LEGACY_DISC_SYSTEMS.has(EXT_SYSTEM[ext]!.toLowerCase())
        ? EXT_SYSTEM[ext]!
        : "PS1";
  if (next === game.consoleSystem) return game;
  return { ...game, consoleSystem: next };
}

export type LocalGame = {
  id: string;
  title: string;
  filePath: string;
  extension: string;
  consoleSystem: string;
  fileSize: number;
  addedAt: string;
  lastPlayedAt: string | null;
  remoteGameId: string | null;
  coverArtUrl: string | null;
  /** Public cover URL (Libretro GitHub raw) for Cloud sync / web shelf. */
  coverRemoteUrl: string | null;
  /** Wide hero art (SGDB / true banners); UI uses ~16:10 wash, shelf stays 3:4 cover. */
  bannerArtUrl: string | null;
  /** Public banner URL for Cloud sync. */
  bannerRemoteUrl: string | null;
  /**
   * True title-screen asset (Named_Titles / RA ImageTitle) for Highlights TITLE
   * badges. Not a SteamGridDB hero.
   */
  titleScreenUrl: string | null;
  /**
   * Cover-matching generation. Bumped when disc-system matching changes so
   * Refresh can one-shot rematch PS2 sequels without repeating every scan.
   */
  coverMatchRev?: number;
  /** RetroAchievements game id when MD5 matched. */
  raGameId: number | null;
  /**
   * Connect hash compatibility for this dump (compatible / untested / …).
   * Canonical `raGameId` alone hides virtual ids — keep this so Game Medals
   * can warn for any title when unlocks will not fire on this hash.
   */
  raHashCompatibility:
    | "compatible"
    | "incompatible"
    | "untested"
    | "patch-required"
    | null;
  /** ROM content CRC32 (hex) for DAT / libretro matching. */
  contentCrc32: string | null;
  /** ROM content SHA-1 (hex). */
  contentSha1: string | null;
  /** ROM content MD5 (hex) for RetroAchievements soft lookup. */
  contentMd5: string | null;
  /** Best-effort metadata (hash DAT / sidecar .nfo|.txt / Worker). */
  developer: string | null;
  publisher: string | null;
  genre: string | null;
  year: string | null;
  description: string | null;
  metadataSource: string | null;
  /**
   * User set cover via Change Cover — auto-scrape must never replace
   * `coverArtUrl` / `coverRemoteUrl` while this is true.
   */
  customCoverOverride: boolean;
  /** Public screenshot URLs from Worker / RA (cinematic hub strip). */
  screenshotUrls: string[];
};

type LibraryFile = {
  version: 1;
  games: LocalGame[];
};

/** Last successfully loaded/saved shelf — Refresh must not wipe this on empty scan. */
let lastGoodLibrary: LocalGame[] = [];

function libraryPath(): string {
  return path.join(app.getPath("userData"), "vexis-library.json");
}


function libraryBackupPath(): string {
  return `${libraryPath()}.bak`;
}

function rememberGoodLibrary(
  games: LocalGame[],
  opts?: { allowEmpty?: boolean },
): LocalGame[] {
  if (games.length > 0 || opts?.allowEmpty) lastGoodLibrary = games;
  return games;
}

function readLibraryBackup(): LocalGame[] | null {
  try {
    const raw = fs.readFileSync(libraryBackupPath(), "utf8");
    const parsed = JSON.parse(raw) as LibraryFile;
    if (!Array.isArray(parsed?.games) || parsed.games.length === 0) return null;
    return parsed.games.map((g) =>
      normalizeGame(migrateConsoleSystem(g as LocalGame)),
    );
  } catch {
    return null;
  }
}

/**
 * Prefer the console shelf when a ROM lives in `N64/<Game Folder>/title.z64`
 * so heal/Refresh watches `…/N64` instead of hundreds of per-game dirs.
 */
function libraryFolderFromRomPath(filePath: string): string {
  const romDir = path.resolve(path.dirname(filePath));
  const parent = path.dirname(romDir);
  if (
    parent &&
    parent !== romDir &&
    isConsoleShelfFolderName(path.basename(parent)) &&
    !isConsoleShelfFolderName(path.basename(romDir)) &&
    !isRomLibraryRootName(path.basename(romDir))
  ) {
    return path.resolve(parent);
  }
  return romDir;
}

/**
 * Heal Settings.libraryFolders from existing game parent dirs when configured
 * folders are missing/empty so Refresh rescans like a fresh Add Games pick.
 * Does not promote console shelves to a shared ROM root (RGU-352). Lifts
 * per-game folders under a console shelf up to that shelf (RGU-356).
 */
export function healLibraryFoldersFromGames(
  games: LocalGame[] = lastGoodLibrary,
): string[] {
  const settings = loadSettings();
  const existing = settings.libraryFolders
    .map((f) => {
      try {
        return path.resolve(f);
      } catch {
        return "";
      }
    })
    .filter(Boolean);
  const live = existing.filter((f) => {
    try {
      return fs.existsSync(f);
    } catch {
      return false;
    }
  });
  if (live.length > 0) {
    const coalesced = coalesceSiblingConsoleFolders(live);
    const changed =
      coalesced.length !== existing.length ||
      coalesced.some((f, i) => f !== existing[i]) ||
      live.length !== existing.length;
    if (changed) {
      saveSettings({ libraryFolders: coalesced });
    }
    return coalesced;
  }

  const derived = [
    ...new Set(
      games
        .map((g) => {
          try {
            const fp = (g.filePath || "").trim();
            if (!fp) return "";
            return libraryFolderFromRomPath(fp);
          } catch {
            return "";
          }
        })
        .filter(Boolean),
    ),
  ].filter((f) => {
    try {
      return fs.existsSync(f);
    } catch {
      return false;
    }
  });

  const coalesced = coalesceSiblingConsoleFolders(
    liftPerGameFoldersToConsoleShelf(derived),
  );
  if (coalesced.length > 0) {
    saveSettings({ libraryFolders: coalesced });
  }
  return coalesced;
}

function gameIdForPath(filePath: string): string {
  return crypto.createHash("sha1").update(filePath).digest("hex").slice(0, 16);
}

/**
 * Resolve a library row for Play / scrape when UI ids diverge from disk
 * (rematch kept old id, stale selected, accidental whole-game IPC arg).
 * Order: id → filePath → path-hash(id) → content hash.
 */
export function resolveLibraryGame(
  input: string | LibraryGameRef | null | undefined,
): LocalGame | null {
  const ref = normalizeLibraryGameRef(input);
  let pathHashId: string | null = null;
  const fp = (ref.filePath || "").trim();
  if (fp) {
    try {
      pathHashId = gameIdForPath(path.resolve(fp));
    } catch {
      pathHashId = null;
    }
  }
  return resolveLibraryGameFrom(loadLibrary(), ref, { pathHashId });
}


/**
 * Play / scrape self-heal: resolve, then re-add by filePath if the ROM still
 * exists on disk but drifted out of library JSON, then rescan folders once.
 * Never resurrects paths the user removed via Advanced → Remove from library.
 */
export function resolveLibraryGameOrHeal(
  input: string | LibraryGameRef | null | undefined,
): LocalGame | null {
  const hit = resolveLibraryGame(input);
  if (hit) return hit;
  const ref = normalizeLibraryGameRef(input);
  const fp = (ref.filePath || "").trim();
  if (fp) {
    try {
      const abs = path.resolve(fp);
      // User Remove persists an exclusion — scrape/Play must not undo it.
      if (isPathExcluded(abs)) return null;
      if (fs.existsSync(abs)) {
        clearExcludedPaths([abs]);
        addRomFiles([abs]);
        const again = resolveLibraryGame({ ...ref, filePath: abs });
        if (again) return again;
      }
      // Per-game N64 layout: rescan the console shelf so rematch/path-hash can hit.
      const shelf = libraryFolderFromRomPath(abs);
      if (shelf && fs.existsSync(shelf)) {
        scanRomFolders([shelf], { expandSiblings: false });
        const fromShelf = resolveLibraryGame(input);
        if (fromShelf) return fromShelf;
      }
    } catch {
      /* continue */
    }
  }
  try {
    const folders = healLibraryFoldersFromGames();
    if (folders.length > 0) {
      scanRomFolders(folders);
      return resolveLibraryGame(input);
    }
  } catch {
    /* ignore */
  }
  return null;
}

/** Force-persist a non-empty shelf (Refresh restore after empty disk wipe). */
export function writeLibraryGames(games: LocalGame[]): LocalGame[] {
  if (!Array.isArray(games) || games.length === 0) {
    return loadLibrary();
  }
  return saveLibrary(games);
}

function applySidecarScreenshots(
  gameId: string,
  romPath: string,
  existing: string[] | null | undefined,
): string[] | null {
  const current = normalizeMediaUrls(existing, 8);
  if (current.length >= 3) return null;
  const local = findSidecarScreenshots(romPath, 8);
  if (local.length === 0) return null;
  try {
    const stored = storeScreenshotImages(gameId, local);
    const merged = normalizeMediaUrls([...current, ...stored], 8);
    return merged.length > current.length ? merged : null;
  } catch {
    return null;
  }
}

function hashFields(filePath: string): {
  contentCrc32: string | null;
  contentSha1: string | null;
  contentMd5: string | null;
} {
  try {
    const h = hashRomFile(filePath);
    return {
      contentCrc32: h.crc32,
      contentSha1: h.sha1,
      contentMd5: h.md5,
    };
  } catch {
    return { contentCrc32: null, contentSha1: null, contentMd5: null };
  }
}

async function hashFieldsAsync(filePath: string): Promise<{
  contentCrc32: string | null;
  contentSha1: string | null;
  contentMd5: string | null;
}> {
  try {
    const h = await hashRomFileAsync(filePath);
    return {
      contentCrc32: h.crc32,
      contentSha1: h.sha1,
      contentMd5: h.md5,
    };
  } catch {
    return { contentCrc32: null, contentSha1: null, contentMd5: null };
  }
}

function applySidecarCover(gameId: string, romPath: string): string | null {
  const sidecar = findSidecarCover(romPath);
  if (!sidecar) return null;
  try {
    return storeCoverImage(gameId, sidecar).coverArtUrl;
  } catch {
    return null;
  }
}

function normalizeGame(g: LocalGame): LocalGame {
  const shots = normalizeMediaUrls(
    Array.isArray((g as LocalGame).screenshotUrls)
      ? (g as LocalGame).screenshotUrls
      : [],
    8,
  );
  return {
    ...g,
    contentCrc32: g.contentCrc32 ?? null,
    contentSha1: g.contentSha1 ?? null,
    contentMd5: g.contentMd5 ?? null,
    coverArtUrl: g.coverArtUrl ?? null,
    coverRemoteUrl: g.coverRemoteUrl ?? null,
    bannerArtUrl: g.bannerArtUrl ?? null,
    bannerRemoteUrl: g.bannerRemoteUrl ?? null,
    titleScreenUrl: httpsArtUrl((g as LocalGame).titleScreenUrl) ?? null,
    raGameId: typeof g.raGameId === "number" ? g.raGameId : null,
    raHashCompatibility: normalizeRaHashCompatibility(
      (g as LocalGame).raHashCompatibility,
    ),
    developer: g.developer ?? null,
    publisher: g.publisher ?? null,
    genre: g.genre ?? null,
    year: g.year ?? null,
    description: g.description ?? null,
    metadataSource: g.metadataSource ?? null,
    customCoverOverride: Boolean(g.customCoverOverride),
    screenshotUrls: shots,
    coverMatchRev:
      typeof (g as LocalGame).coverMatchRev === "number"
        ? (g as LocalGame).coverMatchRev
        : undefined,
  };
}

/** Apply sidecar / local hash-index metadata onto a freshly scanned game. */
function applyResolvedMetadata(game: LocalGame): LocalGame {
  const meta = resolveGameMetadata({
    romPath: game.filePath,
    crc32: game.contentCrc32,
    sha1: game.contentSha1,
    currentTitle: game.title,
  });
  if (!meta) return game;
  return {
    ...game,
    title: meta.title || game.title,
    developer: meta.developer ?? game.developer,
    publisher: meta.publisher ?? game.publisher,
    genre: meta.genre ?? game.genre,
    year: meta.year ?? game.year,
    description: meta.description ?? game.description,
    metadataSource: meta.metadataSource ?? game.metadataSource,
  };
}

/**
 * Match a local BYO ROM by content hash for netplay guest join.
 * Prefer SHA-1, then CRC32. Case-insensitive. Does not download ROMs.
 */
export function findGameByContentHash(opts: {
  sha1?: string | null;
  crc32?: string | null;
  consoleSystem?: string | null;
  title?: string | null;
}): LocalGame | null {
  const sha1 = opts.sha1?.trim().toLowerCase() || null;
  const crc = opts.crc32?.trim().toLowerCase() || null;
  const system = opts.consoleSystem?.trim() || null;
  const games = loadLibrary();

  if (sha1) {
    const hit = games.find(
      (g) => g.contentSha1?.toLowerCase() === sha1,
    );
    if (hit) return hit;
  }
  if (crc) {
    const hits = games.filter(
      (g) => g.contentCrc32?.toLowerCase() === crc,
    );
    if (hits.length === 1) return hits[0]!;
    if (hits.length > 1 && system) {
      const sysHit = hits.find((g) => g.consoleSystem === system);
      if (sysHit) return sysHit;
    }
    if (hits.length > 1 && opts.title?.trim()) {
      const t = opts.title.trim().toLowerCase();
      const titleHit = hits.find((g) => g.title.toLowerCase() === t);
      if (titleHit) return titleHit;
    }
  }

  // Last-resort: unambiguous title + system (hashes missing on older library rows).
  if (system && opts.title?.trim()) {
    const t = opts.title.trim().toLowerCase();
    const titleHits = games.filter(
      (g) =>
        g.consoleSystem === system && g.title.toLowerCase() === t,
    );
    if (titleHits.length === 1) return titleHits[0]!;
  }

  return null;
}

/**
 * Warm in-memory shelf — scrape enqueue / keeper checks must not re-read the
 * full pretty-printed JSON for every game (large-library main thrash).
 * Falls back to disk load when cold.
 */
export function peekLibrary(): LocalGame[] {
  if (lastGoodLibrary.length > 0) return lastGoodLibrary;
  return loadLibrary();
}

export function loadLibrary(): LocalGame[] {
  try {
    const raw = fs.readFileSync(libraryPath(), "utf8");
    const parsed = JSON.parse(raw) as LibraryFile;
    if (!parsed || !Array.isArray(parsed.games)) {
      const restored = readLibraryBackup() ?? (lastGoodLibrary.length > 0 ? lastGoodLibrary : null);
      return restored && restored.length > 0 ? rememberGoodLibrary(restored) : [];
    }
    if (parsed.games.length === 0) {
      const restored = readLibraryBackup() ?? (lastGoodLibrary.length > 0 ? lastGoodLibrary : null);
      if (restored && restored.length > 0) return rememberGoodLibrary(restored);
    }
    let dirty = false;
    const games = parsed.games.map((g) => {
      let game = migrateConsoleSystem(normalizeGame(g as LocalGame));
      // Blank/missing ids break Play + scrape while tiles still render from
      // title/extension — heal from the absolute ROM path.
      if (
        (!game.id || typeof game.id !== "string" || !game.id.trim()) &&
        game.filePath
      ) {
        try {
          dirty = true;
          game = { ...game, id: gameIdForPath(path.resolve(game.filePath)) };
        } catch {
          /* keep row; resolveLibraryGame may still match by path/hash */
        }
      }
      // Re-clean dump-style titles (no DAT/Worker yet) and always heal junk
      // folder titles like “downloads” even after cover/meta scraped.
      const shouldRecleanTitle =
        game.filePath &&
        (isJunkLibraryFolderTitle(game.title) ||
          (!game.metadataSource && looksLikeDumpTitle(game.title)));
      if (shouldRecleanTitle) {
        const cleaned = deriveLibraryTitleFromPath(game.filePath);
        if (cleaned && cleaned !== game.title) {
          dirty = true;
          game = { ...game, title: cleaned };
        }
      }
      if (game.consoleSystem !== (g as LocalGame).consoleSystem) {
        dirty = true;
      }
      return game;
    });
    // Heal Store/homebrew covers so Library matches catalog art.
    const healed = applyStoreCatalogCoversToLibrary(
      games,
      (next) => {
        dirty = true;
        return next;
      },
    );
    if (dirty) saveLibrary(healed);
    return rememberGoodLibrary(healed);
  } catch {
    // Corrupt / mid-write JSON must not wipe the shelf — prefer bak / memory.
    const restored = readLibraryBackup() ?? (lastGoodLibrary.length > 0 ? lastGoodLibrary : null);
    if (restored && restored.length > 0) {
      return rememberGoodLibrary(restored);
    }
    return [];
  }
}

/** Coalesce scrape/patch disk writes — large shelves were pretty-printing the
 *  full JSON on every enrich (main thrash / IPC stall). Memory updates sync. */
const LIBRARY_DISK_FLUSH_MS = 280;
let pendingDiskGames: LocalGame[] | null = null;
let pendingDiskAllowEmpty = false;
let diskFlushTimer: ReturnType<typeof setTimeout> | null = null;

function writeLibraryDiskSync(
  games: LocalGame[],
  opts?: { allowEmpty?: boolean; pretty?: boolean },
): void {
  const allowEmpty = opts?.allowEmpty === true;
  const payload: LibraryFile = { version: 1, games };
  const dest = libraryPath();
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const tmp = `${dest}.${process.pid}.tmp`;
  // Hot path: compact JSON. Pretty only for rare intentional dumps.
  const body = opts?.pretty
    ? JSON.stringify(payload, null, 2)
    : JSON.stringify(payload);
  fs.writeFileSync(tmp, body, "utf8");
  try {
    fs.renameSync(tmp, dest);
  } catch {
    // Windows cannot rename-over an existing file — copy then unlink tmp.
    fs.copyFileSync(tmp, dest);
    try {
      fs.unlinkSync(tmp);
    } catch {
      /* ignore */
    }
  }
  if (games.length > 0 || allowEmpty) {
    try {
      fs.copyFileSync(dest, libraryBackupPath());
    } catch {
      /* bak is best-effort */
    }
  }
}

/** Flush coalesced library JSON before quit / critical ops. */
export function flushLibraryDiskNow(): void {
  if (diskFlushTimer) {
    clearTimeout(diskFlushTimer);
    diskFlushTimer = null;
  }
  if (!pendingDiskGames) return;
  const games = pendingDiskGames;
  const allowEmpty = pendingDiskAllowEmpty;
  pendingDiskGames = null;
  pendingDiskAllowEmpty = false;
  try {
    writeLibraryDiskSync(games, { allowEmpty, pretty: false });
  } catch {
    /* disk full / permissions — memory shelf still warm */
  }
}

function scheduleLibraryDiskFlush(
  games: LocalGame[],
  opts?: { allowEmpty?: boolean; immediate?: boolean },
): void {
  pendingDiskGames = games;
  pendingDiskAllowEmpty = opts?.allowEmpty === true;
  if (opts?.immediate) {
    flushLibraryDiskNow();
    return;
  }
  if (diskFlushTimer) clearTimeout(diskFlushTimer);
  diskFlushTimer = setTimeout(() => {
    diskFlushTimer = null;
    flushLibraryDiskNow();
  }, LIBRARY_DISK_FLUSH_MS);
}

/** Atomic replace so concurrent scrape/list never observes a truncated JSON. */
function saveLibrary(
  games: LocalGame[],
  opts?: { allowEmpty?: boolean; immediate?: boolean },
): LocalGame[] {
  const priorCount = Math.max(lastGoodLibrary.length, 0);
  const allowEmpty = opts?.allowEmpty === true;
  if (
    shouldRefuseEmptyLibraryWrite(
      games,
      Math.max(priorCount, lastGoodLibrary.length),
      allowEmpty,
    )
  ) {
    const keep =
      lastGoodLibrary.length > 0
        ? lastGoodLibrary
        : readLibraryBackup() ?? [];
    if (keep.length > 0) return rememberGoodLibrary(keep);
  }

  const remembered = rememberGoodLibrary(games, { allowEmpty });
  // Immediate for empty wipe / caller-critical; else debounce compact write.
  scheduleLibraryDiskFlush(remembered, {
    allowEmpty,
    immediate: opts?.immediate === true || allowEmpty,
  });
  return remembered;
}

export type ScanResult = {
  games: LocalGame[];
  added: number;
  pruned: number;
  rematched: number;
  folder: string;
};

function pathExists(filePath: string): boolean {
  try {
    return fs.existsSync(filePath);
  } catch {
    return false;
  }
}

/**
 * Build a scan row without reading ROM bytes.
 * Full-file CRC/MD5/SHA1 used to run on every Refresh and blocked first-run for
 * minutes on multi-GB dumps. Existing rows keep hashes via merge; new rows get
 * hashes from enrichGameMedia / the scrape queue (already gated on !contentMd5).
 */
function scannedRomFromPath(filePath: string): ScannedRom | null {
  const abs = path.resolve(filePath);
  const ext = path.extname(abs).toLowerCase();
  if (!ROM_EXTENSIONS.has(ext)) return null;
  let fileSize = 0;
  try {
    fileSize = fs.statSync(abs).size;
  } catch {
    return null;
  }
  const id = gameIdForPath(abs);
  const title = deriveLibraryTitleFromPath(abs);
  const coverArtUrl = applySidecarCover(id, abs);
  const screenshotUrls = applySidecarScreenshots(id, abs, []) ?? [];
  return {
    id,
    title,
    filePath: abs,
    extension: ext,
    consoleSystem: consoleSystemForRom(abs, ext),
    fileSize,
    contentCrc32: null,
    contentSha1: null,
    contentMd5: null,
    coverArtUrl,
    screenshotUrls,
  };
}

function finalizeMergedGames(games: LocalGame[]): LocalGame[] {
  return games.map((g) => {
    // Skip sidecar/DAT pass when the row already has resolved metadata.
    if (
      g.metadataSource &&
      (g.developer || g.publisher || g.genre || g.year || g.description)
    ) {
      return g;
    }
    return applyResolvedMetadata(g);
  });
}

export type MultiScanResult = {
  games: LocalGame[];
  added: number;
  pruned: number;
  rematched: number;
  foldersScanned: number;
};

export type ScanRomFoldersOptions = {
  /**
   * When true (default), Refresh may climb 2+ watched console shelves to their
   * shared parent. Add Games passes false so an explicit `Roms/N64` pick stays
   * scoped to that tree (nested titles still found via walkRomFiles).
   */
  expandSiblings?: boolean;
};

/**
 * Walk many library folders (parent + nested console shelves), then merge once
 * so Archive→ROM rematch works even when the zip lived in folder A and the
 * extract landed in folder B. Optionally expands multi-shelf watches to parent.
 */
export function scanRomFolders(
  folders: string[],
  options?: ScanRomFoldersOptions,
): MultiScanResult {
  const existing = loadLibrary();
  const now = new Date().toISOString();
  const scanned: ScannedRom[] = [];
  const seenPath = new Set<string>();
  let foldersScanned = 0;
  const roots =
    options?.expandSiblings === false
      ? preferParentOverRedundantChildren(
          [
            ...new Set(
              folders
                .map((f) => {
                  try {
                    return path.resolve(f);
                  } catch {
                    return "";
                  }
                })
                .filter(Boolean),
            ),
          ].filter((f) => {
            try {
              return fs.existsSync(f);
            } catch {
              return false;
            }
          }),
        )
      : expandLibraryScanRoots(folders);

  for (const folder of roots) {
    const abs = path.resolve(folder);
    try {
      if (!fs.existsSync(abs)) continue;
    } catch {
      continue;
    }
    const found = walkRomFiles(abs, ROM_EXTENSIONS);
    foldersScanned += 1;
    for (const filePath of found) {
      const key = filePath.replace(/\\/g, "/").toLowerCase();
      if (seenPath.has(key)) continue;
      const rom = scannedRomFromPath(filePath);
      if (!rom) continue;
      seenPath.add(key);
      scanned.push(rom);
    }
  }

  if (shouldSkipEmptyScanMerge(scanned.length, existing.length)) {
    // Empty / failed walk must never prune a good shelf (Refresh wipe).
    return {
      games: rememberGoodLibrary(existing),
      added: 0,
      pruned: 0,
      rematched: 0,
      foldersScanned,
    };
  }

  const merged = mergeLibraryScan(existing, scanned, {
    nowIso: now,
    pathExists,
    isExcluded: isPathExcluded,
  });
  // Always persist the merge. applyStoreCatalogCoversToLibrary only calls its
  // save callback when a Store cover patch lands — BYO ROM refreshes used to
  // skip saveLibrary, so rescanLibraryFolders reloaded a stale disk shelf
  // (removed entries stuck, new files never appeared).
  const games = persistLibraryMergeResult(
    finalizeMergedGames(merged.games),
    (rows) => applyStoreCatalogCoversToLibrary(rows, (g) => g),
    saveLibrary,
  );

  // Refresh heal (RGU-472 / RGU-473): drop Named_Titles remotes/locals, wipe
  // orphan + soft-rejected tiny disks (KI 256×224) even when an SGDB remote
  // already exists — needsPublicBanner used to treat those as done.
  // Also clear PS1 Libretro covers on PS2/PSP/etc. shelves (series collapse) —
  // custom Change Cover stays locked; good non-PS1 caches untouched.
  let artHealed = false;
  const healed = games.map((g) => {
    let bannerRemoteUrl = g.bannerRemoteUrl;
    let bannerArtUrl = g.bannerArtUrl;
    let coverRemoteUrl = g.coverRemoteUrl;
    let coverArtUrl = g.coverArtUrl;
    let raGameId = g.raGameId;
    let changed = false;
    if (
      typeof bannerRemoteUrl === "string" &&
      /Named_Titles/i.test(bannerRemoteUrl)
    ) {
      bannerRemoteUrl = null;
      changed = true;
    }
    if (
      typeof bannerArtUrl === "string" &&
      (/Named_Titles/i.test(bannerArtUrl) ||
        (isPublicHttpsUrl(bannerArtUrl) && isTitleScreenAssetUrl(bannerArtUrl)))
    ) {
      bannerArtUrl = null;
      changed = true;
    }
    if (isLocalDiskArtUrl(bannerArtUrl) && !localBannerArtUrlIfCached(g.id)) {
      bannerArtUrl = null;
      changed = true;
    }
    // Tiny / Named_Titles PNG still on disk under a local *-art:// URL.
    if (localBannerArtUrlIfCached(g.id) && !isCachedBannerHeroWorthy(g.id)) {
      clearStoredBanner(g.id);
      bannerArtUrl = null;
      changed = true;
    } else if (
      !isLocalDiskArtUrl(bannerArtUrl) &&
      localBannerArtUrlIfCached(g.id)
    ) {
      clearStoredBanner(g.id);
      changed = true;
    }

    // Wrong-series box art heal: one-shot rematch for PS2/PSP/etc. disc shelves
    // (GT3/GTA SA collapsed onto PS1 base art). Custom Change Cover stays.
    let coverMatchRev = g.coverMatchRev;
    if (
      !g.customCoverOverride &&
      shouldHealWrongConsoleCover(g.extension, g.consoleSystem, {
        coverRemoteUrl,
        coverArtUrl,
        coverMatchRev,
      })
    ) {
      clearStoredCover(g.id);
      coverRemoteUrl = null;
      coverArtUrl = null;
      // Drop stale title-matched RA id so Worker rematches on the right console.
      // Hash lookup / Worker rematch refill on the next scrape.
      raGameId = null;
      coverMatchRev = COVER_MATCH_REV;
      changed = true;
    }

    if (!changed) return g;
    artHealed = true;
    return {
      ...g,
      bannerRemoteUrl,
      bannerArtUrl,
      coverRemoteUrl,
      coverArtUrl,
      raGameId,
      coverMatchRev,
    };
  });
  const out = artHealed ? writeLibraryGames(healed) : games;

  return {
    games: out,
    added: merged.added,
    pruned: merged.pruned,
    rematched: merged.rematched,
    foldersScanned,
  };
}

/**
 * Add Games / explicit folder pick: scan only the selected tree (nested OK).
 * Does not climb a console shelf to its ROM-root parent (Roms/N64 stays N64).
 */
export function scanRomFolder(folder: string): ScanResult {
  const abs = path.resolve(folder);
  // Re-pick should undo prior Remove exclusions for files under this folder.
  try {
    const found = walkRomFiles(abs, ROM_EXTENSIONS);
    if (found.length > 0) clearExcludedPaths(found);
  } catch {
    /* ignore */
  }
  const result = scanRomFolders([abs], { expandSiblings: false });

  const settings = loadSettings();
  // Persist the exact pick. Do NOT coalesceSiblingConsoleFolders here — that
  // promoted N64→Roms whenever SNES (or another shelf) was already watched,
  // so the next Refresh/watch imported the entire ROM tree (RGU-352).
  // preferParent only drops a child when its parent is already watched.
  const nextFolders = preferParentOverRedundantChildren([
    ...settings.libraryFolders,
    abs,
  ]);
  const prevKey = settings.libraryFolders
    .map((f) => {
      try {
        return path.resolve(f);
      } catch {
        return f;
      }
    })
    .join("|");
  const nextKey = nextFolders
    .map((f) => {
      try {
        return path.resolve(f);
      } catch {
        return f;
      }
    })
    .join("|");
  if (prevKey !== nextKey) {
    saveSettings({ libraryFolders: nextFolders });
  }

  return {
    games: result.games,
    added: result.added,
    pruned: result.pruned,
    rematched: result.rematched,
    folder: abs,
  };
}

/**
 * Drop library rows whose ROM files no longer exist on disk.
 * Used by manual Refresh / folder-watch when a full folder scan already ran.
 */
export function pruneMissingLibraryGames(): {
  games: LocalGame[];
  pruned: number;
} {
  const existing = loadLibrary();
  const { games, pruned } = pruneMissingGames(existing, pathExists);
  if (pruned > 0) saveLibrary(games);
  return { games, pruned };
}

/** Add specific files (from multi-select dialog). */
export function addRomFiles(filePaths: string[]): LocalGame[] {
  // Explicit add / Store reinstall should undo a prior Remove exclusion.
  clearExcludedPaths(filePaths);
  const existing = loadLibrary();
  const now = new Date().toISOString();
  const scanned: ScannedRom[] = [];

  for (const filePath of filePaths) {
    const rom = scannedRomFromPath(filePath);
    if (rom) scanned.push(rom);
  }

  const merged = mergeLibraryScan(existing, scanned, {
    nowIso: now,
    pathExists,
    // Do not apply exclusions here — clearExcludedPaths already ran.
  });
  return persistLibraryMergeResult(
    finalizeMergedGames(merged.games),
    (rows) => applyStoreCatalogCoversToLibrary(rows, (g) => g),
    saveLibrary,
  );
}

export function removeGame(gameId: string): LocalGame[] {
  const games = loadLibrary();
  const target = games.find((g) => g.id === gameId);
  if (target?.filePath) {
    excludeLibraryPath(target.filePath);
  }
  const next = games.filter((g) => g.id !== gameId);
  // Intentional remove — allow last-game empty shelf.
  return saveLibrary(next, { allowEmpty: true });
}

export function markPlayed(gameId: string): LocalGame | null {
  const games = loadLibrary();
  const idx = games.findIndex((g) => g.id === gameId);
  if (idx < 0) return null;
  const updated = {
    ...games[idx]!,
    lastPlayedAt: new Date().toISOString(),
  };
  games[idx] = updated;
  saveLibrary(games);
  return updated;
}

function normalizeRaHashCompatibility(
  value: LocalGame["raHashCompatibility"] | undefined,
): LocalGame["raHashCompatibility"] {
  if (
    value === "compatible" ||
    value === "incompatible" ||
    value === "untested" ||
    value === "patch-required"
  ) {
    return value;
  }
  return null;
}

export function patchGameMeta(
  gameId: string,
  patch: Partial<
    Pick<
      LocalGame,
      | "remoteGameId"
      | "coverArtUrl"
      | "coverRemoteUrl"
      | "bannerArtUrl"
      | "bannerRemoteUrl"
      | "titleScreenUrl"
      | "raGameId"
      | "raHashCompatibility"
      | "title"
      | "consoleSystem"
      | "contentCrc32"
      | "contentSha1"
      | "contentMd5"
      | "developer"
      | "publisher"
      | "genre"
      | "year"
      | "description"
      | "metadataSource"
      | "customCoverOverride"
      | "screenshotUrls"
    >
  >,
): LocalGame | null {
  // Warm shelf — avoid sync full JSON read per scrape field patch.
  const games = peekLibrary().slice();
  const idx = games.findIndex((g) => g.id === gameId);
  if (idx < 0) return null;
  const updated = { ...games[idx]!, ...patch };
  games[idx] = updated;
  // Memory sync + coalesced compact disk write (hot scrape path).
  saveLibrary(games);
  return updated;
}

/**
 * Home/Library hover: ensure bannerArtUrl is local `*-art://` when disk or
 * remote banner exists. Returns the updated game when the row changed.
 * Pass `replace: true` after soft-reject when bannerRemoteUrl is an SGDB hero
 * so Named_Titles disk caches are overwritten (RGU-470).
 */
export async function ensureLocalBannerForGame(
  gameId: string,
  opts?: { replace?: boolean },
): Promise<LocalGame | null> {
  const id = String(gameId || "").trim();
  if (!id) return null;
  const game = loadLibrary().find((g) => g.id === id);
  if (!game) return null;
  const local = await ensureLocalBannerArtUrl(
    game.id,
    game.bannerArtUrl,
    game.bannerRemoteUrl,
    opts,
  );
  if (!local) return game;
  if (local === game.bannerArtUrl && !opts?.replace) return game;
  return patchGameMeta(game.id, { bannerArtUrl: local });
}

/** Persist a user-browsed cover image for this library entry. */
export function setCoverFromFile(
  gameId: string,
  imagePath: string,
): LocalGame | null {
  if (!fs.existsSync(imagePath)) return null;
  const stored = storeCoverImage(gameId, imagePath);
  return patchGameMeta(gameId, {
    coverArtUrl: stored.coverArtUrl,
    // Manual cover wins forever until the user changes or resets cover.
    customCoverOverride: true,
    // Local file is not a public URL — leave remote alone so web keeps last public art.
  });
}

/**
 * Clear Change Cover override and local cached file.
 * Display falls back to `coverRemoteUrl` (scrape/Store) when present.
 */
export function clearCustomCover(gameId: string): LocalGame | null {
  const id = String(gameId || "").trim();
  if (!id) return null;
  const game = loadLibrary().find((g) => g.id === id);
  if (!game) return null;
  clearStoredCover(id);
  const remote = (game.coverRemoteUrl || "").trim();
  return patchGameMeta(id, {
    customCoverOverride: false,
    // Drop local art URL so displayCoverUrl uses remote / re-scrape.
    coverArtUrl: remote || null,
  });
}

/**
 * Best-effort cover fill: sidecar (already applied on scan), then Libretro
 * Named_Boxarts (GitHub raw) by title + region variants. Caches locally.
 */
export async function enrichCoverArt(
  gameRef: string | LibraryGameRef,
): Promise<LocalGame | null> {
  return enrichGameMedia(gameRef, { coverOnly: true });
}

/**
 * Quiet auto-scrape: Worker (RA + SGDB + Libretro) when configured, else
 * local Libretro / sidecar / RA MD5. Soft-fails offline; never throws.
 * Respects `customCoverOverride` — never replaces a Change Cover image.
 */
export async function enrichGameMedia(
  gameRef: string | LibraryGameRef,
  opts?: { coverOnly?: boolean },
): Promise<LocalGame | null> {
  let game = resolveLibraryGameOrHeal(gameRef);
  if (!game) return null;
  const gameId = game.id;

  if (!game.contentCrc32 || !game.contentSha1 || !game.contentMd5) {
    // Async + yield — sync multi-GB hash wedged main during enrich storms.
    const hashes = await hashFieldsAsync(game.filePath);
    game = patchGameMeta(game.id, hashes) ?? { ...game, ...hashes };
  }

  const patch: Parameters<typeof patchGameMeta>[1] = {};
  const coverLocked = Boolean(game.customCoverOverride);

  // Prefer shared Worker enrichment (same results as web) when origin is set.
  if (!opts?.coverOnly) {
    const workerMeta = await fetchGameMetadataFromWorker({
      title: game.title,
      system: game.consoleSystem,
      extension: game.extension,
      md5: game.contentMd5,
      crc32: game.contentCrc32,
      raGameId: game.raGameId,
    });
    if (workerMeta) {
      if (
        workerMeta.title &&
        (looksLikeDumpTitle(game.title) ||
          isJunkLibraryFolderTitle(game.title))
      ) {
        patch.title = workerMeta.title;
      }
      if (!game.developer && workerMeta.developer) {
        patch.developer = workerMeta.developer;
      }
      if (!game.publisher && workerMeta.publisher) {
        patch.publisher = workerMeta.publisher;
      }
      if (!game.genre && workerMeta.genre) patch.genre = workerMeta.genre;
      if (!game.year && workerMeta.year) patch.year = workerMeta.year;
      if (!game.description && workerMeta.description) {
        patch.description = workerMeta.description;
      }
      if (workerMeta.raGameId != null) {
        const canonical = canonicalizeRaGameId(workerMeta.raGameId);
        if (
          canonical != null &&
          (game.raGameId == null ||
            isRaVirtualGameId(game.raGameId) ||
            game.raGameId !== canonical)
        ) {
          patch.raGameId = canonical;
        }
      }
      if (workerMeta.screenshots.length > 0) {
        const healed = normalizeMediaUrls(workerMeta.screenshots, 8);
        const existing = normalizeMediaUrls(game.screenshotUrls, 8);
        // Prefer Worker list whenever it is longer, or local gallery is short.
        if (
          healed.length > 0 &&
          (existing.length === 0 ||
            existing.length < 3 ||
            healed.length > existing.length)
        ) {
          patch.screenshotUrls = healed;
        }
      }
      if (workerMeta.sources.length) {
        const src = `worker:${workerMeta.sources.join("+")}`;
        if (!game.metadataSource) patch.metadataSource = src;
      }

      if (!coverLocked) {
        const workerCover = httpsArtUrl(workerMeta.coverUrl);
        const curCover = httpsArtUrl(game.coverRemoteUrl);
        // Replace when missing OR Worker rematched a different URL (series
        // heal after wrong PS1 base art). Custom Change Cover stays locked.
        if (workerCover && (!curCover || curCover !== workerCover)) {
          patch.coverRemoteUrl = workerCover;
          patch.coverArtUrl = workerCover;
          const local = await cacheRemoteCover(game.id, workerCover);
          if (local) patch.coverArtUrl = local;
        }
      }
      const workerBanner = httpsArtUrl(workerMeta.bannerUrl);
      // Libretro Named_Titles are title screens — not Home heroes (RGU-469).
      // SGDB heroes and other wide URLs still fill bannerRemoteUrl.
      const workerBannerIsTitleScreen =
        Boolean(workerBanner) && isTitleScreenAssetUrl(workerBanner);
      if (workerBanner && workerBannerIsTitleScreen) {
        if (!httpsArtUrl(patch.titleScreenUrl ?? game.titleScreenUrl)) {
          patch.titleScreenUrl = workerBanner;
        }
      } else if (workerBanner) {
        // Upgrade missing / Named_Titles remotes to SGDB heroes (RGU-470).
        // Prior gate `!isPublicHttpsUrl(bannerRemoteUrl)` left KI stuck on
        // Named_Titles remotes forever even when Worker returned a hero.
        const curRemote = httpsArtUrl(game.bannerRemoteUrl);
        if (
          !curRemote ||
          isTitleScreenAssetUrl(curRemote) ||
          curRemote !== workerBanner
        ) {
          patch.bannerRemoteUrl = workerBanner;
        }
      }
      {
        const bannerSource =
          workerBanner && !workerBannerIsTitleScreen
            ? workerBanner
            : isWideHeroBannerRemoteUrl(game.bannerRemoteUrl)
              ? httpsArtUrl(game.bannerRemoteUrl)
              : null;
        // Force re-cache when remote upgrades, was a title screen, or is an SGDB
        // hero (rematch may keep SGDB remote while disk is still Named_Titles —
        // RGU-471). Soft-reject UI also calls ensureLocalBanner({ replace: true }).
        const replaceDisk =
          Boolean(bannerSource) &&
          (patch.bannerRemoteUrl === bannerSource ||
            isTitleScreenAssetUrl(game.bannerRemoteUrl) ||
            isSteamGridDbHeroUrl(bannerSource));
        const localBanner = await ensureLocalBannerArtUrl(
          game.id,
          patch.bannerArtUrl ?? game.bannerArtUrl,
          bannerSource,
          replaceDisk ? { replace: true } : undefined,
        );
        if (localBanner) patch.bannerArtUrl = localBanner;
        else if (!isLocalDiskArtUrl(patch.bannerArtUrl ?? game.bannerArtUrl)) {
          // Prefer null over https so Home stays wash (never dual-decode remote).
          if (isPublicHttpsUrl(patch.bannerArtUrl ?? game.bannerArtUrl)) {
            patch.bannerArtUrl = null;
          }
        }
      }
      const workerTitleScreen = httpsArtUrl(workerMeta.titleScreenUrl);
      if (workerTitleScreen) {
        patch.titleScreenUrl = workerTitleScreen;
      }
    }
  }

  // Sidecar / Libretro fallback — never overwrite a manual Change Cover.
  if (!coverLocked && !game.coverArtUrl && !patch.coverArtUrl) {
    const sidecar = applySidecarCover(game.id, game.filePath);
    if (sidecar) patch.coverArtUrl = sidecar;
  }

  // Local snaps beside the ROM (`N64/<Game>/snap.png`, screenshots/, …).
  if (!opts?.coverOnly) {
    const sidecarShots = applySidecarScreenshots(
      game.id,
      game.filePath,
      patch.screenshotUrls ?? game.screenshotUrls,
    );
    if (sidecarShots) patch.screenshotUrls = sidecarShots;
  }

  const coverArt = patch.coverArtUrl ?? game.coverArtUrl;
  if (
    !coverLocked &&
    !isPublicHttpsUrl(game.coverRemoteUrl) &&
    !isPublicHttpsUrl(patch.coverRemoteUrl)
  ) {
    const promoted =
      httpsArtUrl(coverArt) || httpsArtUrl(game.coverRemoteUrl);
    if (promoted) {
      patch.coverRemoteUrl = promoted;
    } else {
      const remote = await tryLibretroArtUrl(
        game.title,
        game.extension,
        "boxart",
        game.consoleSystem,
      );
      if (remote) {
        patch.coverRemoteUrl = remote;
        if (!coverArt) {
          patch.coverArtUrl = remote;
          const local = await cacheRemoteCover(game.id, remote);
          if (local) patch.coverArtUrl = local;
        }
      }
    }
  }

  if (!opts?.coverOnly) {
    const bannerArt = patch.bannerArtUrl ?? game.bannerArtUrl;
    if (
      !isPublicHttpsUrl(game.bannerRemoteUrl) &&
      !isPublicHttpsUrl(patch.bannerRemoteUrl)
    ) {
      const promotedBanner =
        httpsArtUrl(bannerArt) || httpsArtUrl(game.bannerRemoteUrl);
      if (promotedBanner) {
        patch.bannerRemoteUrl = promotedBanner;
      } else {
        // Libretro "banner" pack is Named_Titles — title screens for Highlights,
        // not Home full-bleed heroes (RGU-469). Never promote into bannerArtUrl.
        const remoteTitle = await tryLibretroArtUrl(
          game.title,
          game.extension,
          "banner",
          game.consoleSystem,
        );
        if (remoteTitle) {
          if (!httpsArtUrl(patch.titleScreenUrl ?? game.titleScreenUrl)) {
            patch.titleScreenUrl = remoteTitle;
            const currentShots = normalizeMediaUrls(
              patch.screenshotUrls ?? game.screenshotUrls,
              8,
            );
            if (!currentShots.includes(remoteTitle)) {
              patch.screenshotUrls = normalizeMediaUrls(
                [remoteTitle, ...currentShots],
                8,
              );
            }
          }
        }
      }
    }

    // Offline / Worker-thin fallback: pad screenshots toward ≥3 via Libretro snaps.
    {
      const currentShots = normalizeMediaUrls(
        patch.screenshotUrls ?? game.screenshotUrls,
        8,
      );
      if (currentShots.length < 3) {
        const snaps = await tryLibretroSnapUrls(
          game.title,
          game.extension,
          3 - currentShots.length + 1,
          game.consoleSystem,
        );
        const merged = normalizeMediaUrls([...currentShots, ...snaps], 8);
        if (merged.length > currentShots.length) {
          patch.screenshotUrls = merged;
        }
      }
    }

    // RA hash → game id + compatibility for **any** title. Always re-check when
    // we have an MD5 so untested/incompatible dumps keep a warn after
    // canonicalize strips the Connect virtual id.
    {
      const effectiveRa = patch.raGameId ?? game.raGameId;
      if (effectiveRa != null && isRaVirtualGameId(effectiveRa)) {
        const healed = canonicalizeRaGameId(effectiveRa);
        if (healed != null) patch.raGameId = healed;
        const { compatibility } = decodeRaVirtualGameId(effectiveRa);
        patch.raHashCompatibility = compatibility;
      }
      const md5 = patch.contentMd5 ?? game.contentMd5;
      if (md5) {
        const hit = await lookupRaHashForRom({
          md5,
          filePath: game.filePath,
          extension: game.extension,
          fileSize: game.fileSize,
        });
        if (hit) {
          if (
            game.raGameId == null ||
            isRaVirtualGameId(game.raGameId) ||
            game.raGameId !== hit.gameId ||
            patch.raGameId == null
          ) {
            patch.raGameId = hit.gameId;
          }
          patch.raHashCompatibility = hit.compatibility;
        }
      }
    }

    // Fill metadata gaps from local sidecar / hash index.
    const withMeta = applyResolvedMetadata({
      ...game,
      ...patch,
      coverArtUrl: patch.coverArtUrl ?? game.coverArtUrl,
      bannerArtUrl: patch.bannerArtUrl ?? game.bannerArtUrl,
    } as LocalGame);
    if (withMeta.title !== game.title && !patch.title) {
      patch.title = withMeta.title;
    }
    if (withMeta.developer !== game.developer && !patch.developer) {
      patch.developer = withMeta.developer;
    }
    if (withMeta.publisher !== game.publisher && !patch.publisher) {
      patch.publisher = withMeta.publisher;
    }
    if (withMeta.genre !== game.genre && !patch.genre) {
      patch.genre = withMeta.genre;
    }
    if (withMeta.year !== game.year && !patch.year) patch.year = withMeta.year;
    if (withMeta.description !== game.description && !patch.description) {
      patch.description = withMeta.description;
    }
    if (withMeta.metadataSource !== game.metadataSource && !patch.metadataSource) {
      patch.metadataSource = withMeta.metadataSource;
    }
  }

  if (Object.keys(patch).length === 0) {
    return loadLibrary().find((g) => g.id === gameId) ?? game;
  }
  return patchGameMeta(game.id, patch) ?? game;
}

/**
 * Best-effort metadata: ensure hashes, then sidecar .nfo/.txt + local hash
 * index (OpenVGDB / libretro DAT–shaped JSON under userData). Stub is empty
 * offline — UI still shows slots when fields appear.
 */
export function enrichMetadata(
  gameRef: string | LibraryGameRef,
): LocalGame | null {
  const game = resolveLibraryGame(gameRef);
  if (!game) return null;

  let current = game;
  if (
    !current.contentCrc32 ||
    !current.contentSha1 ||
    !current.contentMd5
  ) {
    const hashes = hashFields(current.filePath);
    current =
      patchGameMeta(current.id, hashes) ??
      ({ ...current, ...hashes } as LocalGame);
  }

  const resolved = applyResolvedMetadata(current);
  if (
    resolved.title === current.title &&
    resolved.developer === current.developer &&
    resolved.publisher === current.publisher &&
    resolved.genre === current.genre &&
    resolved.year === current.year &&
    resolved.description === current.description &&
    resolved.metadataSource === current.metadataSource
  ) {
    return current;
  }

  return (
    patchGameMeta(current.id, {
      title: resolved.title,
      developer: resolved.developer,
      publisher: resolved.publisher,
      genre: resolved.genre,
      year: resolved.year,
      description: resolved.description,
      metadataSource: resolved.metadataSource,
    }) ?? resolved
  );
}
