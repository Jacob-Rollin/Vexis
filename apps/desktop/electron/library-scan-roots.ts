/**
 * Pure helpers for recursive ROM folder walks and normalizing watched roots.
 *
 * Add Games / Refresh must stay scoped to each watched path (RGU-352):
 * never climb `Roms/N64` → `Roms`. Nested titles under a pick are covered by
 * `walkRomFiles`. To import every console, add the `Roms` parent explicitly.
 */
import fs from "node:fs";
import path from "node:path";
import { cleanRomTitle } from "@retro-gaming/shared/roms/cleanTitle";

/** Folder basenames that usually mean a console shelf under a shared ROM root. */
const CONSOLE_FOLDER_NAMES = new Set(
  [
    "nes",
    "famicom",
    "famicom disk system",
    "fds",
    "snes",
    "super nintendo",
    "super nintendo entertainment system",
    "sfc",
    "n64",
    "nintendo 64",
    "nintendo64",
    "ultra 64",
    "ultra64",
    "gb",
    "game boy",
    "gameboy",
    "gbc",
    "game boy color",
    "gameboy color",
    "gba",
    "game boy advance",
    "gameboy advance",
    "nds",
    "nintendo ds",
    "ds",
    "3ds",
    "nintendo 3ds",
    "genesis",
    "mega drive",
    "megadrive",
    "sega genesis",
    "sms",
    "master system",
    "game gear",
    "gg",
    "ps1",
    "psx",
    "playstation",
    "playstation 1",
    "playstation1",
    "psp",
    "playstation portable",
    "ps2",
    "playstation 2",
    "playstation2",
    "dreamcast",
    "dc",
    "gamecube",
    "ngc",
    "wii",
    "switch",
    "arcade",
    "neogeo",
    "neo geo",
    "pc engine",
    "tg16",
    "turbografx",
    "wonderswan",
    "ngp",
    "neo geo pocket",
  ].map((s) => s.toLowerCase()),
);

/** Parent folder names that look like a shared ROM library root. */
const ROM_ROOT_FOLDER_NAMES = new Set(
  [
    "roms",
    "rom",
    "games",
    "game",
    "retro",
    "retropie",
    "retroarch",
    "emulation",
    "emulators",
    "library",
    "rom library",
    "roms library",
    "byo",
    "homebrew",
  ].map((s) => s.toLowerCase()),
);

export function isRomLibraryRootName(name: string): boolean {
  const key = (name || "").trim().toLowerCase().replace(/[_-]+/g, " ");
  if (!key) return false;
  if (ROM_ROOT_FOLDER_NAMES.has(key)) return true;
  return ROM_ROOT_FOLDER_NAMES.has(key.replace(/\s+/g, ""));
}

/**
 * Parent folders that are storage buckets / OS dumps — never living-room titles.
 * RetroArch’s `downloads/` is the dogfood case (Killer Instinct → “downloads”).
 */
const JUNK_TITLE_PARENT_NAMES = new Set(
  [
    "download",
    "downloads",
    "downloaded",
    "tmp",
    "temp",
    "temporary",
    "extract",
    "extracted",
    "extracting",
    "unzip",
    "unzipped",
    "incoming",
    "inbox",
    "dump",
    "dumps",
    "misc",
    "other",
    "unsorted",
    "loose",
    "new",
    "new folder",
    "desktop",
    "documents",
    "files",
    "data",
    "isos",
    "iso",
    "bins",
  ].map((s) => s.toLowerCase()),
);

/** True when a folder basename must not become the library tile title. */
export function isJunkTitleParentFolderName(name: string): boolean {
  const key = (name || "").trim().toLowerCase().replace(/[_-]+/g, " ");
  if (!key) return false;
  if (JUNK_TITLE_PARENT_NAMES.has(key)) return true;
  return JUNK_TITLE_PARENT_NAMES.has(key.replace(/\s+/g, ""));
}

/**
 * True when a stored library title is just a junk parent folder name
 * (e.g. “downloads”) and should be re-derived from the ROM path / catalog.
 */
export function isJunkLibraryFolderTitle(title: string): boolean {
  return isJunkTitleParentFolderName(title);
}

/**
 * Display title only — `filePath` stays the original dump name for launch.
 * Prefer a real per-game parent (`N64/Killer Instinct/*.sfc`); ignore console
 * shelves, ROM roots, and junk buckets like RetroArch `downloads/`.
 */
export function deriveLibraryTitleFromPath(filePath: string): string {
  try {
    const abs = path.resolve(filePath);
    const parentName = path.basename(path.dirname(abs));
    if (
      parentName &&
      !isConsoleShelfFolderName(parentName) &&
      !isRomLibraryRootName(parentName) &&
      !isJunkTitleParentFolderName(parentName)
    ) {
      const fromParent = cleanRomTitle(parentName);
      if (fromParent) return fromParent;
    }
  } catch {
    /* fall through */
  }
  return cleanRomTitle(filePath) || path.basename(filePath);
}

export function isConsoleShelfFolderName(name: string): boolean {
  const key = (name || "").trim().toLowerCase().replace(/[_-]+/g, " ");
  if (!key) return false;
  if (CONSOLE_FOLDER_NAMES.has(key)) return true;
  // Compact forms: "nintendo64", "gameboyadvance"
  const compact = key.replace(/\s+/g, "");
  return CONSOLE_FOLDER_NAMES.has(compact);
}

function resolveSafe(folder: string): string | null {
  try {
    const abs = path.resolve(folder);
    return abs || null;
  } catch {
    return null;
  }
}

function pathExists(abs: string): boolean {
  try {
    return fs.existsSync(abs);
  } catch {
    return false;
  }
}

function isDirEntry(full: string, entry: fs.Dirent): boolean {
  if (entry.isDirectory()) return true;
  if (entry.isSymbolicLink()) {
    try {
      return fs.statSync(full).isDirectory();
    } catch {
      return false;
    }
  }
  // Windows junctions / cloud placeholders sometimes report neither.
  try {
    return fs.statSync(full).isDirectory();
  } catch {
    return false;
  }
}

function isFileEntry(full: string, entry: fs.Dirent): boolean {
  if (entry.isFile()) return true;
  if (entry.isSymbolicLink()) {
    try {
      return fs.statSync(full).isFile();
    } catch {
      return false;
    }
  }
  try {
    return fs.statSync(full).isFile();
  } catch {
    return false;
  }
}

/**
 * Recursive ROM file walk (depth-limited). Follows directory symlinks/junctions
 * via stat fallback so nested console shelves are not skipped as "flat only".
 */
export function walkRomFiles(
  dir: string,
  romExtensions: ReadonlySet<string>,
  out: string[] = [],
  depth = 0,
  maxDepth = 8,
): string[] {
  if (depth > maxDepth) return out;
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (isDirEntry(full, entry)) {
      if (entry.name.startsWith(".")) continue;
      walkRomFiles(full, romExtensions, out, depth + 1, maxDepth);
    } else if (isFileEntry(full, entry)) {
      const ext = path.extname(entry.name).toLowerCase();
      if (romExtensions.has(ext)) out.push(full);
    }
  }
  return out;
}

/**
 * Lift `Roms/N64/<Game Folder>` watches up to the console shelf (`Roms/N64`).
 * Does **not** climb `Roms/N64` → `Roms` (RGU-352). Jacob’s N64 layout stores
 * one folder per title; Refresh/heal must watch the shelf so Play/scrape keep a
 * stable tree and sibling titles stay discoverable.
 */
export function liftPerGameFoldersToConsoleShelf(
  folders: readonly string[],
): string[] {
  const resolved = [
    ...new Set(
      folders
        .map((f) => resolveSafe(f))
        .filter((f): f is string => Boolean(f)),
    ),
  ].filter(pathExists);

  if (resolved.length === 0) return [];

  const out = new Set<string>();
  for (const abs of resolved) {
    const parent = path.dirname(abs);
    const base = path.basename(abs);
    if (
      parent &&
      parent !== abs &&
      pathExists(parent) &&
      isConsoleShelfFolderName(path.basename(parent)) &&
      !isConsoleShelfFolderName(base) &&
      !isRomLibraryRootName(base)
    ) {
      out.add(path.resolve(parent));
    } else {
      out.add(abs);
    }
  }
  return [...out];
}

/**
 * Normalize watched library folders for a scan. Never climbs a console shelf
 * to its ROM-root parent — Add Games / Refresh of `Roms/N64` must stay N64-only
 * (RGU-352). Per-game folders under a console shelf (`N64/Super Mario 64`) are
 * lifted to that shelf so nested `*.z64` stays in one watch (RGU-356). Nested
 * titles under each watched path are still found via `walkRomFiles`. To import
 * every console, the user adds the `Roms` parent.
 */
export function expandLibraryScanRoots(folders: readonly string[]): string[] {
  const resolved = [
    ...new Set(
      folders
        .map((f) => resolveSafe(f))
        .filter((f): f is string => Boolean(f)),
    ),
  ].filter(pathExists);

  if (resolved.length === 0) return [];
  return preferParentOverRedundantChildren(
    liftPerGameFoldersToConsoleShelf(resolved),
  );
}

/**
 * When a parent and its children are both listed, keep the parent only —
 * recursive walk already covers nested console folders.
 */
export function preferParentOverRedundantChildren(
  folders: readonly string[],
): string[] {
  const resolved = [
    ...new Set(
      folders
        .map((f) => resolveSafe(f))
        .filter((f): f is string => Boolean(f)),
    ),
  ];
  if (resolved.length <= 1) return resolved;

  const normalized = resolved.map((f) => ({
    abs: f,
    key: f.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase(),
  }));

  return normalized
    .filter((item) => {
      const coveredByParent = normalized.some((other) => {
        if (other.key === item.key) return false;
        return (
          item.key.startsWith(`${other.key}/`) ||
          item.key.startsWith(`${other.key}\\`)
        );
      });
      return !coveredByParent;
    })
    .map((item) => item.abs);
}

/**
 * Normalize Settings.libraryFolders without promoting console shelves to a
 * shared ROM root. Never rewrite `Roms/N64` → `Roms`. Does rewrite
 * `Roms/N64/<Game>` → `Roms/N64` so per-game folder heals stay on the shelf.
 */
export function coalesceSiblingConsoleFolders(
  folders: readonly string[],
): string[] {
  const resolved = [
    ...new Set(
      folders
        .map((f) => resolveSafe(f))
        .filter((f): f is string => Boolean(f)),
    ),
  ].filter(pathExists);

  if (resolved.length === 0) return [];
  return preferParentOverRedundantChildren(
    liftPerGameFoldersToConsoleShelf(resolved),
  );
}
