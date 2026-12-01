import fs from "node:fs";
import path from "node:path";
import { BrowserWindow } from "electron";
import { ROM_EXTENSIONS, scanRomFolder, loadLibrary } from "./library";
import { enqueueMany, enqueueMissingScrapes } from "./scraper-queue";
import { loadSettings } from "./settings";

type Watcher = fs.FSWatcher;

const watchers = new Map<string, Watcher>();
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
const dirtyFolders = new Set<string>();

function broadcastLibrary(): void {
  const games = loadLibrary();
  for (const win of BrowserWindow.getAllWindows()) {
    try {
      win.webContents.send("library:changed", games);
    } catch {
      // ignore
    }
  }
}

function flushDirty(): void {
  debounceTimer = null;
  const folders = [...dirtyFolders];
  dirtyFolders.clear();
  const before = new Set(loadLibrary().map((g) => g.id));
  for (const folder of folders) {
    try {
      if (!fs.existsSync(folder)) continue;
      scanRomFolder(folder);
    } catch {
      // soft-fail
    }
  }
  const after = loadLibrary();
  const added = after.filter((g) => !before.has(g.id)).map((g) => g.id);
  if (added.length > 0) {
    enqueueMany(added);
    broadcastLibrary();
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

export type RescanResult = {
  games: ReturnType<typeof loadLibrary>;
  added: number;
  foldersScanned: number;
};

/**
 * Manually rescan all Settings → library folders (Downloads / RetroArch / watched).
 * No native file picker — same merge path as folder-watch flush.
 */
export function rescanLibraryFolders(): RescanResult {
  const folders = loadSettings().libraryFolders;
  const before = new Set(loadLibrary().map((g) => g.id));
  let foldersScanned = 0;
  for (const folder of folders) {
    try {
      if (!fs.existsSync(folder)) continue;
      scanRomFolder(folder);
      foldersScanned += 1;
    } catch {
      // soft-fail per folder
    }
  }
  syncLibraryFolderWatches(folders);
  const games = loadLibrary();
  const addedIds = games.filter((g) => !before.has(g.id)).map((g) => g.id);
  if (addedIds.length > 0) {
    enqueueMany(addedIds);
  } else {
    enqueueMissingScrapes(24);
  }
  broadcastLibrary();
  return { games, added: addedIds.length, foldersScanned };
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
