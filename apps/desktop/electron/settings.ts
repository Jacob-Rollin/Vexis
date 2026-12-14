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
   * Launch args template. `{rom}` / `{core}` placeholders.
   * Legacy default `"{rom}"` triggers RetroArch auto `-L <core> <rom>` when a
   * matching libretro core exists next to the emulator.
   */
  emulatorArgs: string;
  /** Folders previously scanned for ROMs. */
  libraryFolders: string[];
  /**
   * First-run / empty-setup wizard finished (or skipped after paths set).
   * Cleared when the user resets setup from Settings.
   */
  setupComplete: boolean;
  /**
   * Mute console UI audio: boot Sound A (hum/chime) + navigation SFX + ambient pad.
   * Audio → Mute UI sounds / Guide mute.
   */
  muteBootSound: boolean;
  /**
   * RetroAchievements Hardcore Mode (default true).
   * SoT for session `cheevos_hardcore_mode_enable` and Details/Guide load gates.
   * Mid-session Guide LOAD demotes Hardcore in RetroArch for that play only;
   * confirming "Switch & Load" also persists hardcoreMode=false so the pill matches.
   */
  hardcoreMode: boolean;
  /**
   * Master UI audio level 0–1 (navigation SFX + ambient menu pad).
   * Guide volume slider + Audio settings. Independent of mute checkbox.
   */
  uiVolume: number;
  /**
   * UI SFX pack id: `indigo` | `chiptune` | `off` (local preference).
   */
  uiSfxPack: string;
  /**
   * Menu ambient: `cartridge-wave` | `glass-pad` | `chip-hush` | `off`.
   * Default Cartridge Wave. Legacy Obsidian/Midnight/warm-pad ids migrate.
   */
  ambientPadPack: string;
  /**
   * When true (default), Vexis best-effort owns the Xbox Guide button while the
   * shell is open: XInputGetStateEx + suppress controller→Game Bar nexus,
   * reclaim focus if Steam steals it, open Guide Menu flyout / in-game overlay.
   * Controllers → Vexis owns Guide.
   */
  vexisOwnsGuide: boolean;
  /**
   * Legacy local keys (display presets UI removed 2026-12-08). Kept so older
   * settings JSON still loads; launch no longer reads these.
   */
  displayShaderPreset: string;
  displayAspectPreset: string;
};

const DEFAULTS: DesktopSettings = {
  fullscreenOnLaunch: true,
  zoomFactor: 1,
  emulatorPath: "",
  emulatorArgs: '"{rom}"',
  libraryFolders: [],
  setupComplete: false,
  muteBootSound: false,
  hardcoreMode: true,
  uiVolume: 1,
  uiSfxPack: "indigo",
  ambientPadPack: "cartridge-wave",
  vexisOwnsGuide: true,
  displayShaderPreset: "sharp",
  displayAspectPreset: "original",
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
      fullscreenOnLaunch:
        typeof parsed.fullscreenOnLaunch === "boolean"
          ? parsed.fullscreenOnLaunch
          : DEFAULTS.fullscreenOnLaunch,
      zoomFactor: clampZoom(
        typeof parsed.zoomFactor === "number"
          ? parsed.zoomFactor
          : DEFAULTS.zoomFactor,
      ),
      emulatorPath:
        typeof parsed.emulatorPath === "string"
          ? parsed.emulatorPath
          : DEFAULTS.emulatorPath,
      emulatorArgs:
        typeof parsed.emulatorArgs === "string"
          ? parsed.emulatorArgs
          : DEFAULTS.emulatorArgs,
      libraryFolders: Array.isArray(parsed.libraryFolders)
        ? parsed.libraryFolders.filter((x): x is string => typeof x === "string")
        : [],
      setupComplete:
        typeof parsed.setupComplete === "boolean"
          ? parsed.setupComplete
          : // Legacy installs that already configured paths skip the wizard.
            Boolean(
              (typeof parsed.emulatorPath === "string" &&
                parsed.emulatorPath.trim()) ||
                (Array.isArray(parsed.libraryFolders) &&
                  parsed.libraryFolders.length > 0),
            ),
      muteBootSound:
        typeof parsed.muteBootSound === "boolean"
          ? parsed.muteBootSound
          : DEFAULTS.muteBootSound,
      hardcoreMode:
        typeof parsed.hardcoreMode === "boolean"
          ? parsed.hardcoreMode
          : DEFAULTS.hardcoreMode,
      uiVolume: clampVolume(
        typeof parsed.uiVolume === "number"
          ? parsed.uiVolume
          : DEFAULTS.uiVolume,
      ),
      uiSfxPack:
        typeof parsed.uiSfxPack === "string" && parsed.uiSfxPack.trim()
          ? parsed.uiSfxPack.trim()
          : DEFAULTS.uiSfxPack,
      ambientPadPack:
        typeof parsed.ambientPadPack === "string" &&
        parsed.ambientPadPack.trim()
          ? parsed.ambientPadPack.trim()
          : DEFAULTS.ambientPadPack,
      vexisOwnsGuide:
        typeof parsed.vexisOwnsGuide === "boolean"
          ? parsed.vexisOwnsGuide
          : DEFAULTS.vexisOwnsGuide,
      displayShaderPreset:
        typeof parsed.displayShaderPreset === "string" &&
        parsed.displayShaderPreset.trim()
          ? parsed.displayShaderPreset.trim()
          : DEFAULTS.displayShaderPreset,
      displayAspectPreset:
        typeof parsed.displayAspectPreset === "string" &&
        parsed.displayAspectPreset.trim()
          ? parsed.displayAspectPreset.trim()
          : DEFAULTS.displayAspectPreset,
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
  if (typeof next.fullscreenOnLaunch !== "boolean") {
    next.fullscreenOnLaunch = DEFAULTS.fullscreenOnLaunch;
  }
  if (typeof next.setupComplete !== "boolean") {
    next.setupComplete = DEFAULTS.setupComplete;
  }
  if (typeof next.muteBootSound !== "boolean") {
    next.muteBootSound = DEFAULTS.muteBootSound;
  }
  if (typeof next.hardcoreMode !== "boolean") {
    next.hardcoreMode = DEFAULTS.hardcoreMode;
  }
  if (typeof next.uiVolume === "number") {
    next.uiVolume = clampVolume(next.uiVolume);
  } else {
    next.uiVolume = DEFAULTS.uiVolume;
  }
  if (typeof next.uiSfxPack !== "string" || !next.uiSfxPack.trim()) {
    next.uiSfxPack = DEFAULTS.uiSfxPack;
  }
  if (typeof next.ambientPadPack !== "string" || !next.ambientPadPack.trim()) {
    next.ambientPadPack = DEFAULTS.ambientPadPack;
  }
  if (typeof next.vexisOwnsGuide !== "boolean") {
    next.vexisOwnsGuide = DEFAULTS.vexisOwnsGuide;
  }
  if (
    typeof next.displayShaderPreset !== "string" ||
    !next.displayShaderPreset.trim()
  ) {
    next.displayShaderPreset = DEFAULTS.displayShaderPreset;
  }
  if (
    typeof next.displayAspectPreset !== "string" ||
    !next.displayAspectPreset.trim()
  ) {
    next.displayAspectPreset = DEFAULTS.displayAspectPreset;
  }
  fs.mkdirSync(path.dirname(settingsPath()), { recursive: true });
  fs.writeFileSync(settingsPath(), JSON.stringify(next, null, 2), "utf8");
  return next;
}

/** Reset setup flags + paths so the first-run wizard shows again. */
export function clearSetupSettings(): DesktopSettings {
  return saveSettings({
    emulatorPath: "",
    emulatorArgs: DEFAULTS.emulatorArgs,
    libraryFolders: [],
    setupComplete: false,
  });
}

function clampZoom(z: number): number {
  if (Number.isNaN(z)) return 1;
  return Math.min(1.5, Math.max(0.75, Math.round(z * 100) / 100));
}

function clampVolume(v: number): number {
  if (Number.isNaN(v)) return 1;
  return Math.min(1, Math.max(0, Math.round(v * 100) / 100));
}
