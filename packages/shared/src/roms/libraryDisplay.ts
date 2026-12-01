/**
 * Living-room library display helpers — titles, console labels, .cue/.bin dedupe.
 * Kept free of relative TS imports so Node strip-types tests and `tsc` both work.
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

/**
 * Map raw dump extensions / legacy "BINARY" / "DISC IMAGE" pills → console names.
 */
export function displayConsoleSystem(game: {
  extension: string;
  consoleSystem: string;
}): string {
  const label = (game.consoleSystem || "").trim();
  const ext = (game.extension || "").toLowerCase();
  const legacy = LEGACY_DISC_LABELS.has(label.toLowerCase());

  if (!legacy && label && !/^disc/i.test(label) && !/^binary/i.test(label)) {
    return label;
  }

  if (ext === ".cso") return "PSP";
  if (ext === ".pbp") return "PSP / PS1";
  if (ext === ".chd" || ext === ".iso" || ext === ".cue" || ext === ".bin") {
    return "PS1";
  }
  if (legacy) return "PS1";
  return label || "Unknown";
}
