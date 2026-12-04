/**
 * Living-room library display helpers — titles, console labels, .cue/.bin dedupe.
 * Kept free of relative TS imports so Node strip-types tests and `tsc` both work.
 * Path heal mirrors `consoleFromPath.ts` (keep in sync) for PS1/PS2 mistags.
 */

/** Same rules as `formatDisplayTitle` / `reorderTitleArticle`. */
export function gameDisplayTitle(title: string): string {
  if (!title || typeof title !== "string") return "";
  const trimmed = title.trim();
  const match = trimmed.match(/^(.+),\s*(The|An|A)$/i);
  if (!match) return trimmed;
  const body = (match[1] ?? "").trim();
  const article = match[2] ?? "";
  if (!body || !article) return trimmed;
  return `${article} ${body}`.replace(/\s+/g, " ").trim();
}

/** Basename without extension (handles Windows + POSIX paths). */
export function romBasename(filePath: string): string {
  const name = filePath.replace(/\\/g, "/").split("/").pop() || filePath;
  return name.replace(/\.[^.]+$/i, "");
}

/**
 * Hide `.bin` tracks when a sibling `.cue` with the same basename exists
 * (e.g. Crash Bandicoot once — not twice as cue + bin).
 */
export function dedupeBinWhenCueExists<
  T extends { filePath: string; extension: string },
>(games: T[]): T[] {
  const cueBases = new Set(
    games
      .filter((g) => g.extension.toLowerCase() === ".cue")
      .map((g) => romBasename(g.filePath).toLowerCase()),
  );
  if (cueBases.size === 0) return games;
  return games.filter((g) => {
    if (g.extension.toLowerCase() !== ".bin") return true;
    return !cueBases.has(romBasename(g.filePath).toLowerCase());
  });
}

const LEGACY_DISC_LABELS = new Set([
  "binary / disc",
  "binary/disc",
  "binary",
  "disc",
  "disc image",
]);

const AMBIGUOUS_DISC = new Set([".iso", ".cue", ".chd", ".bin"]);

/**
 * Inline path hint (no relative imports). Prefer PS2 > PSP over generic PS1.
 * Keep aligned with `inferConsoleSystemFromPath` in consoleFromPath.ts.
 */
function discPathHint(filePath: string | undefined): string | null {
  if (!filePath) return null;
  const parts = filePath
    .replace(/\\/g, "/")
    .split("/")
    .filter(Boolean)
    .map((p) => p.toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " "));
  const folders = parts.slice(0, -1);
  const stem = (parts[parts.length - 1] || "").replace(/\.[^.]+$/i, "");
  const folderHit = (keys: string[]) =>
    folders.some((f) => {
      const compact = f.replace(/\s+/g, "");
      return keys.some((k) => f === k || compact === k.replace(/\s+/g, ""));
    });
  if (
    folderHit(["ps2", "playstation 2", "playstation2"]) ||
    /(?:^|[^a-z0-9])ps2(?:[^a-z0-9]|$)|playstation\s*2/i.test(stem)
  ) {
    return "PS2";
  }
  if (
    folderHit(["psp", "playstation portable", "playstationportable"]) ||
    /(?:^|[^a-z0-9])psp(?:[^a-z0-9]|$)|playstation\s*portable/i.test(stem)
  ) {
    return "PSP";
  }
  return null;
}

function isGenericPs1OrLegacy(label: string, legacy: boolean): boolean {
  if (legacy || !label) return true;
  if (/^disc/i.test(label) || /^binary/i.test(label)) return true;
  return (
    /^ps1$/i.test(label) ||
    /^psx$/i.test(label) ||
    /^playstation$/i.test(label) ||
    /^playstation 1$/i.test(label)
  );
}

/**
 * Map raw dump extensions / legacy "BINARY" / "DISC IMAGE" pills → console names.
 * Optional `filePath` heals PS2 (and other disc) shelves that were tagged PS1.
 */
export function displayConsoleSystem(game: {
  extension: string;
  consoleSystem: string;
  filePath?: string;
}): string {
  const label = (game.consoleSystem || "").trim();
  const ext = (game.extension || "").toLowerCase();
  const legacy = LEGACY_DISC_LABELS.has(label.toLowerCase());
  const pathHint =
    AMBIGUOUS_DISC.has(ext) || legacy ? discPathHint(game.filePath) : null;

  // Path-aware heal: stored PS1 (or legacy disc) under a PS2 shelf → PS2.
  if (pathHint && isGenericPs1OrLegacy(label, legacy)) {
    return pathHint;
  }

  if (!legacy && label && !/^disc/i.test(label) && !/^binary/i.test(label)) {
    return label;
  }

  if (ext === ".cso") return "PSP";
  if (ext === ".pbp") return "PSP / PS1";
  if (ext === ".chd" || ext === ".iso" || ext === ".cue" || ext === ".bin") {
    return pathHint || "PS1";
  }
  if (legacy) return pathHint || "PS1";
  return label || "Unknown";
}
