/**
 * Pure local media discovery beside a ROM file (no Electron).
 * Layout: `ROMs/N64/<Game Folder>/*.z64` + cover.png / snap.png / screenshots/.
 */
import fs from "node:fs";
import path from "node:path";

const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp"]);

const COVER_BASENAMES = new Set(
  [
    "cover",
    "folder",
    "boxart",
    "box",
    "boxfront",
    "box_front",
    "poster",
  ].map((s) => s.toLowerCase()),
);

const SNAP_BASENAMES = [
  "snap",
  "screenshot",
  "screenshots",
  "screen",
  "gameplay",
  "title",
  "titlescreen",
  "title_screen",
];

const SIDECAR_COVER_NAMES = (base: string) => [
  `${base}.png`,
  `${base}.jpg`,
  `${base}.jpeg`,
  `${base}.webp`,
  "cover.png",
  "cover.jpg",
  "folder.png",
  "folder.jpg",
  "boxart.png",
  "boxart.jpg",
];

function isImageFile(name: string): boolean {
  return IMAGE_EXTS.has(path.extname(name).toLowerCase());
}

function imageBasenameKey(name: string): string {
  return path
    .basename(name, path.extname(name))
    .toLowerCase()
    .replace(/[\s_-]+/g, "");
}

function looksLikeCoverImage(name: string, romBase: string): boolean {
  const key = imageBasenameKey(name);
  const romKey = imageBasenameKey(romBase);
  if (COVER_BASENAMES.has(key)) return true;
  if (romKey && key === romKey) return true;
  return false;
}

/** Look for cover art beside the ROM (same folder). */
export function findSidecarCover(romPath: string): string | null {
  const dir = path.dirname(romPath);
  const base = path.basename(romPath, path.extname(romPath));
  for (const name of SIDECAR_COVER_NAMES(base)) {
    const full = path.join(dir, name);
    if (fs.existsSync(full)) return full;
  }
  return null;
}

/**
 * Local gameplay / title stills beside the ROM for per-game folders
 * (`ROMs/N64/<Game>/*.z64` + snap.png / screenshots/). Skips cover/boxart names.
 */
export function findSidecarScreenshots(
  romPath: string,
  limit = 8,
): string[] {
  const dir = path.dirname(romPath);
  const romBase = path.basename(romPath, path.extname(romPath));
  const out: string[] = [];
  const seen = new Set<string>();

  const pushIf = (full: string) => {
    if (out.length >= limit) return;
    const key = full.replace(/\\/g, "/").toLowerCase();
    if (seen.has(key)) return;
    try {
      if (!fs.existsSync(full) || !fs.statSync(full).isFile()) return;
    } catch {
      return;
    }
    seen.add(key);
    out.push(full);
  };

  for (const name of SNAP_BASENAMES) {
    for (const ext of [".png", ".jpg", ".jpeg", ".webp"]) {
      pushIf(path.join(dir, `${name}${ext}`));
      pushIf(path.join(dir, `${romBase}-${name}${ext}`));
      pushIf(path.join(dir, `${romBase}_${name}${ext}`));
    }
  }

  for (const sub of [
    "screenshots",
    "Screenshots",
    "snaps",
    "Snaps",
    "images",
    "Images",
  ]) {
    const subDir = path.join(dir, sub);
    let entries: string[] = [];
    try {
      if (!fs.existsSync(subDir) || !fs.statSync(subDir).isDirectory()) continue;
      entries = fs.readdirSync(subDir);
    } catch {
      continue;
    }
    for (const name of entries.sort()) {
      if (!isImageFile(name)) continue;
      if (looksLikeCoverImage(name, romBase)) continue;
      pushIf(path.join(subDir, name));
    }
  }

  try {
    for (const name of fs.readdirSync(dir).sort()) {
      if (!isImageFile(name)) continue;
      if (looksLikeCoverImage(name, romBase)) continue;
      const key = imageBasenameKey(name);
      const isSnapNamed = SNAP_BASENAMES.some(
        (s) => key === s || key.startsWith(s) || key.endsWith(s),
      );
      if (!isSnapNamed) continue;
      pushIf(path.join(dir, name));
    }
  } catch {
    /* ignore */
  }

  return out.slice(0, limit);
}
