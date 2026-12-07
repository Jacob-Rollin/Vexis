import type { MedalCatalogEntry } from "../types";
import { DURABLE_BLOB_TTL_MS } from "../cache/staticBlobCache";
import { clearTtlJson, readTtlJson, writeTtlJson } from "../cache/ttlStorage";

/** Bust local catalog when this string changes (app / seed revision). */
export const MEDALS_CATALOG_CACHE_VERSION = "0.2.72" as const;

const STORAGE_KEY = "vexis.medals.catalog.v1"; // pragma: allowlist secret
/** Align with Worker static catalog + durable medalCatalog path (~365d). */
const TTL_MS = DURABLE_BLOB_TTL_MS;

/** In-memory share across components in the same JS realm. */
let memory: { appVersion: string; expiresAt: number; data: MedalCatalogEntry[] } | null =
  null;

export function readCachedMedalsCatalog(
  appVersion: string = MEDALS_CATALOG_CACHE_VERSION,
): MedalCatalogEntry[] | null {
  if (
    memory &&
    memory.appVersion === appVersion &&
    Date.now() <= memory.expiresAt
  ) {
    return memory.data;
  }
  const fromDisk = readTtlJson<MedalCatalogEntry[]>(STORAGE_KEY, appVersion);
  if (fromDisk?.length) {
    memory = {
      appVersion,
      expiresAt: Date.now() + TTL_MS,
      data: fromDisk,
    };
    return fromDisk;
  }
  return null;
}

export function writeCachedMedalsCatalog(
  catalog: MedalCatalogEntry[],
  appVersion: string = MEDALS_CATALOG_CACHE_VERSION,
): void {
  if (!catalog.length) return;
  memory = {
    appVersion,
    expiresAt: Date.now() + TTL_MS,
    data: catalog,
  };
  writeTtlJson(STORAGE_KEY, catalog, { appVersion, ttlMs: TTL_MS });
}

export function clearCachedMedalsCatalog(): void {
  memory = null;
  clearTtlJson(STORAGE_KEY);
}
