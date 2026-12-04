/**
 * Durable client caches for static / slowly-changing blobs.
 * Always key by identity (userId / catalogId / gameId) — never cross-user bleed.
 * Dynamic data (RA progress, presence, chat, earned medals) uses short TTL elsewhere.
 *
 * Uses localStorage via inlined helpers (no relative .ts imports) so `tsc` and
 * Node strip-types tests both work.
 */

export type TtlEnvelope<T> = {
  v: number;
  appVersion: string;
  expiresAt: number;
  data: T;
};

function storage(): Storage | null {
  try {
    const g = globalThis as { localStorage?: Storage };
    if (!g.localStorage) return null;
    return g.localStorage;
  } catch {
    return null;
  }
}

function readTtlJsonLocal<T>(key: string, appVersion: string): T | null {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TtlEnvelope<T>;
    if (!parsed || typeof parsed !== "object") return null;
    if (parsed.appVersion !== appVersion) return null;
    if (typeof parsed.expiresAt !== "number" || Date.now() >= parsed.expiresAt) {
      store.removeItem(key);
      return null;
    }
    return parsed.data ?? null;
  } catch {
    return null;
  }
}

function writeTtlJsonLocal<T>(
  key: string,
  data: T,
  opts: { appVersion: string; ttlMs: number; envelopeVersion?: number },
): void {
  const store = storage();
  if (!store) return;
  try {
    const envelope: TtlEnvelope<T> = {
      v: opts.envelopeVersion ?? 1,
      appVersion: opts.appVersion,
      expiresAt: Date.now() + Math.max(0, opts.ttlMs),
      data,
    };
    store.setItem(key, JSON.stringify(envelope));
  } catch {
    // Quota / private mode — ignore.
  }
}

function clearTtlJsonLocal(key: string): void {
  const store = storage();
  if (!store) return;
  try {
    store.removeItem(key);
  } catch {
    // ignore
  }
}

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
  return readTtlJsonLocal<T>(
    durableCacheKey(namespace, ...parts),
    STATIC_BLOB_APP_VERSION,
  );
}

export function writeDurableJson<T>(
  namespace: string,
  data: T,
  ...parts: Array<string | number | null | undefined>
): void {
  writeTtlJsonLocal(durableCacheKey(namespace, ...parts), data, {
    appVersion: STATIC_BLOB_APP_VERSION,
    ttlMs: DURABLE_BLOB_TTL_MS,
  });
}

export function clearDurableJson(
  namespace: string,
  ...parts: Array<string | number | null | undefined>
): void {
  clearTtlJsonLocal(durableCacheKey(namespace, ...parts));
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
  return readTtlJsonLocal<T>(ownProfileSwrKey(id), OWN_PROFILE_SWR_VERSION);
}

export function writeOwnProfileSwr<T>(userId: string, data: T): void {
  const id = String(userId || "").trim();
  if (!id) return;
  writeTtlJsonLocal(ownProfileSwrKey(id), data, {
    appVersion: OWN_PROFILE_SWR_VERSION,
    ttlMs: OWN_PROFILE_SWR_TTL_MS,
  });
}

export function readOwnMedalsSwr<T>(userId: string): T | null {
  const id = String(userId || "").trim();
  if (!id) return null;
  return readTtlJsonLocal<T>(ownMedalsSwrKey(id), OWN_PROFILE_SWR_VERSION);
}

export function writeOwnMedalsSwr<T>(userId: string, data: T): void {
  const id = String(userId || "").trim();
  if (!id) return;
  writeTtlJsonLocal(ownMedalsSwrKey(id), data, {
    appVersion: OWN_PROFILE_SWR_VERSION,
    ttlMs: OWN_PROFILE_SWR_TTL_MS,
  });
}
