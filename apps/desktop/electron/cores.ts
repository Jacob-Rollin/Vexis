import fs from "node:fs";
import path from "node:path";

/**
 * Preferred libretro core basenames (no extension) per ROM extension.
 * First existing file under RetroArch's `cores/` wins.
 * Paths: `<RetroArch>/cores/<name>.dll` (Windows) / `.so` / `.dylib`.
 * Cores are installed via RetroArch Online Updater — never bundled by Vexis.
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
  ".bin": ["genesis_plus_gx_libretro", "picodrive_libretro", "pcsx_rearmed_libretro"],
  ".sms": ["genesis_plus_gx_libretro", "picodrive_libretro"],
  ".gg": ["genesis_plus_gx_libretro"],
  ".pce": ["mednafen_pce_fast_libretro", "mednafen_pce_libretro"],
  ".iso": [
    "pcsx_rearmed_libretro",
    "swanstation_libretro",
    "mednafen_psx_hw_libretro",
    "ppsspp_libretro",
    "flycast_libretro",
  ],
  ".cue": [
    "pcsx_rearmed_libretro",
    "swanstation_libretro",
    "mednafen_psx_hw_libretro",
  ],
  ".chd": [
    "pcsx_rearmed_libretro",
    "swanstation_libretro",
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

/** True when the executable looks like RetroArch. */
export function isRetroArchPath(exePath: string): boolean {
  const base = path.basename(exePath).toLowerCase();
  return base === "retroarch.exe" || base === "retroarch" || base.startsWith("retroarch");
}

export function coresDirectory(emulatorPath: string): string {
  return path.join(path.dirname(path.resolve(emulatorPath)), "cores");
}

/**
 * Resolve an installed libretro core for this ROM extension next to RetroArch.
 * Returns absolute path or null.
 */
export function resolveCoreForRom(
  emulatorPath: string,
  romExtension: string,
): string | null {
  const ext = romExtension.toLowerCase().startsWith(".")
    ? romExtension.toLowerCase()
    : `.${romExtension.toLowerCase()}`;
  const dir = coresDirectory(emulatorPath);
  if (!fs.existsSync(dir)) return null;

  const preferred = CORE_CANDIDATES[ext] ?? [];
  for (const name of preferred) {
    for (const coreExt of CORE_EXTS) {
      const full = path.join(dir, `${name}${coreExt}`);
      if (fs.existsSync(full)) return full;
    }
  }

  // Ambiguous archives / unknown: do not guess a random core.
  if (preferred.length === 0) return null;

  return null;
}

/** Human-readable list of cores we look for (for error messages). */
export function expectedCoreNames(romExtension: string): string[] {
  const ext = romExtension.toLowerCase().startsWith(".")
    ? romExtension.toLowerCase()
    : `.${romExtension.toLowerCase()}`;
  return CORE_CANDIDATES[ext] ?? [];
}

/**
 * Default args template when settings still use the legacy bare `{rom}` default.
 * Auto launch builds argv as `-L core rom` instead of relying on this string alone.
 */
export const LEGACY_DEFAULT_ARGS = '"{rom}"';
export const RETROARCH_ARGS_WITH_CORE = '-L "{core}" "{rom}"';
