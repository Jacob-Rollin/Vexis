import { app } from "electron";
import fs from "node:fs";
import path from "node:path";
import type {
  GameMetadataRequest,
  GameMetadataResponse,
} from "@retro-gaming/shared/roms/gameMetadata";
import { isUsefulWorkerMetadata } from "./worker-metadata-useful";

export { isUsefulWorkerMetadata } from "./worker-metadata-useful";

/**
 * Static game metadata (title, cover, genre, screenshots, raGameId, …) does not
 * change once scraped. Keep durable on disk; RA unlock progress is cached
 * separately with a short client TTL + Worker 15m edge cache.
 *
 * Never persist thin/empty Worker payloads — a 365d empty hit left covers and
 * “Matching RA game…” stuck after a soft network miss.
 */
const TTL_MS = 365 * 24 * 60 * 60 * 1000;
/** v4: invalidate wrong-console series covers (PS2 sequels → PS1 base art). */
const CACHE_VERSION = 4;

type CacheEntry = {
  expiresAt: number;
  data: GameMetadataResponse;
  coverUrl: string | null;
  bannerUrl: string | null;
};

type CacheFile = {
  version: number;
  entries: Record<string, CacheEntry>;
};

function cachePath(): string {
  return path.join(app.getPath("userData"), "metadata", "worker-cache.json");
}

/** In-memory shelf — scrape storms were re-reading/rewriting the whole JSON
 *  per enrich (O(cache size) × N games on Electron main). */
let memoryCache: CacheFile | null = null;
let diskWriteTimer: ReturnType<typeof setTimeout> | null = null;

function readFile(): CacheFile {
  if (memoryCache) return memoryCache;
  try {
    const raw = fs.readFileSync(cachePath(), "utf8");
    const parsed = JSON.parse(raw) as CacheFile;
    if (!parsed || parsed.version !== CACHE_VERSION || !parsed.entries) {
      memoryCache = { version: CACHE_VERSION, entries: {} };
      return memoryCache;
    }
    memoryCache = parsed;
    return memoryCache;
  } catch {
    memoryCache = { version: CACHE_VERSION, entries: {} };
    return memoryCache;
  }
}

function flushDisk(file: CacheFile): void {
  try {
    const dir = path.dirname(cachePath());
    fs.mkdirSync(dir, { recursive: true });
    // Prune expired while writing so the file stays bounded.
    const now = Date.now();
    const entries: Record<string, CacheEntry> = {};
    for (const [k, v] of Object.entries(file.entries)) {
      if (v && typeof v.expiresAt === "number" && v.expiresAt > now) {
        entries[k] = v;
      }
    }
    const pruned: CacheFile = { version: CACHE_VERSION, entries };
    memoryCache = pruned;
    fs.writeFileSync(
      cachePath(),
      JSON.stringify(pruned, null, 0),
      "utf8",
    );
  } catch {
    // Disk full / permissions — ignore.
  }
}

function writeFile(file: CacheFile): void {
  memoryCache = file;
  // Coalesce disk writes during enrich storms (many titles in a row).
  if (diskWriteTimer) clearTimeout(diskWriteTimer);
  diskWriteTimer = setTimeout(() => {
    diskWriteTimer = null;
    if (memoryCache) flushDisk(memoryCache);
  }, 400);
}

export function workerMetadataCacheKey(params: GameMetadataRequest): string {
  const parts = [
    (params.title || "").trim().toLowerCase(),
    (params.system || "").trim().toLowerCase(),
    (params.extension || "").trim().toLowerCase(),
    (params.md5 || "").trim().toLowerCase(),
    (params.crc32 || "").trim().toLowerCase(),
    params.raGameId != null ? String(params.raGameId) : "",
  ];
  return parts.join("|");
}

export function readWorkerMetadataCache(
  params: GameMetadataRequest,
): GameMetadataResponse | null {
  const key = workerMetadataCacheKey(params);
  const file = readFile();
  const hit = file.entries[key];
  if (!hit || hit.expiresAt <= Date.now()) return null;
  if (!isUsefulWorkerMetadata(hit.data)) return null;
  return hit.data;
}

export function writeWorkerMetadataCache(
  params: GameMetadataRequest,
  data: GameMetadataResponse,
): void {
  if (!data || typeof data !== "object") return;
  // Skip empty soft-fail bodies so the next scrape can hit the network again.
  if (!isUsefulWorkerMetadata(data)) return;
  const key = workerMetadataCacheKey(params);
  const file = readFile();
  file.entries[key] = {
    expiresAt: Date.now() + TTL_MS,
    data,
    coverUrl: data.coverUrl ?? null,
    bannerUrl: data.bannerUrl ?? null,
  };
  writeFile(file);
}
