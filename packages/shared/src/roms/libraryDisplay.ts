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

/** Parent folder key (lowercase, `/`-normalized) for same-shelf cue/bin matching. */
export function romDirname(filePath: string): string {
  const norm = filePath.replace(/\\/g, "/");
  const i = norm.lastIndexOf("/");
  return i >= 0 ? norm.slice(0, i).toLowerCase() : "";
}

/**
 * Parse Redump-style **Track** suffixes only (`Game (Track 01)`, `Game - Track 02`).
 * Does **not** match Disc/CD — multi-disc sets stay separate tiles.
 */
export function multiTrackStemAndNumber(
  basename: string,
): { stem: string; track: number } | null {
  const s = basename.trim();
  if (!s) return null;
  let m = s.match(/^(.+?)\s*\(\s*track\s*0*(\d+)\s*\)\s*$/i);
  if (!m) m = s.match(/^(.+?)\s*[\-–—_]\s*track\s*0*(\d+)\s*$/i);
  if (!m) return null;
  const stem = (m[1] ?? "").trim();
  const track = Number.parseInt(m[2] ?? "", 10);
  if (!stem || !Number.isFinite(track)) return null;
  return { stem, track };
}

/**
 * True when a `.bin` basename is the cue stem or a Redump-style track/disc sibling
 * (`Game (Track 01)`, `Game - Track 02`, `Game (Disc 1)`, …) of an existing `.cue` stem.
 */
export function binBasenameOwnedByCue(
  binBasename: string,
  cueBasename: string,
): boolean {
  const bin = binBasename.trim().toLowerCase();
  const cue = cueBasename.trim().toLowerCase();
  if (!bin || !cue) return false;
  if (bin === cue) return true;
  if (!bin.startsWith(cue)) return false;
  const rest = bin.slice(cue.length);
  // Exact stem already handled; require a separator before Track / Disc / CD.
  return /^\s*[(\-–—_]\s*(track|disc|cd)\b/i.test(rest);
}

/**
 * Hide `.bin` tracks when a matching `.cue` exists in the **same folder**:
 * - same basename (Crash.cue + Crash.bin)
 * - Redump multi-track siblings (Army Men 3D.cue + Army Men 3D (Track 02).bin)
 *
 * Display-only — does not delete library rows. Play the `.cue` entry.
 */
export function dedupeBinWhenCueExists<
  T extends { filePath: string; extension: string },
>(games: T[]): T[] {
  const cues = games
    .filter((g) => g.extension.toLowerCase() === ".cue")
    .map((g) => ({
      base: romBasename(g.filePath).toLowerCase(),
      dir: romDirname(g.filePath),
    }))
    .filter((c) => Boolean(c.base));
  if (cues.length === 0) return games;
  // Longest cue stems first so "Game Disc 1" wins over "Game".
  cues.sort((a, b) => b.base.length - a.base.length);
  return games.filter((g) => {
    if (g.extension.toLowerCase() !== ".bin") return true;
    const binBase = romBasename(g.filePath);
    const binDir = romDirname(g.filePath);
    return !cues.some(
      (cue) =>
        cue.dir === binDir && binBasenameOwnedByCue(binBase, cue.base),
    );
  });
}

const TRACK_BIN_EXTS = new Set([".bin", ".img"]);

/**
 * Cue-less Redump packs: same-folder `Game (Track 01).bin` + `Game (Track 02).bin`
 * → keep the lowest track number only (Play entry). Never merges Disc 1/Disc 2.
 *
 * Display-only soft filter — rows stay in the library DB.
 */
export function collapseCueLessMultiTrackBins<
  T extends { filePath: string; extension: string },
>(games: T[]): T[] {
  type Member = { index: number; track: number };
  const groups = new Map<string, Member[]>();

  for (let i = 0; i < games.length; i += 1) {
    const g = games[i]!;
    const ext = g.extension.toLowerCase();
    if (!TRACK_BIN_EXTS.has(ext)) continue;
    const parsed = multiTrackStemAndNumber(romBasename(g.filePath));
    if (!parsed) continue;
    const key = `${romDirname(g.filePath)}\0${parsed.stem.toLowerCase()}`;
    const list = groups.get(key);
    const member = { index: i, track: parsed.track };
    if (list) list.push(member);
    else groups.set(key, [member]);
  }

  const hide = new Set<number>();
  for (const members of groups.values()) {
    if (members.length < 2) continue;
    let keep = members[0]!;
    for (let i = 1; i < members.length; i += 1) {
      const m = members[i]!;
      if (m.track < keep.track || (m.track === keep.track && m.index < keep.index)) {
        keep = m;
      }
    }
    for (const m of members) {
      if (m.index !== keep.index) hide.add(m.index);
    }
  }
  if (hide.size === 0) return games;
  return games.filter((_, i) => !hide.has(i));
}

/**
 * Living-room Library soft filter for multi-file disc sets:
 * 1) hide bins owned by a same-folder `.cue`
 * 2) collapse cue-less Track N packs to the lowest track (Play entry)
 *
 * Does not delete library rows. Multi-disc (Disc 1 / Disc 2) stays separate.
 */
export function collapseLibraryMultiFileSets<
  T extends { filePath: string; extension: string },
>(games: T[]): T[] {
  return collapseCueLessMultiTrackBins(dedupeBinWhenCueExists(games));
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
 * Canonical display names — PS1/psx/PlayStation never paint as PlayStation 2.
 */
export function normalizeConsoleDisplayName(raw: string): string {
  const key = raw.trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
  if (!key) return raw.trim();
  if (
    key === "ps1" ||
    key === "psx" ||
    key === "playstation" ||
    key === "playstation 1" ||
    key === "sony playstation" ||
    key === "sony playstation 1"
  ) {
    return "PS1";
  }
  if (
    key === "ps2" ||
    key === "playstation 2" ||
    key === "playstation2" ||
    key === "sony playstation 2"
  ) {
    return "PS2";
  }
  if (
    key === "psp" ||
    key === "playstation portable" ||
    key === "playstationportable"
  ) {
    return "PSP";
  }
  return raw.trim();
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
  // Never promote a PS1/psx shelf path to PS2.
  if (pathHint && isGenericPs1OrLegacy(label, legacy)) {
    return normalizeConsoleDisplayName(pathHint);
  }

  if (!legacy && label && !/^disc/i.test(label) && !/^binary/i.test(label)) {
    return normalizeConsoleDisplayName(label);
  }

  if (ext === ".cso") return "PSP";
  if (ext === ".pbp") return "PSP / PS1";
  if (ext === ".chd" || ext === ".iso" || ext === ".cue" || ext === ".bin") {
    return normalizeConsoleDisplayName(pathHint || "PS1");
  }
  if (legacy) return normalizeConsoleDisplayName(pathHint || "PS1");
  return normalizeConsoleDisplayName(label || "Unknown");
}
