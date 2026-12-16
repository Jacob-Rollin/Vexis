import fs from "node:fs";
import path from "node:path";
import { multiTrackStemAndNumber } from "@retro-gaming/shared/roms/libraryDisplay";

/**
 * Preferred libretro core basenames (no extension) per ROM extension.
 * First existing file under RetroArch's `cores/` (or Vexis-managed cache) wins.
 * Paths: `<name>.dll` (Windows) / `.so` / `.dylib`.
 * Missing cores are downloaded at Play time from the Libretro buildbot —
 * never bundled or committed by Vexis.
 */
export const CORE_CANDIDATES: Record<string, string[]> = {
  ".nes": ["nestopia_libretro", "fceumm_libretro", "mesen_libretro"],
  ".fds": ["nestopia_libretro", "fceumm_libretro"],
  ".unf": ["nestopia_libretro", "fceumm_libretro"],
  ".smc": ["snes9x_libretro", "bsnes_libretro", "bsnes_hd_beta_libretro"],
  ".sfc": ["snes9x_libretro", "bsnes_libretro"],
  ".fig": ["snes9x_libretro"],
  ".swc": ["snes9x_libretro"],
  ".n64": ["mupen64plus_next_libretro", "parallel_n64_libretro"],
  ".z64": ["mupen64plus_next_libretro", "parallel_n64_libretro"],
  ".v64": ["mupen64plus_next_libretro", "parallel_n64_libretro"],
  ".gb": ["gambatte_libretro", "sameboy_libretro", "mgba_libretro"],
  ".gbc": ["gambatte_libretro", "sameboy_libretro", "mgba_libretro"],
  ".gba": ["mgba_libretro", "vba_next_libretro", "vbam_libretro"],
  ".nds": [
    "melondsds_libretro",
    "melonds_libretro",
    "desmume_libretro",
    "desmume2015_libretro",
  ],
  ".dsi": ["melondsds_libretro", "melonds_libretro"],
  ".3ds": ["citra_libretro", "lime3ds_libretro"],
  ".cia": ["citra_libretro"],
  ".md": ["genesis_plus_gx_libretro", "picodrive_libretro"],
  ".gen": ["genesis_plus_gx_libretro", "picodrive_libretro"],
  ".smd": ["genesis_plus_gx_libretro", "picodrive_libretro"],
  ".bin": [
    "genesis_plus_gx_libretro",
    "picodrive_libretro",
    "pcsx_rearmed_libretro",
  ],
  ".sms": ["genesis_plus_gx_libretro", "picodrive_libretro"],
  ".gg": ["genesis_plus_gx_libretro"],
  ".pce": ["mednafen_pce_fast_libretro", "mednafen_pce_libretro"],
  // Disc: prefer SwanStation / Beetle HW before pcsx_rearmed — rearmed often
  // black-boots desktop PS1 (Crash) when BIOS/softgpu timing races; MK64/N64
  // unaffected. pcsx_rearmed stays as fallback.
  ".iso": [
    "swanstation_libretro",
    "mednafen_psx_hw_libretro",
    "pcsx_rearmed_libretro",
    "ppsspp_libretro",
    "flycast_libretro",
  ],
  ".cue": [
    "swanstation_libretro",
    "mednafen_psx_hw_libretro",
    "pcsx_rearmed_libretro",
  ],
  ".chd": [
    "swanstation_libretro",
    "mednafen_psx_hw_libretro",
    "pcsx_rearmed_libretro",
    "flycast_libretro",
  ],
  ".pbp": ["ppsspp_libretro", "pcsx_rearmed_libretro"],
  ".cso": ["ppsspp_libretro"],
  ".zip": [], // ambiguous — user must set -L
  ".7z": [],
};

const CORE_EXTS =
  process.platform === "win32"
    ? [".dll"]
    : process.platform === "darwin"
      ? [".dylib", ".so"]
      : [".so"];

/** Primary native extension for this host (buildbot zip naming). */
export function platformCoreExtension(): string {
  return CORE_EXTS[0]!;
}

export function normalizeRomExt(romExtension: string): string {
  const e = romExtension.toLowerCase();
  return e.startsWith(".") ? e : `.${e}`;
}

/** True when the executable looks like RetroArch. */
export function isRetroArchPath(exePath: string): boolean {
  const base = path.basename(exePath).toLowerCase();
  return (
    base === "retroarch.exe" ||
    base === "retroarch" ||
    base.startsWith("retroarch")
  );
}

export function coresDirectory(emulatorPath: string): string {
  return path.join(path.dirname(path.resolve(emulatorPath)), "cores");
}

/** Preferred PS1 cores — used for disc + PS1-labeled `.bin` (not Genesis). */
export const PS1_CORE_CANDIDATES = [
  "swanstation_libretro",
  "mednafen_psx_hw_libretro",
  "pcsx_rearmed_libretro",
] as const;

export function isPs1ConsoleSystem(consoleSystem?: string | null): boolean {
  const key = (consoleSystem || "").trim().toLowerCase();
  if (!key) return false;
  return (
    key === "ps1" ||
    key === "psx" ||
    key === "playstation" ||
    key === "playstation 1" ||
    key === "sony playstation"
  );
}

/**
 * PS1 Crash / Redump dumps: prefer a sibling `.cue` over raw `.bin` so the disc
 * index loads (and PS1 cores win).
 * - same basename: `Game.bin` → `Game.cue`
 * - Track-suffixed: `Game (Track 01).bin` → `Game.cue` when present
 * No-op for non-PS1 / missing cue (cue-less Track 01.bin stays the Play path).
 */
export function preferPs1CueContent(
  filePath: string,
  extension: string,
  consoleSystem?: string | null,
): { filePath: string; extension: string } {
  if (!isPs1ConsoleSystem(consoleSystem)) {
    return { filePath, extension };
  }
  const ext = normalizeRomExt(extension);
  if (ext !== ".bin" && ext !== ".img") {
    return { filePath, extension: ext || extension };
  }
  try {
    const abs = path.resolve(filePath);
    const sameBaseCue = abs.replace(/\.[^.]+$/i, ".cue");
    if (sameBaseCue !== abs && fs.existsSync(sameBaseCue)) {
      return { filePath: sameBaseCue, extension: ".cue" };
    }
    const parsed = multiTrackStemAndNumber(
      path.basename(abs, path.extname(abs)),
    );
    if (parsed) {
      const stemCue = path.join(path.dirname(abs), `${parsed.stem}.cue`);
      if (fs.existsSync(stemCue)) {
        return { filePath: stemCue, extension: ".cue" };
      }
    }
  } catch {
    /* keep bin */
  }
  return { filePath, extension: ext || extension };
}

/**
 * Core basenames for this ROM, optionally biased by library console label.
 * `.bin` alone prefers Genesis — Crash dumps labeled PS1 must not get genesis_plus.
 */
export function expectedCoreNames(
  romExtension: string,
  consoleSystem?: string | null,
): string[] {
  const ext = normalizeRomExt(romExtension);
  if (isPs1ConsoleSystem(consoleSystem)) {
    if (ext === ".bin" || ext === ".iso" || ext === ".cue" || ext === ".chd" || ext === ".pbp") {
      return [...PS1_CORE_CANDIDATES];
    }
  }
  return CORE_CANDIDATES[ext] ?? [];
}

/**
 * Resolve an installed libretro core for this ROM extension.
 * Searches `searchDirs` when provided; otherwise RetroArch's `cores/` only.
 */
export function resolveCoreForRom(
  emulatorPath: string,
  romExtension: string,
  searchDirs?: string[],
  consoleSystem?: string | null,
): string | null {
  const dirs =
    searchDirs && searchDirs.length > 0
      ? searchDirs
      : [coresDirectory(emulatorPath)];

  const preferred = expectedCoreNames(romExtension, consoleSystem);
  for (const name of preferred) {
    for (const dir of dirs) {
      if (!fs.existsSync(dir)) continue;
      for (const coreExt of CORE_EXTS) {
        const full = path.join(dir, `${name}${coreExt}`);
        if (fs.existsSync(full)) return full;
      }
    }
  }

  // Ambiguous archives / unknown: do not guess a random core.
  return null;
}

/**
 * Default args template when settings still use the legacy bare `{rom}` default.
 * Auto launch builds argv as `-L core rom` instead of relying on this string alone.
 */
export const LEGACY_DEFAULT_ARGS = '"{rom}"';
export const RETROARCH_ARGS_WITH_CORE = '-L "{core}" "{rom}"';
