/**
 * Durable client caches for static / slowly-changing blobs.
 * Always key by identity (userId / catalogId / gameId) — never cross-user bleed.
 * Dynamic data (RA progress, presence, chat, earned medals) uses short TTL elsewhere.
 */

import { readTtlJson, writeTtlJson, clearTtlJson } from "./ttlStorage.ts";

/** ~1 year — static game/Store/catalog definitions almost never change. */
export const DURABLE_BLOB_TTL_MS = 365 * 24 * 60 * 60 * 1000;

/** Bust keys when envelope shape changes (not every app release). */
export const STATIC_BLOB_APP_VERSION = "static-v1";

export function durableCacheKey(
  namespace: string,
  ...parts: Array<string | number | null | undefined>
): string {
  const tail = parts
    .map((p) => String(p ?? "").trim().toLowerCase())
    .filter(Boolean)
    .join("|");
  return `vexis.durable.${namespace}${tail ? `.${tail}` : ""}`;
}

export function readDurableJson<T>(
  namespace: string,
  ...parts: Array<string | number | null | undefined>
): T | null {
  return readTtlJson<T>(
    durableCacheKey(namespace, ...parts),
    STATIC_BLOB_APP_VERSION,
  );
}

export function writeDurableJson<T>(
  namespace: string,
  data: T,
  ...parts: Array<string | number | null | undefined>
): void {
  writeTtlJson(durableCacheKey(namespace, ...parts), data, {
    appVersion: STATIC_BLOB_APP_VERSION,
    ttlMs: DURABLE_BLOB_TTL_MS,
  });
}

export function clearDurableJson(
  namespace: string,
  ...parts: Array<string | number | null | undefined>
): void {
  clearTtlJson(durableCacheKey(namespace, ...parts));
}

/** Own-profile first paint — short enough to revalidate via Convex on connect. */
export const OWN_PROFILE_SWR_TTL_MS = 30 * 60 * 1000;
export const OWN_PROFILE_SWR_VERSION = "profile-swr-v1";

export function ownProfileSwrKey(userId: string): string {
  return `vexis.swr.ownProfile.${String(userId).trim()}`;
}

export function ownMedalsSwrKey(userId: string): string {
  return `vexis.swr.ownMedals.${String(userId).trim()}`;
}

export function readOwnProfileSwr<T>(userId: string): T | null {
  const id = String(userId || "").trim();
  if (!id) return null;
  return readTtlJson<T>(ownProfileSwrKey(id), OWN_PROFILE_SWR_VERSION);
}

export function writeOwnProfileSwr<T>(userId: string, data: T): void {
  const id = String(userId || "").trim();
  if (!id) return;
  writeTtlJson(ownProfileSwrKey(id), data, {
    appVersion: OWN_PROFILE_SWR_VERSION,
    ttlMs: OWN_PROFILE_SWR_TTL_MS,
  });
}

export function readOwnMedalsSwr<T>(userId: string): T | null {
  const id = String(userId || "").trim();
  if (!id) return null;
  return readTtlJson<T>(ownMedalsSwrKey(id), OWN_PROFILE_SWR_VERSION);
}

export function writeOwnMedalsSwr<T>(userId: string, data: T): void {
  const id = String(userId || "").trim();
  if (!id) return;
  writeTtlJson(ownMedalsSwrKey(id), data, {
    appVersion: OWN_PROFILE_SWR_VERSION,
    ttlMs: OWN_PROFILE_SWR_TTL_MS,
  });
}
