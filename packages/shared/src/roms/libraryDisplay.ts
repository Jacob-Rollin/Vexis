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
 * Does **not** match Disc/CD — those use `multiDiscStemAndNumber`.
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
 * Parse multi-disc suffixes (`Game (Disc 1)`, `Game - CD 2`, `Game (Disk 3)`).
 */
export function multiDiscStemAndNumber(
  basename: string,
): { stem: string; disc: number } | null {
  const s = basename.trim();
  if (!s) return null;
  let m = s.match(/^(.+?)\s*\(\s*(?:disc|disk|cd)\s*0*(\d+)\s*\)\s*$/i);
  if (!m) m = s.match(/^(.+?)\s*[\-–—_]\s*(?:disc|disk|cd)\s*0*(\d+)\s*$/i);
  if (!m) return null;
  const stem = (m[1] ?? "").trim();
  const disc = Number.parseInt(m[2] ?? "", 10);
  if (!stem || !Number.isFinite(disc) || disc < 1) return null;
  return { stem, disc };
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
const DISC_MEDIA_EXTS = new Set([
  ".cue",
  ".bin",
  ".img",
  ".iso",
  ".chd",
  ".pbp",
  ".mdf",
]);

/** Prefer cue/chd over raw bins when picking one file per disc. */
const DISC_EXT_RANK: Record<string, number> = {
  ".cue": 0,
  ".chd": 1,
  ".iso": 2,
  ".pbp": 3,
  ".img": 4,
  ".bin": 5,
  ".mdf": 6,
};

function discExtRank(ext: string): number {
  return DISC_EXT_RANK[ext.toLowerCase()] ?? 50;
}

/**
 * Cue-less Redump packs: same-folder `Game (Track 01).bin` + `Game (Track 02).bin`
 * → keep the lowest track number only (Play entry).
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

type DiscMember = {
  index: number;
  disc: number;
  extRank: number;
  tagged: boolean;
};

function multiDiscGroups<T extends { filePath: string; extension: string }>(
  games: T[],
): Map<string, DiscMember[]> {
  const groups = new Map<string, DiscMember[]>();
  const byDirStem = new Map<string, number[]>();

  for (let i = 0; i < games.length; i += 1) {
    const g = games[i]!;
    const ext = g.extension.toLowerCase();
    if (!DISC_MEDIA_EXTS.has(ext)) continue;
    const base = romBasename(g.filePath);
    const dir = romDirname(g.filePath);
    const parsed = multiDiscStemAndNumber(base);
    if (parsed) {
      const key = `${dir}\0${parsed.stem.toLowerCase()}`;
      const member: DiscMember = {
        index: i,
        disc: parsed.disc,
        extRank: discExtRank(ext),
        tagged: true,
      };
      const list = groups.get(key);
      if (list) list.push(member);
      else groups.set(key, [member]);
    } else {
      const key = `${dir}\0${base.toLowerCase()}`;
      const list = byDirStem.get(key);
      if (list) list.push(i);
      else byDirStem.set(key, [i]);
    }
  }

  // Attach unsuffixed `Game.cue` as Disc 1 when `Game (Disc 2)` siblings exist.
  for (const [key, members] of groups) {
    const discs = new Set(members.map((m) => m.disc));
    if (discs.size < 2) continue;
    for (const idx of byDirStem.get(key) ?? []) {
      const g = games[idx]!;
      members.push({
        index: idx,
        disc: 1,
        extRank: discExtRank(g.extension),
        tagged: false,
      });
    }
  }
  return groups;
}

/**
 * Same-folder multi-disc sets (`Game (Disc 1)` + `Game (Disc 2)`) → keep Disc 1
 * (best extension). Display-only — siblings remain for the Play disc picker.
 */
export function collapseMultiDiscSets<
  T extends { filePath: string; extension: string },
>(games: T[]): T[] {
  const groups = multiDiscGroups(games);
  const hide = new Set<number>();
  for (const members of groups.values()) {
    const discs = new Set(members.map((m) => m.disc));
    if (discs.size < 2) continue;
    let keep = members[0]!;
    for (let i = 1; i < members.length; i += 1) {
      const m = members[i]!;
      if (
        m.disc < keep.disc ||
        (m.disc === keep.disc &&
          (m.extRank < keep.extRank ||
            (m.extRank === keep.extRank && m.index < keep.index)))
      ) {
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

export type MultiDiscPlayOption<T> = {
  game: T;
  disc: number;
  label: string;
};

/**
 * Play options for a multi-disc set (full shelf, not display-collapsed).
 * Empty when the title is single-disc. One entry per disc number (best ext).
 */
export function listMultiDiscPlayOptions<
  T extends { id?: string; filePath: string; extension: string },
>(primary: T, shelf: T[]): MultiDiscPlayOption<T>[] {
  const cleaned = collapseCueLessMultiTrackBins(dedupeBinWhenCueExists(shelf));
  const groups = multiDiscGroups(cleaned);
  const primaryPath = primary.filePath.replace(/\\/g, "/").toLowerCase();
  const primaryId = (primary.id || "").trim();

  let groupKey: string | null = null;
  for (const [key, members] of groups) {
    const discs = new Set(members.map((m) => m.disc));
    if (discs.size < 2) continue;
    for (const m of members) {
      const g = cleaned[m.index]!;
      const path = g.filePath.replace(/\\/g, "/").toLowerCase();
      const id = (g.id || "").trim();
      if (
        (primaryId && id && id === primaryId) ||
        path === primaryPath
      ) {
        groupKey = key;
        break;
      }
    }
    if (groupKey) break;
  }
  if (!groupKey) {
    // Primary may be the display keeper — match by stem/dir even if path differs.
    const base = romBasename(primary.filePath);
    const dir = romDirname(primary.filePath);
    const parsed = multiDiscStemAndNumber(base);
    const stem = (parsed?.stem || base).toLowerCase();
    const key = `${dir}\0${stem}`;
    if (groups.has(key) && new Set(groups.get(key)!.map((m) => m.disc)).size >= 2) {
      groupKey = key;
    }
  }
  if (!groupKey) return [];

  const members = groups.get(groupKey)!;
  const bestByDisc = new Map<number, DiscMember>();
  for (const m of members) {
    const prev = bestByDisc.get(m.disc);
    if (
      !prev ||
      m.extRank < prev.extRank ||
      (m.extRank === prev.extRank && m.index < prev.index)
    ) {
      bestByDisc.set(m.disc, m);
    }
  }
  return [...bestByDisc.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([disc, m]) => ({
      game: cleaned[m.index]!,
      disc,
      label: `Disc ${disc}`,
    }));
}

/**
 * Living-room Library soft filter for multi-file disc sets:
 * 1) hide bins owned by a same-folder `.cue`
 * 2) collapse cue-less Track N packs to the lowest track
 * 3) collapse multi-disc Disc/CD sets to Disc 1 (Play picker lists siblings)
 *
 * Does not delete library rows.
 */
export function collapseLibraryMultiFileSets<
  T extends { filePath: string; extension: string },
>(games: T[]): T[] {
  return collapseMultiDiscSets(
    collapseCueLessMultiTrackBins(dedupeBinWhenCueExists(games)),
  );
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
