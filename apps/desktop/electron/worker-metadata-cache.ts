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
const CACHE_VERSION = 3;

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

function readFile(): CacheFile {
  try {
    const raw = fs.readFileSync(cachePath(), "utf8");
    const parsed = JSON.parse(raw) as CacheFile;
    if (!parsed || parsed.version !== CACHE_VERSION || !parsed.entries) {
      return { version: CACHE_VERSION, entries: {} };
    }
    return parsed;
  } catch {
    return { version: CACHE_VERSION, entries: {} };
  }
}

function writeFile(file: CacheFile): void {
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
    fs.writeFileSync(
      cachePath(),
      JSON.stringify({ version: CACHE_VERSION, entries }, null, 0),
      "utf8",
    );
  } catch {
    // Disk full / permissions — ignore.
  }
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
