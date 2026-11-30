import { app, net, protocol } from "electron";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

/** CRC32 (No-Intro / libretro DAT friendly). */
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(buf: Buffer): string {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]!) & 0xff]! ^ (crc >>> 8);
  }
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, "0");
}

/** Hash ROM contents (CRC32 + SHA-1). Large files stream in chunks. */
export function hashRomFile(filePath: string): {
  crc32: string;
  sha1: string;
} {
  const sha1 = crypto.createHash("sha1");
  let crc = 0xffffffff;
  const fd = fs.openSync(filePath, "r");
  try {
    const buf = Buffer.alloc(1024 * 1024);
    let bytes = 0;
    while ((bytes = fs.readSync(fd, buf, 0, buf.length, null)) > 0) {
      const slice = buf.subarray(0, bytes);
      sha1.update(slice);
      for (let i = 0; i < bytes; i++) {
        crc = CRC_TABLE[(crc ^ slice[i]!) & 0xff]! ^ (crc >>> 8);
      }
    }
  } finally {
    fs.closeSync(fd);
  }
  return {
    crc32: ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, "0"),
    sha1: sha1.digest("hex"),
  };
}

function coversRoot(): string {
  return path.join(app.getPath("userData"), "covers");
}

export function coverFileForGame(gameId: string): string | null {
  const dir = coversRoot();
  if (!fs.existsSync(dir)) return null;
  const match = fs
    .readdirSync(dir)
    .find((name) => name === gameId || name.startsWith(`${gameId}.`));
  return match ? path.join(dir, match) : null;
}

/** Copy a user-picked image into the local covers cache. */
export function storeCoverImage(
  gameId: string,
  sourcePath: string,
): { coverArtUrl: string; filePath: string } {
  const ext = path.extname(sourcePath).toLowerCase() || ".png";
  const safeExt = [".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp"].includes(
    ext,
  )
    ? ext === ".jpeg"
      ? ".jpg"
      : ext
    : ".png";
  fs.mkdirSync(coversRoot(), { recursive: true });
  // Clear prior covers for this game.
  for (const name of fs.readdirSync(coversRoot())) {
    if (name === gameId || name.startsWith(`${gameId}.`)) {
      try {
        fs.unlinkSync(path.join(coversRoot(), name));
      } catch {
        // ignore
      }
    }
  }
  const dest = path.join(coversRoot(), `${gameId}${safeExt}`);
  fs.copyFileSync(sourcePath, dest);
  return {
    coverArtUrl: `vexis-art://local/${gameId}`,
    filePath: dest,
  };
}

const SIDECAR_NAMES = (base: string) => [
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

/** Look for cover art beside the ROM (same folder). */
export function findSidecarCover(romPath: string): string | null {
  const dir = path.dirname(romPath);
  const base = path.basename(romPath, path.extname(romPath));
  for (const name of SIDECAR_NAMES(base)) {
    const full = path.join(dir, name);
    if (fs.existsSync(full)) return full;
  }
  return null;
}

/** Libretro thumbnail system folder names (Named_Boxarts). */
const LIBRETRO_SYSTEM: Record<string, string> = {
  ".nes": "Nintendo - Nintendo Entertainment System",
  ".fds": "Nintendo - Nintendo Entertainment System",
  ".smc": "Nintendo - Super Nintendo Entertainment System",
  ".sfc": "Nintendo - Super Nintendo Entertainment System",
  ".n64": "Nintendo - Nintendo 64",
  ".z64": "Nintendo - Nintendo 64",
  ".v64": "Nintendo - Nintendo 64",
  ".gb": "Nintendo - Game Boy",
  ".gbc": "Nintendo - Game Boy Color",
  ".gba": "Nintendo - Game Boy Advance",
  ".nds": "Nintendo - Nintendo DS",
  ".dsi": "Nintendo - Nintendo DS",
  ".md": "Sega - Mega Drive - Genesis",
  ".gen": "Sega - Mega Drive - Genesis",
  ".smd": "Sega - Mega Drive - Genesis",
  ".sms": "Sega - Master System - Mark III",
  ".gg": "Sega - Game Gear",
};

function sanitizeLibretroName(title: string): string {
  // Libretro Named_* uses the DAT name; filenames often already match closely.
  return title
    .replace(/[_\.]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Best-effort Named_Boxarts fetch. Only returns a URL when HEAD succeeds —
 * still filename-based, so prefer sidecar / manual cover / Appwrite when unsure.
 */
export async function tryLibretroBoxartUrl(
  title: string,
  extension: string,
): Promise<string | null> {
  const system = LIBRETRO_SYSTEM[extension.toLowerCase()];
  if (!system) return null;
  const name = sanitizeLibretroName(title);
  if (!name || name.length < 2) return null;
  const url = `https://thumbnails.libretro.com/${encodeURIComponent(system)}/Named_Boxarts/${encodeURIComponent(name)}.png`;
  try {
    const res = await net.fetch(url, { method: "HEAD" });
    if (res.ok) return url;
  } catch {
    // Offline / blocked egress — ignore.
  }
  return null;
}

/**
 * Download a remote cover into the local cache (personal library display only).
 */
export async function cacheRemoteCover(
  gameId: string,
  url: string,
): Promise<string | null> {
  try {
    const res = await net.fetch(url);
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    fs.mkdirSync(coversRoot(), { recursive: true });
    const dest = path.join(coversRoot(), `${gameId}.png`);
    fs.writeFileSync(dest, buf);
    return `vexis-art://local/${gameId}`;
  } catch {
    return null;
  }
}

/** Must run before app.ready. */
export function registerCoverArtScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: "vexis-art",
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        bypassCSP: true,
        stream: true,
      },
    },
  ]);
}

/** Handle vexis-art://local/<gameId> after app.ready. */
export function installCoverArtProtocol(): void {
  protocol.handle("vexis-art", (request) => {
    try {
      const u = new URL(request.url);
      const gameId = decodeURIComponent(
        u.pathname.replace(/^\//, "") || u.hostname,
      );
      if (!gameId || gameId === "local") {
        // vexis-art://local/ID → host local, path /ID
        const id =
          u.hostname === "local"
            ? decodeURIComponent(u.pathname.replace(/^\//, ""))
            : gameId;
        const file = coverFileForGame(id);
        if (!file) {
          return new Response("Not found", { status: 404 });
        }
        return net.fetch(pathToFileURL(file).href);
      }
      const file = coverFileForGame(gameId);
      if (!file) {
        return new Response("Not found", { status: 404 });
      }
      return net.fetch(pathToFileURL(file).href);
    } catch {
      return new Response("Bad request", { status: 400 });
    }
  });
}
