/**
 * RetroAchievements console + title matching helpers for Worker enrichment.
 * Pure functions — unit-tested without RA network calls.
 *
 * Virtual game-id bases mirror RetroAchievements/RAWeb VirtualGameIdService
 * (kept local so the Worker stays free of shared-package bundling).
 */

/** Connect virtual id bases for non-compatible hashes. */
export const RA_VIRTUAL_INCOMPATIBLE_BASE = 1_000_000_000;
export const RA_VIRTUAL_UNTESTED_BASE = 1_100_000_000;
export const RA_VIRTUAL_PATCH_REQUIRED_BASE = 1_200_000_000;

/** Disc dumps shared by PS1 / PS2 / PSP / etc. — system must beat extension. */
const AMBIGUOUS_DISC_EXTS = new Set([".iso", ".cue", ".chd", ".bin"]);

/** Extension (with dot) → RA ConsoleID. */
export const RA_CONSOLE_BY_EXT: Record<string, number> = {
  ".nes": 7,
  ".fds": 7,
  ".unf": 7,
  ".smc": 3,
  ".sfc": 3,
  ".n64": 2,
  ".z64": 2,
  ".v64": 2,
  ".gb": 4,
  ".gbc": 6,
  ".gba": 5,
  ".nds": 18,
  ".md": 1,
  ".gen": 1,
  ".smd": 1,
  ".sms": 11,
  ".gg": 15,
  ".iso": 12,
  ".cue": 12,
  ".chd": 12,
  ".bin": 12,
  ".pbp": 41,
  ".cso": 41,
};

/** Free-text system label → RA ConsoleID. */
export const RA_CONSOLE_BY_SYSTEM: Record<string, number> = {
  nes: 7,
  "nintendo entertainment system": 7,
  snes: 3,
  "super nintendo": 3,
  "super nintendo entertainment system": 3,
  n64: 2,
  "nintendo 64": 2,
  nintendo64: 2,
  "ultra 64": 2,
  ultra64: 2,
  "game boy": 4,
  gb: 4,
  gbc: 6,
  "game boy color": 6,
  gba: 5,
  "game boy advance": 5,
  nds: 18,
  ds: 18,
  "nintendo ds": 18,
  genesis: 1,
  megadrive: 1,
  "mega drive": 1,
  "sega genesis": 1,
  sms: 11,
  "master system": 11,
  "game gear": 15,
  gg: 15,
  ps1: 12,
  psx: 12,
  playstation: 12,
  "playstation 1": 12,
  ps2: 21,
  "playstation 2": 21,
  playstation2: 21,
  psp: 41,
  "playstation portable": 41,
  dreamcast: 40,
  dc: 40,
  gamecube: 16,
  "game cube": 16,
  ngc: 16,
};

export type RaListGame = {
  ID?: number | string;
  Title?: string;
  NumAchievements?: number | string;
};

const SUBSET_MARKER =
  /~(Hack|Homebrew|Prototype|Demo|Test\s*Kit|Unlicensed|Sample)~/i;

const WEAK_LEFTOVER = new Set([
  "a",
  "an",
  "the",
  "of",
  "and",
  "or",
  "in",
  "for",
  "to",
  "vs",
]);

/** Collapse titles for comparison (RA markers, punctuation, case). */
export function normalizeRaMatchTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/~[^~]+~/g, " ")
    .replace(/\|.*$/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * True when `rest` (tokens after a shorter prefix title) looks like a sequel
 * number or distinct subtitle — not just weak articles.
 */
export function hasDistinguishingTitleLeftover(rest: string): boolean {
  const tokens = rest
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  for (const t of tokens) {
    if (/\d/.test(t)) return true;
    if (t.length >= 2 && !WEAK_LEFTOVER.has(t)) return true;
  }
  return false;
}

function normalizeExt(
  extension: string | null | undefined,
): string | null {
  if (!extension) return null;
  const ext = extension.startsWith(".")
    ? extension.toLowerCase()
    : `.${extension.toLowerCase()}`;
  return ext || null;
}

/**
 * Resolve RA ConsoleID. For ambiguous disc extensions (.iso/.cue/.chd/.bin),
 * system (PS2 shelf) beats the PS1 extension default — otherwise sequels
 * scrape against the PS1 gamelist and collapse onto base-title box art.
 */
export function resolveRaConsoleId(
  extension: string | null | undefined,
  system: string | null | undefined,
): number | null {
  const ext = normalizeExt(extension);
  const sysKey = system ? system.trim().toLowerCase() : "";

  if (ext && AMBIGUOUS_DISC_EXTS.has(ext) && sysKey) {
    const bySys = RA_CONSOLE_BY_SYSTEM[sysKey];
    if (bySys) return bySys;
  }

  if (ext) {
    const byExt = RA_CONSOLE_BY_EXT[ext];
    if (byExt) return byExt;
  }

  if (sysKey) {
    const bySys = RA_CONSOLE_BY_SYSTEM[sysKey];
    if (bySys) return bySys;
  }
  return null;
}

/**
 * Map Connect `gameid` (real or virtual) → real RA game id.
 * Untested/incompatible hashes return realId+1.1e9 / +1e9 / +1.2e9; progress
 * against those virtual ids is an empty set (0/0 medals).
 */
export function canonicalizeRaGameId(
  id: number | null | undefined,
): number | null {
  if (id == null) return null;
  let n = Math.floor(Number(id));
  if (!Number.isFinite(n) || n <= 0) return null;
  if (n > RA_VIRTUAL_PATCH_REQUIRED_BASE) n -= RA_VIRTUAL_PATCH_REQUIRED_BASE;
  else if (n > RA_VIRTUAL_UNTESTED_BASE) n -= RA_VIRTUAL_UNTESTED_BASE;
  else if (n > RA_VIRTUAL_INCOMPATIBLE_BASE) n -= RA_VIRTUAL_INCOMPATIBLE_BASE;
  return n > 0 ? n : null;
}

/**
 * Pick the best RA game ID for a cleaned display title from GetGameList rows.
 * Prefers exact normalized match, then longer/more-specific catalog titles.
 * Never collapses numbered sequels / distinct subtitles onto a shorter base
 * title (e.g. "Gran Turismo 3 A-Spec" → "Gran Turismo").
 */
export function pickRaGameIdFromList(
  games: RaListGame[],
  queryTitle: string,
): number | null {
  const q = normalizeRaMatchTitle(queryTitle);
  if (!q || q.length < 2) return null;
  const queryWantsSubset = SUBSET_MARKER.test(queryTitle);

  type Scored = { id: number; score: number };
  const scored: Scored[] = [];

  for (const game of games) {
    const id = Number(game.ID);
    if (!Number.isFinite(id) || id <= 0) continue;
    const rawTitle = String(game.Title || "");
    if (!rawTitle) continue;
    if (!queryWantsSubset && SUBSET_MARKER.test(rawTitle)) continue;

    const nt = normalizeRaMatchTitle(rawTitle);
    if (!nt) continue;

    let score = 0;
    if (nt === q) {
      score = 1000;
    } else if (nt.startsWith(`${q} `)) {
      // Catalog is more specific than the query ("Mario Kart 64" for "Mario Kart").
      score = 800;
    } else if (q.startsWith(`${nt} `)) {
      // Query is more specific — base title must NOT win sequels/subtitles.
      const rest = q.slice(nt.length).trim();
      if (hasDistinguishingTitleLeftover(rest)) continue;
      score = 600;
    } else if (nt.startsWith(q) && nt.length > q.length) {
      score = 700;
    } else if (q.startsWith(nt) && q.length > nt.length) {
      const rest = q.slice(nt.length).trim();
      if (hasDistinguishingTitleLeftover(rest)) continue;
      score = 500;
    } else if (
      nt.includes(` ${q} `) ||
      nt.endsWith(` ${q}`) ||
      nt.startsWith(`${q} `)
    ) {
      score = 400;
    } else if (nt.includes(q) && q.length >= 6) {
      score = 300;
    } else {
      continue;
    }

    const achievements = Number(game.NumAchievements) || 0;
    score += Math.min(99, achievements);
    scored.push({ id: Math.floor(id), score });
  }

  if (!scored.length) return null;
  scored.sort((a, b) => b.score - a.score || a.id - b.id);
  return scored[0]!.id;
}

/**
 * Pick SGDB autocomplete hit that actually matches the query title.
 * Never take data[0] blindly; franchise hubs collapse sequels onto base art.
 */
export function pickSgdbSearchGameId(
  data: Array<{ id?: number; name?: string }> | null | undefined,
  title: string,
): number | null {
  const q = normalizeRaMatchTitle(title);
  if (!q || q.length < 2 || !data?.length) return null;

  type Scored = { id: number; score: number };
  const scored: Scored[] = [];
  for (const row of data) {
    const id = Number(row.id);
    if (!Number.isFinite(id) || id <= 0) continue;
    const nt = normalizeRaMatchTitle(String(row.name || ""));
    if (!nt) continue;

    let score = 0;
    if (nt === q) score = 1000;
    else if (nt.startsWith(`${q} `)) score = 800;
    else if (q.startsWith(`${nt} `)) {
      const rest = q.slice(nt.length).trim();
      if (hasDistinguishingTitleLeftover(rest)) continue;
      score = 600;
    } else if (nt.includes(q) && q.length >= 6) score = 300;
    else if (q.includes(nt) && nt.length >= 6) {
      if (hasDistinguishingTitleLeftover(q.slice(nt.length))) continue;
      score = 200;
    } else continue;

    scored.push({ id: Math.floor(id), score });
  }
  if (!scored.length) return null;
  scored.sort((a, b) => b.score - a.score || a.id - b.id);
  return scored[0]!.id;
}
