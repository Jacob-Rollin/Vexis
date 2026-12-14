import { net } from "electron";
import crypto from "node:crypto";
import fs from "node:fs";
import {
  canonicalizeRaGameId,
  decodeRaVirtualGameId,
  snesHasCopierHeader,
  type RaHashCompatibility,
} from "@retro-gaming/shared/roms/raVirtualGameId";

export { snesHasCopierHeader };

export type RaHashLookup = {
  /** Canonical RA game id for metadata / progress (virtual ids decoded). */
  gameId: number;
  /** Connect raw game id (may be virtual). */
  connectGameId: number;
  compatibility: RaHashCompatibility;
  /** MD5 that produced the Connect hit (whole-file or header-stripped). */
  matchedMd5: string;
};

/**
 * Best-effort RetroAchievements game id from ROM MD5.
 * Uses the unauthenticated `dorequest.php?r=gameid&m=` endpoint.
 * Note: RA hashes are system-specific for some cores (NES header strip, etc.) —
 * whole-file MD5 is a soft match; failures stay quiet.
 *
 * Connect may return a virtual id (realId + 1e9/1.1e9/1.2e9) for known but
 * untested/incompatible hashes — canonicalize to the real set id so Game
 * Medals load (e.g. Killer Instinct USA → 279, not 1100000279).
 *
 * Compatibility is preserved separately so Details can warn for **any** game
 * whose dump hash is untested / incompatible / patch-required (RGU-466;
 * KI Supreme Victory was the dogfood case).
 */
export async function lookupRaGameIdByMd5(
  md5: string | null | undefined,
): Promise<number | null> {
  const hit = await lookupRaHashByMd5(md5);
  return hit?.gameId ?? null;
}

export async function lookupRaHashByMd5(
  md5: string | null | undefined,
): Promise<RaHashLookup | null> {
  const hash = (md5 || "").trim().toLowerCase();
  if (!/^[a-f0-9]{32}$/.test(hash)) return null;
  const connectGameId = await fetchConnectGameId(hash);
  if (connectGameId == null || connectGameId <= 0) return null;
  const decoded = decodeRaVirtualGameId(connectGameId);
  if (decoded.gameId <= 0) return null;
  return {
    gameId: decoded.gameId,
    connectGameId,
    compatibility: decoded.compatibility,
    matchedMd5: hash,
  };
}

/**
 * Resolve RA game + hash compatibility for a library ROM.
 * Tries whole-file MD5 first; for SNES dumps with a 512-byte copier header
 * (size % 1024 === 512), retries with header-stripped MD5 (rcheevos style).
 */
export async function lookupRaHashForRom(opts: {
  md5?: string | null;
  filePath?: string | null;
  extension?: string | null;
  fileSize?: number | null;
}): Promise<RaHashLookup | null> {
  const primary = await lookupRaHashByMd5(opts.md5);
  if (primary) return primary;

  const filePath = (opts.filePath || "").trim();
  const ext = (opts.extension || "").replace(/^\./, "").toLowerCase();
  const size =
    typeof opts.fileSize === "number" && Number.isFinite(opts.fileSize)
      ? Math.floor(opts.fileSize)
      : 0;
  if (!filePath || !isSnesRomExt(ext) || !snesHasCopierHeader(size)) {
    return null;
  }
  const stripped = md5SkippingPrefix(filePath, 512);
  if (!stripped || stripped === (opts.md5 || "").trim().toLowerCase()) {
    return null;
  }
  return lookupRaHashByMd5(stripped);
}

function isSnesRomExt(ext: string): boolean {
  return ext === "sfc" || ext === "smc" || ext === "swc" || ext === "fig";
}

function md5SkippingPrefix(filePath: string, skip: number): string | null {
  try {
    const fd = fs.openSync(filePath, "r");
    try {
      const hash = crypto.createHash("md5");
      const buf = Buffer.alloc(1024 * 1024);
      let offset = Math.max(0, Math.floor(skip));
      let bytes = 0;
      while ((bytes = fs.readSync(fd, buf, 0, buf.length, offset)) > 0) {
        hash.update(buf.subarray(0, bytes));
        offset += bytes;
      }
      return hash.digest("hex");
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return null;
  }
}

async function fetchConnectGameId(md5: string): Promise<number | null> {
  try {
    const url = `https://retroachievements.org/dorequest.php?r=gameid&m=${encodeURIComponent(md5)}`;
    const res = await net.fetch(url, {
      headers: {
        // RA rejects bare/empty clients; identify as a personal desktop tool.
        "User-Agent": "Vexis/1.0 (desktop; personal-library)",
        Accept: "application/json",
      },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      Success?: boolean;
      GameID?: number | string;
    };
    if (!data?.Success) return null;
    const id = Math.floor(Number(data.GameID));
    return Number.isFinite(id) && id > 0 ? id : null;
  } catch {
    return null;
  }
}

/** Re-export for callers that only need the canonical id. */
export { canonicalizeRaGameId };
