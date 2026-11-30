import fs from "node:fs";
import path from "node:path";
import { app } from "electron";

/**
 * Best-effort game metadata from hash / sidecar files.
 *
 * ROMs rarely embed title/developer/year — match CRC32/SHA-1 against a local
 * DAT-style index (libretro / OpenVGDB / Screenscraper-shaped), and optionally
 * read sidecar `.txt` / `.nfo` beside the ROM. Full online DB stays stub/offline
 * until a provider pack is installed under userData.
 */

export type GameMetadata = {
  title?: string | null;
  developer?: string | null;
  publisher?: string | null;
  genre?: string | null;
  year?: string | null;
  description?: string | null;
  /** Where fields came from: sidecar | local-dat | stub */
  metadataSource?: string | null;
};

type DatEntry = {
  crc32?: string;
  sha1?: string;
  title?: string;
  developer?: string;
  publisher?: string;
  genre?: string;
  year?: string | number;
  description?: string;
};

type DatFile = {
  version?: number;
  source?: string;
  games?: DatEntry[];
};

function normalizeYear(value: unknown): string | null {
  if (value == null || value === "") return null;
  const s = String(value).trim();
  const m = s.match(/\b(19|20)\d{2}\b/);
  return m ? m[0]! : s.slice(0, 12);
}

function cleanField(value: unknown): string | null {
  if (value == null) return null;
  const s = String(value).replace(/\s+/g, " ").trim();
  return s.length > 0 ? s : null;
}

/** Bundled empty stub — shape matches a future No-Intro / OpenVGDB dump. */
const STUB_DAT: DatFile = {
  version: 1,
  source: "stub",
  games: [],
};

function userDatPath(): string {
  return path.join(app.getPath("userData"), "metadata", "hash-index.json");
}

function loadDatFile(filePath: string): DatFile | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as DatFile;
    if (!parsed || !Array.isArray(parsed.games)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function datEntries(): { entries: DatEntry[]; source: string } {
  const user = loadDatFile(userDatPath());
  if (user?.games?.length) {
    return { entries: user.games, source: user.source || "local-dat" };
  }
  return { entries: STUB_DAT.games ?? [], source: STUB_DAT.source || "stub" };
}

/**
 * Lookup by ROM content hash. Prefer CRC32 (No-Intro / libretro DAT), fall
 * back to SHA-1. Offline when the index is empty.
 */
export function lookupByHash(
  crc32: string | null | undefined,
  sha1: string | null | undefined,
): GameMetadata | null {
  const crc = crc32?.toLowerCase() ?? null;
  const sha = sha1?.toLowerCase() ?? null;
  if (!crc && !sha) return null;

  const { entries, source } = datEntries();
  if (entries.length === 0) return null;

  const hit =
    entries.find(
      (e) =>
        (crc && e.crc32?.toLowerCase() === crc) ||
        (sha && e.sha1?.toLowerCase() === sha),
    ) ?? null;
  if (!hit) return null;

  return {
    title: cleanField(hit.title),
    developer: cleanField(hit.developer),
    publisher: cleanField(hit.publisher),
    genre: cleanField(hit.genre),
    year: normalizeYear(hit.year),
    description: cleanField(hit.description),
    metadataSource: source,
  };
}

const META_KEYS: Record<string, keyof GameMetadata> = {
  title: "title",
  name: "title",
  game: "title",
  developer: "developer",
  developer_name: "developer",
  publisher: "publisher",
  publisher_name: "publisher",
  genre: "genre",
  genres: "genre",
  year: "year",
  released: "year",
  release: "year",
  releaseyear: "year",
  description: "description",
  synopsis: "description",
  overview: "description",
  summary: "description",
};

/**
 * Parse sidecar `.nfo` / `.txt` — key:value lines, or freeform body as synopsis.
 */
export function parseSidecarText(raw: string): GameMetadata {
  const lines = raw.replace(/^\uFEFF/, "").split(/\r?\n/);
  const out: GameMetadata = { metadataSource: "sidecar" };
  const body: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      if (body.length > 0) body.push("");
      continue;
    }
    const kv = trimmed.match(/^([A-Za-z][A-Za-z0-9_ -]{0,40})\s*[:=]\s*(.+)$/);
    if (kv) {
      const key = kv[1]!.toLowerCase().replace(/[\s-]+/g, "");
      const field = META_KEYS[key];
      if (field) {
        const value =
          field === "year" ? normalizeYear(kv[2]) : cleanField(kv[2]);
        if (value) out[field] = value;
        continue;
      }
    }
    body.push(trimmed);
  }

  if (!out.description) {
    const prose = body.join("\n").trim();
    if (prose.length > 20) out.description = prose.slice(0, 4000);
  }

  const hasAny =
    out.title ||
    out.developer ||
    out.publisher ||
    out.genre ||
    out.year ||
    out.description;
  return hasAny ? out : { metadataSource: "sidecar" };
}

/** Sidecar paths beside the ROM: `Game.nfo`, `Game.txt`, `gamename.nfo`, etc. */
export function findSidecarMeta(romPath: string): string | null {
  const dir = path.dirname(romPath);
  const base = path.basename(romPath, path.extname(romPath));
  const candidates = [
    `${base}.nfo`,
    `${base}.txt`,
    `${base}.NFO`,
    `${base}.TXT`,
    "game.nfo",
    "game.txt",
    "metadata.nfo",
    "metadata.txt",
  ];
  for (const name of candidates) {
    const full = path.join(dir, name);
    if (fs.existsSync(full) && fs.statSync(full).isFile()) return full;
  }
  return null;
}

export function readSidecarMetadata(romPath: string): GameMetadata | null {
  const file = findSidecarMeta(romPath);
  if (!file) return null;
  try {
    const raw = fs.readFileSync(file, "utf8");
    const parsed = parseSidecarText(raw);
    if (
      !parsed.title &&
      !parsed.developer &&
      !parsed.publisher &&
      !parsed.genre &&
      !parsed.year &&
      !parsed.description
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Merge providers: sidecar wins on conflict for human-authored fields; hash
 * DAT fills gaps. Returns null when nothing useful was found.
 */
export function resolveGameMetadata(opts: {
  romPath: string;
  crc32?: string | null;
  sha1?: string | null;
  currentTitle?: string | null;
}): GameMetadata | null {
  const sidecar = readSidecarMetadata(opts.romPath);
  const hashed = lookupByHash(opts.crc32, opts.sha1);

  if (!sidecar && !hashed) return null;

  const merged: GameMetadata = {
    title: sidecar?.title || hashed?.title || null,
    developer: sidecar?.developer || hashed?.developer || null,
    publisher: sidecar?.publisher || hashed?.publisher || null,
    genre: sidecar?.genre || hashed?.genre || null,
    year: sidecar?.year || hashed?.year || null,
    description: sidecar?.description || hashed?.description || null,
    metadataSource: sidecar
      ? hashed
        ? "sidecar+local-dat"
        : "sidecar"
      : hashed?.metadataSource || "local-dat",
  };

  // Don't overwrite a cleaned filename title with empty.
  if (!merged.title) merged.title = null;

  const useful =
    merged.developer ||
    merged.publisher ||
    merged.genre ||
    merged.year ||
    merged.description ||
    (merged.title &&
      opts.currentTitle &&
      merged.title.toLowerCase() !== opts.currentTitle.toLowerCase());

  return useful || merged.title ? merged : null;
}
