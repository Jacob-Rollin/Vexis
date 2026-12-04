/**
 * Infer console labels from ROM path / filename when the extension is ambiguous.
 * Disc dumps (.iso / .cue / .chd / .bin) default to PS1 by extension alone —
 * folder shelves like `Roms/PS2` and tags like `(PS2)` must win.
 */

/** Extensions that several Sony / disc consoles share. */
export const AMBIGUOUS_DISC_EXTENSIONS = new Set([
  ".iso",
  ".cue",
  ".chd",
  ".bin",
]);

type FolderRule = {
  system: string;
  /** Normalized folder keys (lowercase, `_`/`-` → space, compact also matched). */
  keys: readonly string[];
};

/**
 * Specific PlayStation / disc shelves. More specific labels are preferred when
 * multiple segments match (PS2 > PSP > PS1).
 */
const FOLDER_RULES: readonly FolderRule[] = [
  {
    system: "PS2",
    keys: ["ps2", "playstation 2", "playstation2", "sony playstation 2"],
  },
  {
    system: "PSP",
    keys: [
      "psp",
      "playstation portable",
      "playstationportable",
      "sony playstation portable",
    ],
  },
  {
    system: "PS1",
    keys: [
      "ps1",
      "psx",
      "playstation",
      "playstation 1",
      "playstation1",
      "sony playstation",
    ],
  },
  {
    system: "Dreamcast",
    keys: ["dreamcast", "dc", "sega dreamcast"],
  },
  {
    system: "GameCube",
    keys: ["gamecube", "ngc", "nintendo gamecube"],
  },
];

const SYSTEM_PRIORITY: Record<string, number> = {
  PS2: 40,
  PSP: 30,
  Dreamcast: 20,
  GameCube: 20,
  PS1: 10,
};

function normalizePathKey(raw: string): string {
  return (raw || "")
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
}

function folderSystemForKey(key: string): string | null {
  if (!key) return null;
  const compact = key.replace(/\s+/g, "");
  for (const rule of FOLDER_RULES) {
    for (const candidate of rule.keys) {
      if (key === candidate || compact === candidate.replace(/\s+/g, "")) {
        return rule.system;
      }
    }
  }
  return null;
}

/** Path segments excluding the filename (parent shelves only). */
export function romPathFolderKeys(filePath: string): string[] {
  const parts = (filePath || "")
    .replace(/\\/g, "/")
    .split("/")
    .filter(Boolean);
  if (parts.length <= 1) return [];
  return parts.slice(0, -1).map((p) => normalizePathKey(p));
}

function basenameStem(filePath: string): string {
  const name =
    (filePath || "").replace(/\\/g, "/").split("/").pop() || filePath || "";
  return name.replace(/\.[^.]+$/i, "");
}

/**
 * Filename tags like `(PS2)` / `[PS2]` / `_PS2_` when folders are flat.
 * Avoid bare `ps` — too noisy.
 */
export function inferConsoleSystemFromFilename(
  filePath: string,
): string | null {
  const stem = basenameStem(filePath);
  if (!stem) return null;
  if (/(?:^|[^a-z0-9])ps2(?:[^a-z0-9]|$)|playstation\s*2/i.test(stem)) {
    return "PS2";
  }
  if (
    /(?:^|[^a-z0-9])psp(?:[^a-z0-9]|$)|playstation\s*portable/i.test(stem)
  ) {
    return "PSP";
  }
  if (/(?:^|[^a-z0-9])(?:ps1|psx)(?:[^a-z0-9]|$)|playstation\s*1/i.test(stem)) {
    return "PS1";
  }
  return null;
}

/**
 * Walk parent folders; return the highest-priority console shelf match.
 * `Roms/PS2/Game.iso` → PS2; `Roms/PS1/Game.iso` → PS1.
 */
export function inferConsoleSystemFromPath(filePath: string): string | null {
  const keys = romPathFolderKeys(filePath);
  let best: string | null = null;
  let bestScore = -1;
  for (const key of keys) {
    const system = folderSystemForKey(key);
    if (!system) continue;
    const score = SYSTEM_PRIORITY[system] ?? 0;
    if (score > bestScore) {
      best = system;
      bestScore = score;
    }
  }
  if (best) return best;
  return inferConsoleSystemFromFilename(filePath);
}

/**
 * Resolve console for a ROM: path/filename hints beat extension defaults for
 * ambiguous disc formats.
 */
export function resolveConsoleSystem(opts: {
  extension: string;
  filePath?: string | null;
  /** Extension / prior fallback when no path hint (default PS1 for disc). */
  extensionSystem?: string | null;
}): string {
  const ext = (opts.extension || "").toLowerCase();
  const normalizedExt = ext.startsWith(".") ? ext : `.${ext}`;
  const fallback =
    (opts.extensionSystem || "").trim() ||
    (AMBIGUOUS_DISC_EXTENSIONS.has(normalizedExt) ? "PS1" : "Unknown");

  if (!AMBIGUOUS_DISC_EXTENSIONS.has(normalizedExt)) {
    return fallback === "Unknown" && opts.extensionSystem
      ? opts.extensionSystem
      : fallback;
  }

  const fromPath = opts.filePath
    ? inferConsoleSystemFromPath(opts.filePath)
    : null;
  return fromPath || fallback;
}

/** True when a stored label is the generic PS1 guess we may heal from path. */
export function isGenericPs1DiscLabel(label: string | null | undefined): boolean {
  const key = (label || "").trim().toLowerCase();
  return (
    key === "ps1" ||
    key === "psx" ||
    key === "playstation" ||
    key === "playstation 1"
  );
}
