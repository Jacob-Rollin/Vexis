/**
 * Pure library merge helpers: prune missing paths and rematch Archive → ROM.
 * Kept free of Electron so unit tests can cover the Jacob tester ARCHIVE bug.
 */

export type MergeableGame = {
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
  coverRemoteUrl: string | null;
  bannerArtUrl: string | null;
  bannerRemoteUrl: string | null;
  titleScreenUrl: string | null;
  raGameId: number | null;
  raHashCompatibility:
    | "compatible"
    | "incompatible"
    | "untested"
    | "patch-required"
    | null;
  contentCrc32: string | null;
  contentSha1: string | null;
  contentMd5: string | null;
  developer: string | null;
  publisher: string | null;
  genre: string | null;
  year: string | null;
  description: string | null;
  metadataSource: string | null;
  customCoverOverride: boolean;
  screenshotUrls: string[];
};

export type ScannedRom = {
  id: string;
  title: string;
  filePath: string;
  extension: string;
  consoleSystem: string;
  fileSize: number;
  contentCrc32: string | null;
  contentSha1: string | null;
  contentMd5: string | null;
  coverArtUrl: string | null;
  /** Optional local sidecar snaps from the per-game ROM folder. */
  screenshotUrls?: string[];
};

export type LibraryMergeResult<T extends MergeableGame> = {
  games: T[];
  added: number;
  pruned: number;
  rematched: number;
};

const ARCHIVE_EXTS = new Set([".zip", ".7z"]);

export function isArchiveExtension(extension: string): boolean {
  return ARCHIVE_EXTS.has((extension || "").toLowerCase());
}

export function isArchiveGame(game: {
  extension?: string | null;
  consoleSystem?: string | null;
}): boolean {
  if (isArchiveExtension(game.extension || "")) return true;
  return (game.consoleSystem || "").trim().toLowerCase() === "archive";
}

function normPath(filePath: string): string {
  return filePath.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
}

function titleKey(title: string): string {
  return title.trim().toLowerCase();
}

function titleSystemKey(title: string, system: string): string {
  return `${title.trim().toLowerCase()}::${system.trim().toLowerCase()}`;
}

function basenameStem(filePath: string): string {
  const base =
    filePath.replace(/\\/g, "/").split("/").pop() || filePath;
  return base.replace(/\.[^.]+$/, "").toLowerCase();
}

function normPathKey(filePath: string): string {
  return filePath.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
}

/** True when the rematched ROM bytes/path likely changed (Rev / dump swap). */
export function romFileLikelyChanged(
  previous: Pick<MergeableGame, "filePath" | "fileSize">,
  next: Pick<ScannedRom, "filePath" | "fileSize">,
): boolean {
  if (normPathKey(previous.filePath) !== normPathKey(next.filePath)) {
    return true;
  }
  const prevSize = Number(previous.fileSize) || 0;
  const nextSize = Number(next.fileSize) || 0;
  return prevSize > 0 && nextSize > 0 && prevSize !== nextSize;
}

function isNamedTitlesUrl(url: string | null | undefined): boolean {
  return typeof url === "string" && /Named_Titles/i.test(url.trim());
}

/**
 * Prefer keeping play history / art / cloud ids from the displaced row when a
 * ROM reappears under a new path (zip → extracted, or folder move).
 *
 * When the file path/size changes (KI Rev 1 swap), clear content hashes and
 * drop Named_Titles / stale local banner disks so enrich re-hashes and can
 * upgrade to Worker SGDB heroes (RGU-471). Fast scan always leaves next.*
 * hashes null — never keep the previous dump's MD5 across a rematch.
 */
export function inheritGameIdentity<T extends MergeableGame>(
  previous: T,
  next: ScannedRom,
  nowIso: string,
): T {
  const fileChanged = romFileLikelyChanged(previous, next);
  const keepWideRemote =
    previous.bannerRemoteUrl &&
    !isNamedTitlesUrl(previous.bannerRemoteUrl)
      ? previous.bannerRemoteUrl
      : null;

  return {
    ...previous,
    // Keep previous.id so local favorites + loc_* cloud rows stay linked.
    title: next.title || previous.title,
    filePath: next.filePath,
    extension: next.extension,
    consoleSystem: next.consoleSystem,
    fileSize: next.fileSize,
    addedAt: previous.addedAt || nowIso,
    lastPlayedAt: previous.lastPlayedAt,
    remoteGameId: previous.remoteGameId,
    coverArtUrl: next.coverArtUrl || previous.coverArtUrl,
    coverRemoteUrl: previous.coverRemoteUrl,
    // New bytes → re-cache banner from remote (soft-reject Named_Titles disk).
    bannerArtUrl: fileChanged ? null : previous.bannerArtUrl,
    bannerRemoteUrl: fileChanged
      ? keepWideRemote
      : previous.bannerRemoteUrl,
    titleScreenUrl: previous.titleScreenUrl,
    raGameId: previous.raGameId,
    raHashCompatibility: previous.raHashCompatibility ?? null,
    // Fast scan never hashes; do not inherit prior dump MD5 across Rematch.
    contentCrc32: fileChanged
      ? next.contentCrc32
      : (next.contentCrc32 ?? previous.contentCrc32),
    contentSha1: fileChanged
      ? next.contentSha1
      : (next.contentSha1 ?? previous.contentSha1),
    contentMd5: fileChanged
      ? next.contentMd5
      : (next.contentMd5 ?? previous.contentMd5),
    developer: previous.developer,
    publisher: previous.publisher,
    genre: previous.genre,
    year: previous.year,
    description: previous.description,
    metadataSource: previous.metadataSource,
    customCoverOverride: previous.customCoverOverride,
    screenshotUrls: (() => {
      const prev = Array.isArray(previous.screenshotUrls)
        ? previous.screenshotUrls.filter((u) => typeof u === "string" && u.trim())
        : [];
      if (prev.length > 0) return prev;
      return Array.isArray(next.screenshotUrls)
        ? next.screenshotUrls.filter((u) => typeof u === "string" && u.trim())
        : [];
    })(),
  };
}

function pickDisplacedMatch<T extends MergeableGame>(
  scanned: ScannedRom,
  displaced: T[],
): T | null {
  if (displaced.length === 0) return null;

  const t = titleKey(scanned.title);
  if (!t) return null;

  // Archive → real ROM: match by title only (system was "Archive").
  if (!isArchiveExtension(scanned.extension)) {
    const archiveHits = displaced.filter(
      (g) => isArchiveGame(g) && titleKey(g.title) === t,
    );
    if (archiveHits.length === 1) return archiveHits[0]!;
    if (archiveHits.length > 1) {
      const stem = basenameStem(scanned.filePath);
      const byStem = archiveHits.find(
        (g) => basenameStem(g.filePath) === stem,
      );
      if (byStem) return byStem;
      return archiveHits[0]!;
    }
  }

  // Path move of a real ROM: title + system.
  const systemKey = titleSystemKey(scanned.title, scanned.consoleSystem);
  const systemHits = displaced.filter(
    (g) =>
      !isArchiveGame(g) &&
      titleSystemKey(g.title, g.consoleSystem) === systemKey,
  );
  if (systemHits.length === 1) return systemHits[0]!;
  if (systemHits.length > 1) {
    const sameExt = systemHits.filter(
      (g) =>
        (g.extension || "").toLowerCase() ===
        (scanned.extension || "").toLowerCase(),
    );
    if (sameExt.length === 1) return sameExt[0]!;
    return systemHits[0]!;
  }

  return null;
}

function newGameFromScan(rom: ScannedRom, nowIso: string): MergeableGame {
  return {
    id: rom.id,
    title: rom.title,
    filePath: rom.filePath,
    extension: rom.extension,
    consoleSystem: rom.consoleSystem,
    fileSize: rom.fileSize,
    addedAt: nowIso,
    lastPlayedAt: null,
    remoteGameId: null,
    coverArtUrl: rom.coverArtUrl,
    coverRemoteUrl: null,
    bannerArtUrl: null,
    bannerRemoteUrl: null,
    titleScreenUrl: null,
    raGameId: null,
    raHashCompatibility: null,
    contentCrc32: rom.contentCrc32,
    contentSha1: rom.contentSha1,
    contentMd5: rom.contentMd5,
    developer: null,
    publisher: null,
    genre: null,
    year: null,
    description: null,
    metadataSource: null,
    customCoverOverride: false,
    screenshotUrls: Array.isArray(rom.screenshotUrls)
      ? rom.screenshotUrls.filter((u) => typeof u === "string" && u.trim())
      : [],
  };
}

/**
 * Merge scanned ROM files into the library:
 * 1. Rematch missing-path rows (esp. Archive) onto new real ROM paths.
 * 2. Add brand-new files.
 * 3. Drop Archive duplicates when a real ROM for the same title exists.
 * 4. Prune any remaining rows whose filePath no longer exists.
 */
export function mergeLibraryScan<T extends MergeableGame>(
  existing: T[],
  scanned: ScannedRom[],
  opts: {
    nowIso: string;
    pathExists: (filePath: string) => boolean;
    /** Normalized paths the user removed — never re-add on refresh/rescan. */
    isExcluded?: (filePath: string) => boolean;
  },
): LibraryMergeResult<T> {
  const byId = new Map<string, T>();
  for (const g of existing) byId.set(g.id, g);

  const pathToId = new Map<string, string>();
  for (const g of byId.values()) {
    pathToId.set(normPath(g.filePath), g.id);
  }

  const excluded = opts.isExcluded ?? (() => false);
  const activeScanned = scanned.filter((s) => !excluded(s.filePath));
  const scannedPaths = new Set(activeScanned.map((s) => normPath(s.filePath)));

  // Rows whose file is gone — candidates for rematch / prune.
  let displaced = [...byId.values()].filter((g) => {
    const np = normPath(g.filePath);
    return !scannedPaths.has(np) && !opts.pathExists(g.filePath);
  });

  let added = 0;
  let rematched = 0;

  for (const rom of activeScanned) {
    const np = normPath(rom.filePath);
    const existingId = pathToId.get(np);
    if (existingId && byId.has(existingId)) {
      // Refresh may re-infer console (PS2 shelf → PS2) without rematching path.
      const prev = byId.get(existingId)!;
      if (
        rom.consoleSystem &&
        rom.consoleSystem !== prev.consoleSystem &&
        (rom.consoleSystem === "PS2" ||
          rom.consoleSystem === "PSP" ||
          rom.consoleSystem === "Dreamcast" ||
          rom.consoleSystem === "GameCube")
      ) {
        byId.set(existingId, {
          ...prev,
          consoleSystem: rom.consoleSystem,
          fileSize: rom.fileSize || prev.fileSize,
          extension: rom.extension || prev.extension,
        });
      }
      continue;
    }
    if (byId.has(rom.id)) continue;

    const match = pickDisplacedMatch(rom, displaced);
    if (match) {
      displaced = displaced.filter((g) => g.id !== match.id);
      byId.delete(match.id);
      pathToId.delete(normPath(match.filePath));
      const updated = inheritGameIdentity(match, rom, opts.nowIso);
      byId.set(updated.id, updated);
      pathToId.set(np, updated.id);
      rematched += 1;
      continue;
    }

    const created = newGameFromScan(rom, opts.nowIso) as T;
    byId.set(created.id, created);
    pathToId.set(np, created.id);
    added += 1;
  }

  // Prefer real ROM over Archive when both exist for the same title.
  const realByTitle = new Map<string, T>();
  for (const g of byId.values()) {
    if (isArchiveGame(g)) continue;
    const key = titleKey(g.title);
    if (!key) continue;
    if (!realByTitle.has(key)) realByTitle.set(key, g);
  }
  for (const g of [...byId.values()]) {
    if (!isArchiveGame(g)) continue;
    const key = titleKey(g.title);
    if (key && realByTitle.has(key)) {
      byId.delete(g.id);
      rematched += 1;
    }
  }

  // Final prune: anything still pointing at a missing path.
  let pruned = 0;
  for (const g of [...byId.values()]) {
    if (!opts.pathExists(g.filePath)) {
      byId.delete(g.id);
      pruned += 1;
    }
  }

  const games = [...byId.values()].sort((a, b) =>
    a.title.localeCompare(b.title, undefined, { sensitivity: "base" }),
  );

  return { games, added, pruned, rematched };
}

/** Drop library rows whose ROM file is gone (no rematch). */
export function pruneMissingGames<T extends MergeableGame>(
  existing: T[],
  pathExists: (filePath: string) => boolean,
): { games: T[]; pruned: number } {
  let pruned = 0;
  const games = existing.filter((g) => {
    if (pathExists(g.filePath)) return true;
    pruned += 1;
    return false;
  });
  return { games, pruned };
}
