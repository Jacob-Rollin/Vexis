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

/**
 * Common RetroArch install locations on Windows (+ a few portable spots).
 * Detection is best-effort; Browse always wins.
 */
export function candidateRetroArchPaths(): string[] {
  const home = os.homedir();
  const localAppData =
    process.env.LOCALAPPDATA || path.join(home, "AppData", "Local");
  const appData = process.env.APPDATA || path.join(home, "AppData", "Roaming");
  const programFiles = process.env.ProgramFiles || "C:\\Program Files";
  const programFilesX86 =
    process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";

  const names = ["retroarch.exe", "RetroArch.exe"];
  const dirs = [
    path.join(programFiles, "RetroArch"),
    path.join(programFilesX86, "RetroArch"),
    path.join(localAppData, "Programs", "RetroArch"),
    path.join(appData, "RetroArch"),
    path.join(home, "RetroArch"),
    path.join(home, "Desktop", "RetroArch"),
    path.join(home, "Downloads", "RetroArch"),
    path.join(home, "Documents", "RetroArch"),
    "C:\\RetroArch",
    "D:\\RetroArch",
    "E:\\RetroArch",
    path.join(
      programFilesX86,
      "Steam",
      "steamapps",
      "common",
      "RetroArch",
    ),
    path.join(programFiles, "Steam", "steamapps", "common", "RetroArch"),
  ];

  const out: string[] = [];
  for (const dir of dirs) {
    for (const name of names) {
      out.push(path.join(dir, name));
    }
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
    if (fs.existsSync(normalized)) {
      found.push({
        path: normalized,
        label: "RetroArch",
        exists: true,
      });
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
