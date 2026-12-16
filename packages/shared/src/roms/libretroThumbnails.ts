/**
 * Libretro Named_* thumbnail repo resolution.
 * Disc dumps (.iso/.cue/.chd/.bin) are ambiguous — path/system must beat
 * the PS1 extension default or PS2 sequels scrape PS1 box art.
 */

/** Keep local — strip-types node:test cannot resolve extensionless workspace imports. */
const AMBIGUOUS_DISC_EXTENSIONS = new Set([
  ".iso",
  ".cue",
  ".chd",
  ".bin",
]);

/** Extension (with dot) → default Libretro thumbnails repo. */
export const LIBRETRO_REPO_BY_EXT: Record<string, string> = {
  ".nes": "Nintendo_-_Nintendo_Entertainment_System",
  ".fds": "Nintendo_-_Nintendo_Entertainment_System",
  ".unf": "Nintendo_-_Nintendo_Entertainment_System",
  ".smc": "Nintendo_-_Super_Nintendo_Entertainment_System",
  ".sfc": "Nintendo_-_Super_Nintendo_Entertainment_System",
  ".fig": "Nintendo_-_Super_Nintendo_Entertainment_System",
  ".swc": "Nintendo_-_Super_Nintendo_Entertainment_System",
  ".n64": "Nintendo_-_Nintendo_64",
  ".z64": "Nintendo_-_Nintendo_64",
  ".v64": "Nintendo_-_Nintendo_64",
  ".gb": "Nintendo_-_Game_Boy",
  ".gbc": "Nintendo_-_Game_Boy_Color",
  ".gba": "Nintendo_-_Game_Boy_Advance",
  ".nds": "Nintendo_-_Nintendo_DS",
  ".dsi": "Nintendo_-_Nintendo_DS",
  ".3ds": "Nintendo_-_Nintendo_3DS",
  ".cia": "Nintendo_-_Nintendo_3DS",
  ".md": "Sega_-_Mega_Drive_-_Genesis",
  ".gen": "Sega_-_Mega_Drive_-_Genesis",
  ".smd": "Sega_-_Mega_Drive_-_Genesis",
  ".sms": "Sega_-_Master_System_-_Mark_III",
  ".gg": "Sega_-_Game_Gear",
  ".pce": "NEC_-_PC_Engine_-_TurboGrafx_16",
  // Disc defaults — overridden by system for PS2 / PSP / etc.
  ".iso": "Sony_-_PlayStation",
  ".cue": "Sony_-_PlayStation",
  ".chd": "Sony_-_PlayStation",
  ".bin": "Sony_-_PlayStation",
  ".pbp": "Sony_-_PlayStation_Portable",
  ".cso": "Sony_-_PlayStation_Portable",
};

/** Free-text console label → Libretro repo (ambiguous discs + shelf heals). */
export const LIBRETRO_REPO_BY_SYSTEM: Record<string, string> = {
  ps1: "Sony_-_PlayStation",
  psx: "Sony_-_PlayStation",
  playstation: "Sony_-_PlayStation",
  "playstation 1": "Sony_-_PlayStation",
  ps2: "Sony_-_PlayStation_2",
  "playstation 2": "Sony_-_PlayStation_2",
  playstation2: "Sony_-_PlayStation_2",
  psp: "Sony_-_PlayStation_Portable",
  "playstation portable": "Sony_-_PlayStation_Portable",
  dreamcast: "Sega_-_Dreamcast",
  dc: "Sega_-_Dreamcast",
  gamecube: "Nintendo_-_GameCube",
  "game cube": "Nintendo_-_GameCube",
  ngc: "Nintendo_-_GameCube",
};

function normalizeExt(
  extension: string | null | undefined,
): string | null {
  if (!extension || typeof extension !== "string") return null;
  const trimmed = extension.trim().toLowerCase();
  if (!trimmed) return null;
  return trimmed.startsWith(".") ? trimmed : `.${trimmed}`;
}

/**
 * Resolve Libretro thumbnails repo. For ambiguous disc extensions, system
 * (PS2 shelf, etc.) wins over the PS1 extension default.
 */
export function resolveLibretroThumbnailRepo(
  extension: string | null | undefined,
  system: string | null | undefined,
): string | null {
  const ext = normalizeExt(extension);
  const sysKey = (system || "").trim().toLowerCase();

  if (ext && AMBIGUOUS_DISC_EXTENSIONS.has(ext) && sysKey) {
    const bySys = LIBRETRO_REPO_BY_SYSTEM[sysKey];
    if (bySys) return bySys;
  }

  if (ext) {
    const byExt = LIBRETRO_REPO_BY_EXT[ext];
    if (byExt) return byExt;
  }

  if (sysKey) {
    const bySys = LIBRETRO_REPO_BY_SYSTEM[sysKey];
    if (bySys) return bySys;
  }

  return null;
}

/**
 * True when a cover/banner URL is from the PS1 Libretro pack specifically
 * (`Sony_-_PlayStation/`), not PS2 (`…_2`) or PSP (`…_Portable`).
 * Used to heal PS2 shelf rows that scraped PS1 jewel-case art.
 */
export function isPs1LibretroThumbnailUrl(
  url: string | null | undefined,
): boolean {
  if (!url || typeof url !== "string") return false;
  const raw = url.trim();
  if (!raw) return false;
  // Path segment ends at `/` — `_2` / `_Portable` do not match.
  return /libretro-thumbnails\/Sony_-_PlayStation\//i.test(raw);
}
