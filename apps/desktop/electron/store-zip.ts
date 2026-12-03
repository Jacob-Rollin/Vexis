/**
 * Pure ZIP / URL helpers for Phase 1 Store installs (no Electron imports).
 */

import { inflateRawSync } from "node:zlib";
import path from "node:path";

const ROM_EXTS = new Set([
  ".nes",
  ".fds",
  ".unf",
  ".gb",
  ".gbc",
  ".gba",
  ".smc",
  ".sfc",
  ".md",
  ".gen",
]);

/** Hosts we will fetch Phase 1 binaries from — never ROM dump sites. */
export const ALLOWED_STORE_DOWNLOAD_HOSTS = new Set([
  "github.com",
  "objects.githubusercontent.com",
  "raw.githubusercontent.com",
  "release-assets.githubusercontent.com",
  "apotrisstorage.blob.core.windows.net",
  "shiru.untergrund.net",
]);

export function isAllowedStoreDownloadUrl(urlStr: string): boolean {
  try {
    const u = new URL(urlStr);
    if (u.protocol !== "https:") return false;
    return ALLOWED_STORE_DOWNLOAD_HOSTS.has(u.hostname.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Minimal ZIP extractor — find one ROM by preferred path/basename.
 * Supports STORE + DEFLATE (same constraints as core-download).
 */
export function extractRomFromZip(
  zipBuf: Buffer,
  preferredPath: string | null | undefined,
  preferredBasename: string,
): { data: Buffer; entryName: string } {
  const preferNorm = (preferredPath || "")
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .toLowerCase();
  const preferBase = preferredBasename.toLowerCase();

  type Hit = { data: Buffer; entryName: string; score: number };
  const hits: Hit[] = [];

  const SIG = 0x04034b50;
  let offset = 0;
  while (offset + 30 <= zipBuf.length) {
    const sig = zipBuf.readUInt32LE(offset);
    if (sig !== SIG) break;

    const method = zipBuf.readUInt16LE(offset + 8);
    const flags = zipBuf.readUInt16LE(offset + 6);
    if (flags & 0x08) {
      throw new Error("ZIP data descriptor not supported for store extract.");
    }
    const compSize = zipBuf.readUInt32LE(offset + 18);
    const nameLen = zipBuf.readUInt16LE(offset + 26);
    const extraLen = zipBuf.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const name = zipBuf
      .subarray(nameStart, nameStart + nameLen)
      .toString("utf8")
      .replace(/\\/g, "/");
    const dataStart = nameStart + nameLen + extraLen;
    const dataEnd = dataStart + compSize;
    if (dataEnd > zipBuf.length) {
      throw new Error("Truncated store ZIP.");
    }
    offset = dataEnd;

    if (name.endsWith("/")) continue;
    const base = path.posix.basename(name);
    if (!base || base.includes("..") || path.isAbsolute(base)) continue;
    const ext = path.extname(base).toLowerCase();
    if (!ROM_EXTS.has(ext)) continue;
    // Skip nested tool / patch ROMs (e.g. Apotris tools/*.gba).
    if (/(^|\/)(tools|patches|src|source)\//i.test(name) && preferNorm) {
      const norm = name.replace(/^\/+/, "").toLowerCase();
      if (norm !== preferNorm && path.posix.basename(norm) !== preferBase) {
        continue;
      }
    }

    const compressed = zipBuf.subarray(dataStart, dataEnd);
    let raw: Buffer;
    if (method === 0) {
      raw = Buffer.from(compressed);
    } else if (method === 8) {
      raw = inflateRawSync(compressed);
    } else {
      throw new Error(`Unsupported ZIP method ${method} for store ROM.`);
    }

    const norm = name.replace(/^\/+/, "").toLowerCase();
    let score = 1;
    if (preferNorm && norm === preferNorm) score = 100;
    else if (base.toLowerCase() === preferBase) score = 80;
    else if (preferNorm && norm.endsWith("/" + preferBase)) score = 70;
    hits.push({ data: raw, entryName: name, score });
  }

  if (hits.length === 0) {
    throw new Error(`ROM ${preferredBasename} not found in ZIP.`);
  }
  hits.sort((a, b) => b.score - a.score);
  return { data: hits[0]!.data, entryName: hits[0]!.entryName };
}
