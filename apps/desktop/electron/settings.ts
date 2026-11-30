import { app } from "electron";
import fs from "node:fs";
import path from "node:path";

export type DesktopSettings = {
  fullscreenOnLaunch: boolean;
  /** WebContents zoom factor (0.75–1.5). */
  zoomFactor: number;
  /** Absolute path to emulator executable (e.g. RetroArch). */
  emulatorPath: string;
  /**
   * Launch args template. `{rom}` is replaced with the ROM path.
   * Default: `"{rom}"` (pass ROM as sole argument).
   */
  emulatorArgs: string;
  /** Folders previously scanned for ROMs. */
  libraryFolders: string[];
};

const DEFAULTS: DesktopSettings = {
  fullscreenOnLaunch: true,
  zoomFactor: 1,
  emulatorPath: "",
  emulatorArgs: '"{rom}"',
  libraryFolders: [],
};

function settingsPath(): string {
  return path.join(app.getPath("userData"), "vexis-settings.json");
}

export function loadSettings(): DesktopSettings {
  try {
    const raw = fs.readFileSync(settingsPath(), "utf8");
    const parsed = JSON.parse(raw) as Partial<DesktopSettings>;
    return {
      ...DEFAULTS,
      ...parsed,
      zoomFactor: clampZoom(
        typeof parsed.zoomFactor === "number" ? parsed.zoomFactor : DEFAULTS.zoomFactor,
      ),
      libraryFolders: Array.isArray(parsed.libraryFolders)
        ? parsed.libraryFolders.filter((x): x is string => typeof x === "string")
        : [],
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(partial: Partial<DesktopSettings>): DesktopSettings {
  const next = {
    ...loadSettings(),
    ...partial,
  };
  if (typeof next.zoomFactor === "number") {
    next.zoomFactor = clampZoom(next.zoomFactor);
  }
  fs.mkdirSync(path.dirname(settingsPath()), { recursive: true });
  fs.writeFileSync(settingsPath(), JSON.stringify(next, null, 2), "utf8");
  return next;
}

function clampZoom(z: number): number {
  if (Number.isNaN(z)) return 1;
  return Math.min(1.5, Math.max(0.75, Math.round(z * 100) / 100));
}
