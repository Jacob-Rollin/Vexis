/**
 * Pure helpers: when Refresh should drop wrong-console series covers.
 * Kept free of workspace imports so unit tests run under node:test.
 */

/** Disc dumps shared by PS1 / PS2 / PSP / etc. */
const AMBIGUOUS_DISC_EXTS = new Set([".iso", ".cue", ".chd", ".bin"]);

/** Disc shelves that must not keep PS1 / wrong-console series covers. */
export const NON_PS1_DISC_SYSTEMS = new Set([
  "ps2",
  "playstation 2",
  "playstation2",
  "psp",
  "playstation portable",
  "dreamcast",
  "dc",
  "gamecube",
  "game cube",
  "ngc",
]);

/**
 * Bump when cover matching changes for ambiguous disc systems.
 * One-shot Refresh heal rematches PS2/etc. covers without repeating every scan.
 */
export const COVER_MATCH_REV = 1;

/** PS1 Libretro pack only — not `_2` / `_Portable`. */
function isPs1LibretroUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== "string") return false;
  return /libretro-thumbnails\/Sony_-_PlayStation\//i.test(url.trim());
}

/**
 * True when Refresh should drop cached cover so scrape can rematch.
 * One-shot per COVER_MATCH_REV for non-PS1 disc shelves; always clears obvious
 * PS1 Libretro jewel URLs. Custom Change Cover stays locked (caller checks).
 */
export function shouldHealWrongConsoleCover(
  extension: string,
  consoleSystem: string | null | undefined,
  opts: {
    coverRemoteUrl?: string | null;
    coverArtUrl?: string | null;
    coverMatchRev?: number | null;
  },
): boolean {
  const ext = (extension || "").toLowerCase();
  const normalized = ext.startsWith(".") ? ext : `.${ext}`;
  if (!AMBIGUOUS_DISC_EXTS.has(normalized)) return false;
  const sys = (consoleSystem || "").trim().toLowerCase();
  if (!NON_PS1_DISC_SYSTEMS.has(sys)) return false;
  if (isPs1LibretroUrl(opts.coverRemoteUrl)) return true;
  if (isPs1LibretroUrl(opts.coverArtUrl)) return true;
  // One-shot rematch after matching fix (RA/SGDB wrong-base covers too).
  return (opts.coverMatchRev ?? 0) < COVER_MATCH_REV;
}
