import fs from "node:fs";
import path from "node:path";
import { BrowserWindow } from "electron";
import {
  ROM_EXTENSIONS,
  healLibraryFoldersFromGames,
  loadLibrary,
  pruneMissingLibraryGames,
  scanRomFolders,
  writeLibraryGames,
} from "./library";
import { enqueueMany, enqueueMissingScrapes } from "./scraper-queue";
import { loadSettings } from "./settings";

type Watcher = fs.FSWatcher;

const watchers = new Map<string, Watcher>();
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
const dirtyFolders = new Set<string>();

export type RescanResult = {
  games: ReturnType<typeof loadLibrary>;
  added: number;
  pruned: number;
  rematched: number;
  foldersScanned: number;
};

export function broadcastLibrary(gamesOverride?: ReturnType<typeof loadLibrary>): void {
  const games = gamesOverride ?? loadLibrary();
  for (const win of BrowserWindow.getAllWindows()) {
    try {
      win.webContents.send("library:changed", games);
    } catch {
      // ignore
    }
  }
}

function broadcastRescanComplete(result: RescanResult): void {
  for (const win of BrowserWindow.getAllWindows()) {
    try {
      win.webContents.send("library:rescan-complete", result);
    } catch {
      // ignore
    }
  }
}

function flushDirty(): void {
  debounceTimer = null;
  const folders = [...dirtyFolders];
  dirtyFolders.clear();
  const before = loadLibrary();
  const beforeIds = new Set(before.map((g) => g.id));
  const beforePaths = new Map(before.map((g) => [g.id, g.filePath]));

  let pruned = 0;
  let rematched = 0;
  try {
    // Prefer a full library-folder pass so rematch sees every ROM path.
    const watched = loadSettings().libraryFolders.filter((f) => {
      try {
        return fs.existsSync(f);
      } catch {
        return false;
      }
    });
    const targets = watched.length > 0 ? watched : folders;
    const result = scanRomFolders(targets);
    pruned = result.pruned;
    rematched = result.rematched;
  } catch {
    // soft-fail
  }

  const after = loadLibrary();
  const added = after.filter((g) => !beforeIds.has(g.id)).map((g) => g.id);
  const removed = [...beforeIds].some((id) => !after.some((g) => g.id === id));
  const pathChanged = after.some(
    (g) => beforePaths.has(g.id) && beforePaths.get(g.id) !== g.filePath,
  );
  if (added.length > 0) {
    enqueueMany(added);
    broadcastLibrary();
  } else if (pruned > 0 || rematched > 0 || removed || pathChanged) {
    // Deleted zips / Archive→ROM rematch — refresh shelf + ARCHIVE filter counts.
    broadcastLibrary();
    enqueueMissingScrapes(24);
  } else {
    // File changed in place — re-scrape missing art quietly.
    enqueueMissingScrapes(24);
  }
}

function markDirty(folder: string): void {
  dirtyFolders.add(folder);
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(flushDirty, 1200);
}

function watchOne(folder: string): void {
  const abs = path.resolve(folder);
  if (watchers.has(abs)) return;
  if (!fs.existsSync(abs)) return;
  try {
    const watcher = fs.watch(abs, { recursive: true }, (_event, filename) => {
      if (!filename) {
        markDirty(abs);
        return;
      }
      const ext = path.extname(String(filename)).toLowerCase();
      // Ignore non-ROM noise (covers, txt) unless it's a ROM extension.
      if (ext && !ROM_EXTENSIONS.has(ext)) return;
      markDirty(abs);
    });
    watcher.on("error", () => {
      try {
        watcher.close();
      } catch {
        // ignore
      }
      watchers.delete(abs);
    });
    watchers.set(abs, watcher);
  } catch {
    // Unsupported recursive watch on this platform — skip quietly.
  }
}

/**
 * Manually rescan all Settings → library folders (Downloads / RetroArch / watched).
 * No native file picker — same merge path as folder-watch flush.
 * Prunes missing ROM paths and rematches Archive → extracted ROMs.
 * Fast: scan skips full-file hashing (scrape fills MD5 later).
 */
export function rescanLibraryFolders(): RescanResult {
  const beforeGames = loadLibrary();
  const before = new Set(beforeGames.map((g) => g.id));
  // Heal missing/stale watched folders from existing game parents (Refresh ≈ Add Games).
  const folders = healLibraryFoldersFromGames(beforeGames);

  let foldersScanned = 0;
  let pruned = 0;
  let rematched = 0;
  try {
    const result = scanRomFolders(folders);
    foldersScanned = result.foldersScanned;
    pruned = result.pruned;
    rematched = result.rematched;
  } catch {
    // soft-fail — keep prior shelf
  }

  // Never prune the whole shelf when no folders walked / empty scan.
  // (False pathExists on OneDrive / offline drives wiped Home+Library.)
  if (foldersScanned === 0 && beforeGames.length > 0) {
    /* keep prior games — do not pruneMissingLibraryGames */
  } else if (foldersScanned === 0) {
    const orphan = pruneMissingLibraryGames();
    pruned += orphan.pruned;
  }

  syncLibraryFolderWatches(folders);
  let games = loadLibrary();
  // If disk/load still empty but we had a shelf, keep prior games in the result.
  if (games.length === 0 && beforeGames.length > 0) {
    games = beforeGames;
  }
  // Re-persist guarded shelf if disk was wiped empty.
  if (games.length > 0) {
    const disk = loadLibrary();
    if (disk.length === 0) {
      games = writeLibraryGames(games);
    }
  }
  const addedIds = games.filter((g) => !before.has(g.id)).map((g) => g.id);
  if (addedIds.length > 0) {
    enqueueMany(
      games
        .filter((g) => addedIds.includes(g.id))
        .map((g) => ({
          id: g.id,
          filePath: g.filePath,
          contentSha1: g.contentSha1,
          contentCrc32: g.contentCrc32,
          contentMd5: g.contentMd5,
          consoleSystem: g.consoleSystem,
          title: g.title,
        })),
    );
  } else {
    enqueueMissingScrapes(48);
  }
  const result: RescanResult = {
    games,
    added: addedIds.length,
    pruned,
    rematched,
    foldersScanned,
  };
  broadcastLibrary(games);
  broadcastRescanComplete(result);
  return result;
}

/**
 * Scan newly added library folders (first-run / Settings) and push shelf updates.
 * No-op when `folders` is empty.
 */
export function scanAndBroadcastFolders(folders: string[]): RescanResult {
  const unique = [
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
  ];
  if (unique.length === 0) {
    return {
      games: loadLibrary(),
      added: 0,
      pruned: 0,
      rematched: 0,
      foldersScanned: 0,
    };
  }
  const before = new Set(loadLibrary().map((g) => g.id));
  let foldersScanned = 0;
  let pruned = 0;
  let rematched = 0;
  try {
    const result = scanRomFolders(unique);
    foldersScanned = result.foldersScanned;
    pruned = result.pruned;
    rematched = result.rematched;
  } catch {
    // soft-fail
  }
  syncLibraryFolderWatches();
  const games = loadLibrary();
  const addedIds = games.filter((g) => !before.has(g.id)).map((g) => g.id);
  if (addedIds.length > 0) enqueueMany(addedIds);
  else enqueueMissingScrapes(32);
  const result: RescanResult = {
    games,
    added: addedIds.length,
    pruned,
    rematched,
    foldersScanned,
  };
  broadcastLibrary();
  broadcastRescanComplete(result);
  return result;
}

/** Start / refresh fs watches for Settings → library folders. */
export function syncLibraryFolderWatches(
  folders?: string[],
): void {
  const list = folders ?? loadSettings().libraryFolders;
  const wanted = new Set(list.map((f) => path.resolve(f)));

  for (const [dir, watcher] of watchers) {
    if (!wanted.has(dir)) {
      try {
        watcher.close();
      } catch {
        // ignore
      }
      watchers.delete(dir);
    }
  }
  for (const dir of wanted) watchOne(dir);
}

export function stopLibraryFolderWatches(): void {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  dirtyFolders.clear();
  for (const [, watcher] of watchers) {
    try {
      watcher.close();
    } catch {
      // ignore
    }
  }
  watchers.clear();
}
