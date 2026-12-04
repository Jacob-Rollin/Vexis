/**
 * Pure helpers for recursive ROM folder walks and expanding watched roots so
 * per-console subfolders under a shared parent (Roms/NES + Roms/N64) are found
 * on Add Games / import / Refresh — not only flat files in the watched dir.
 */
import fs from "node:fs";
import path from "node:path";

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
    "psp",
    "ps2",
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

function parentHasSiblingConsoleShelf(parent: string, selfAbs: string): boolean {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(parent, { withFileTypes: true });
  } catch {
    return false;
  }
  const selfKey = path.resolve(selfAbs).replace(/\\/g, "/").toLowerCase();
  for (const entry of entries) {
    const full = path.join(parent, entry.name);
    if (!isDirEntry(full, entry)) continue;
    if (entry.name.startsWith(".")) continue;
    const key = path.resolve(full).replace(/\\/g, "/").toLowerCase();
    if (key === selfKey) continue;
    if (isConsoleShelfFolderName(entry.name)) return true;
  }
  return false;
}

/** Climb one level when the shelf sits under a ROM root or beside other consoles. */
function shouldClimbConsoleShelfToParent(abs: string): string | null {
  if (!isConsoleShelfFolderName(path.basename(abs))) return null;
  const parent = path.dirname(abs);
  if (!parent || parent === abs || !pathExists(parent)) return null;
  if (isRomLibraryRootName(path.basename(parent))) return parent;
  if (parentHasSiblingConsoleShelf(parent, abs)) return parent;
  return null;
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
 * Expand watched library folders so a shared parent of per-console shelves is
 * scanned. Example: watching `Roms/NES` (+ optionally `Roms/SNES`) also scans
 * `Roms`, which picks up nested `Roms/N64/*.z64`.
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

  const extra = new Set<string>();

  // 2+ watched dirs under the same parent → scan that parent (siblings too).
  const byParent = new Map<string, string[]>();
  for (const abs of resolved) {
    const parent = path.dirname(abs);
    if (!parent || parent === abs) continue;
    const list = byParent.get(parent) ?? [];
    list.push(abs);
    byParent.set(parent, list);
  }
  for (const [parent, kids] of byParent) {
    if (kids.length >= 2 && pathExists(parent)) {
      extra.add(parent);
    }
  }

  // Console-named shelf under a ROM root (or beside other console shelves) →
  // also scan parent so nested/sibling N64 etc. appear on Refresh.
  for (const abs of resolved) {
    const parent = shouldClimbConsoleShelfToParent(abs);
    if (parent) extra.add(parent);
  }

  const combined = [...new Set([...resolved, ...extra])];
  return preferParentOverRedundantChildren(combined);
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
 * When healing Settings.libraryFolders from game paths, coalesce per-console
 * sibling dirs into their shared parent so Refresh keeps discovering new
 * console shelves (N64 next to NES/SNES).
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

  const byParent = new Map<string, string[]>();
  for (const abs of resolved) {
    const parent = path.dirname(abs);
    if (!parent || parent === abs) {
      byParent.set(abs, byParent.get(abs) ?? []);
      continue;
    }
    const list = byParent.get(parent) ?? [];
    list.push(abs);
    byParent.set(parent, list);
  }

  const out = new Set<string>();
  for (const [parent, kids] of byParent) {
    if (kids.length === 0) {
      out.add(parent);
      continue;
    }
    const consoleKids = kids.filter((k) =>
      isConsoleShelfFolderName(path.basename(k)),
    );
    const climbOk =
      pathExists(parent) &&
      (kids.length >= 2 ||
        isRomLibraryRootName(path.basename(parent)) ||
        consoleKids.some((k) => shouldClimbConsoleShelfToParent(k)));

    if (consoleKids.length >= 1 && climbOk) {
      out.add(parent);
      for (const k of kids) {
        if (!consoleKids.includes(k)) out.add(k);
      }
    } else if (kids.length >= 2 && pathExists(parent)) {
      out.add(parent);
    } else {
      for (const k of kids) out.add(k);
    }
  }

  return preferParentOverRedundantChildren([...out]);
}
