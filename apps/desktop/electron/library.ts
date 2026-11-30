import { app } from "electron";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { loadSettings, saveSettings } from "./settings";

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
  ".iso": "Disc image",
  ".cue": "Disc image",
  ".chd": "Disc image",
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
  ".bin": "Binary / disc",
  ".m3u": "Playlist",
  ".zip": "Archive",
  ".7z": "Archive",
};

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
};

type LibraryFile = {
  version: 1;
  games: LocalGame[];
};

function libraryPath(): string {
  return path.join(app.getPath("userData"), "vexis-library.json");
}

function gameIdForPath(filePath: string): string {
  return crypto.createHash("sha1").update(filePath).digest("hex").slice(0, 16);
}

function titleFromFilename(filePath: string): string {
  const base = path.basename(filePath, path.extname(filePath));
  return base
    .replace(/[_\.]+/g, " ")
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .replace(/\s*\[[^\]]*\]\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim() || path.basename(filePath);
}

export function loadLibrary(): LocalGame[] {
  try {
    const raw = fs.readFileSync(libraryPath(), "utf8");
    const parsed = JSON.parse(raw) as LibraryFile;
    if (!parsed || !Array.isArray(parsed.games)) return [];
    return parsed.games;
  } catch {
    return [];
  }
}

function saveLibrary(games: LocalGame[]): LocalGame[] {
  const payload: LibraryFile = { version: 1, games };
  fs.mkdirSync(path.dirname(libraryPath()), { recursive: true });
  fs.writeFileSync(libraryPath(), JSON.stringify(payload, null, 2), "utf8");
  return games;
}

function walkDir(dir: string, out: string[], depth = 0): void {
  if (depth > 8) return;
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name.startsWith(".")) continue;
      walkDir(full, out, depth + 1);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (ROM_EXTENSIONS.has(ext)) out.push(full);
    }
  }
}

export type ScanResult = {
  games: LocalGame[];
  added: number;
  folder: string;
};

/** Scan a folder (recursive) and merge into the persisted local library. */
export function scanRomFolder(folder: string): ScanResult {
  const abs = path.resolve(folder);
  const found: string[] = [];
  walkDir(abs, found);

  const existing = loadLibrary();
  const byId = new Map(existing.map((g) => [g.id, g]));
  let added = 0;
  const now = new Date().toISOString();

  for (const filePath of found) {
    const id = gameIdForPath(filePath);
    if (byId.has(id)) continue;
    const ext = path.extname(filePath).toLowerCase();
    let fileSize = 0;
    try {
      fileSize = fs.statSync(filePath).size;
    } catch {
      continue;
    }
    const game: LocalGame = {
      id,
      title: titleFromFilename(filePath),
      filePath,
      extension: ext,
      consoleSystem: EXT_SYSTEM[ext] ?? "Unknown",
      fileSize,
      addedAt: now,
      lastPlayedAt: null,
      remoteGameId: null,
      coverArtUrl: null,
    };
    byId.set(id, game);
    added += 1;
  }

  const games = [...byId.values()].sort((a, b) =>
    a.title.localeCompare(b.title, undefined, { sensitivity: "base" }),
  );
  saveLibrary(games);

  const settings = loadSettings();
  if (!settings.libraryFolders.includes(abs)) {
    saveSettings({
      libraryFolders: [...settings.libraryFolders, abs],
    });
  }

  return { games, added, folder: abs };
}

/** Add specific files (from multi-select dialog). */
export function addRomFiles(filePaths: string[]): LocalGame[] {
  const existing = loadLibrary();
  const byId = new Map(existing.map((g) => [g.id, g]));
  const now = new Date().toISOString();

  for (const filePath of filePaths) {
    const abs = path.resolve(filePath);
    const ext = path.extname(abs).toLowerCase();
    if (!ROM_EXTENSIONS.has(ext)) continue;
    const id = gameIdForPath(abs);
    if (byId.has(id)) continue;
    let fileSize = 0;
    try {
      fileSize = fs.statSync(abs).size;
    } catch {
      continue;
    }
    byId.set(id, {
      id,
      title: titleFromFilename(abs),
      filePath: abs,
      extension: ext,
      consoleSystem: EXT_SYSTEM[ext] ?? "Unknown",
      fileSize,
      addedAt: now,
      lastPlayedAt: null,
      remoteGameId: null,
      coverArtUrl: null,
    });
  }

  const games = [...byId.values()].sort((a, b) =>
    a.title.localeCompare(b.title, undefined, { sensitivity: "base" }),
  );
  return saveLibrary(games);
}

export function removeGame(gameId: string): LocalGame[] {
  const next = loadLibrary().filter((g) => g.id !== gameId);
  return saveLibrary(next);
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

export function patchGameMeta(
  gameId: string,
  patch: Partial<Pick<LocalGame, "remoteGameId" | "coverArtUrl" | "title" | "consoleSystem">>,
): LocalGame | null {
  const games = loadLibrary();
  const idx = games.findIndex((g) => g.id === gameId);
  if (idx < 0) return null;
  const updated = { ...games[idx]!, ...patch };
  games[idx] = updated;
  saveLibrary(games);
  return updated;
}
