import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export type DetectedEmulator = {
  path: string;
  label: string;
  exists: boolean;
};

/** Official RetroArch Windows download (not bundled). */
export const RETROARCH_DOWNLOAD_URL =
  "https://www.retroarch.com/?page=platforms";

/** Folder names used by installers, portable ZIPs, and package managers. */
const RETROARCH_DIR_NAMES = [
  "RetroArch",
  "RetroArch-Win64",
  "RetroArch-Win32",
  "retroarch",
  "retroarch-win64",
  "retroarch-win32",
] as const;

const EXE_NAMES = ["retroarch.exe", "RetroArch.exe"] as const;

/**
 * Parse Steam `libraryfolders.vdf` for extra library roots.
 * Best-effort — missing/corrupt files yield [].
 */
export function parseSteamLibraryFolders(vdfBody: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  // Matches both `"path"\t\t"D:\\SteamLibrary"` and `"path" "D:/SteamLibrary"`.
  const re = /"path"\s+"([^"]+)"/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(vdfBody)) !== null) {
    const raw = m[1]?.trim();
    if (!raw) continue;
    const normalized = path.normalize(raw.replace(/\\\\/g, "\\"));
    const key = normalized.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(normalized);
  }
  return out;
}

function pushUnique(out: string[], seen: Set<string>, candidate: string): void {
  const normalized = path.normalize(candidate);
  const key = normalized.toLowerCase();
  if (seen.has(key)) return;
  seen.add(key);
  out.push(normalized);
}

function pushExePairs(
  out: string[],
  seen: Set<string>,
  dir: string,
): void {
  for (const name of EXE_NAMES) {
    pushUnique(out, seen, path.join(dir, name));
  }
}

function readSteamLibraryRoots(steamRoot: string): string[] {
  const vdfPath = path.join(steamRoot, "steamapps", "libraryfolders.vdf");
  try {
    if (!fs.existsSync(vdfPath)) return [];
    return parseSteamLibraryFolders(fs.readFileSync(vdfPath, "utf8"));
  } catch {
    return [];
  }
}

/**
 * Shallow scan parent dirs for folders whose names look like RetroArch
 * (covers Desktop/Downloads portable extracts with version suffixes).
 */
function scanRetroArchSiblingDirs(parent: string): string[] {
  try {
    if (!fs.existsSync(parent)) return [];
    return fs
      .readdirSync(parent, { withFileTypes: true })
      .filter(
        (d) =>
          d.isDirectory() &&
          /retroarch/i.test(d.name) &&
          d.name.length < 64,
      )
      .map((d) => path.join(parent, d.name));
  } catch {
    return [];
  }
}

export type CandidatePathOptions = {
  /** Override PATH split (tests on Linux still exercise Windows layouts). */
  pathDelimiter?: string;
};

/**
 * Common RetroArch install locations on Windows (+ portable / Steam / Scoop).
 * Detection is best-effort; Browse always wins.
 */
export function candidateRetroArchPaths(
  env: NodeJS.ProcessEnv = process.env,
  home: string = os.homedir(),
  opts: CandidatePathOptions = {},
): string[] {
  const localAppData =
    env.LOCALAPPDATA || path.join(home, "AppData", "Local");
  const appData = env.APPDATA || path.join(home, "AppData", "Roaming");
  // Prefer real 64-bit Program Files when running under WoW64.
  const programFiles =
    env.ProgramW6432 || env.ProgramFiles || "C:\\Program Files";
  const programFilesX86 =
    env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
  const programData = env.ProgramData || "C:\\ProgramData";
  // Windows PATH uses `;` — don't let Linux test hosts split on `C:`.
  const pathDelimiter =
    opts.pathDelimiter ??
    (process.platform === "win32" ? ";" : path.delimiter);

  const out: string[] = [];
  const seen = new Set<string>();

  const rootDirs = [
    programFiles,
    programFilesX86,
    localAppData,
    path.join(localAppData, "Programs"),
    appData,
    home,
    path.join(home, "Desktop"),
    path.join(home, "Downloads"),
    path.join(home, "Documents"),
    path.join(home, "Emulators"),
    path.join(home, "Games"),
    "C:\\",
    "C:\\Emulators",
    "C:\\Games",
    "D:\\",
    "D:\\Emulators",
    "D:\\Games",
    "E:\\",
    "E:\\Emulators",
    "E:\\Games",
  ];

  for (const root of rootDirs) {
    for (const name of RETROARCH_DIR_NAMES) {
      pushExePairs(out, seen, path.join(root, name));
    }
  }

  // Scoop + Chocolatey common layouts.
  pushExePairs(
    out,
    seen,
    path.join(home, "scoop", "apps", "retroarch", "current"),
  );
  pushExePairs(
    out,
    seen,
    path.join(programData, "chocolatey", "bin"),
  );
  pushExePairs(
    out,
    seen,
    path.join(programData, "chocolatey", "lib", "retroarch", "tools"),
  );

  // Default Steam install dirs + any extra libraries from libraryfolders.vdf.
  const steamRoots = [
    path.join(programFilesX86, "Steam"),
    path.join(programFiles, "Steam"),
    path.join(localAppData, "Steam"),
    "D:\\SteamLibrary",
    "D:\\Steam",
    "E:\\SteamLibrary",
    "E:\\Steam",
  ];
  const libraryRoots = new Set<string>(steamRoots);
  for (const steamRoot of steamRoots) {
    for (const lib of readSteamLibraryRoots(steamRoot)) {
      libraryRoots.add(lib);
    }
  }
  for (const lib of libraryRoots) {
    for (const name of RETROARCH_DIR_NAMES) {
      pushExePairs(
        out,
        seen,
        path.join(lib, "steamapps", "common", name),
      );
    }
  }

  // Portable ZIP extracts dropped on Desktop / Downloads (versioned folders).
  for (const parent of [
    path.join(home, "Desktop"),
    path.join(home, "Downloads"),
    path.join(home, "Documents"),
    "C:\\Emulators",
    "D:\\Emulators",
  ]) {
    for (const dir of scanRetroArchSiblingDirs(parent)) {
      pushExePairs(out, seen, dir);
    }
  }

  // PATH entries (winget shims, scoop shims, manual installs).
  const pathEnv = env.PATH || env.Path || "";
  for (const segment of pathEnv.split(pathDelimiter)) {
    const trimmed = segment.trim();
    if (!trimmed) continue;
    pushExePairs(out, seen, trimmed);
  }

  return out;
}

export function detectEmulators(): DetectedEmulator[] {
  const found: DetectedEmulator[] = [];
  const seen = new Set<string>();

  for (const candidate of candidateRetroArchPaths()) {
    const normalized = path.normalize(candidate);
    const key = normalized.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    try {
      if (fs.existsSync(normalized)) {
        found.push({
          path: normalized,
          label: "RetroArch",
          exists: true,
        });
      }
    } catch {
      // Ignore permission / transient FS errors for individual candidates.
    }
  }

  return found;
}

/** True when the user has enough setup for Play to target an emulator. */
export function isSetupReady(settings: {
  setupComplete: boolean;
  emulatorPath: string;
  libraryFolders: string[];
}): boolean {
  if (settings.setupComplete) return true;
  return (
    Boolean(settings.emulatorPath.trim()) && settings.libraryFolders.length > 0
  );
}
