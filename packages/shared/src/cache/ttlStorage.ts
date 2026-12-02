/**
 * Tiny TTL helpers for browser / Electron renderer localStorage.
 * Safe no-ops when storage is unavailable (SSR, locked-down contexts).
 */

export type TtlEnvelope<T> = {
  v: number;
  /** App / catalog version that wrote this entry — mismatch busts cache. */
  appVersion: string;
  /** Epoch ms when the entry expires. */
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

export function readTtlJson<T>(
  key: string,
  appVersion: string,
): T | null {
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

export function writeTtlJson<T>(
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

export function clearTtlJson(key: string): void {
  const store = storage();
  if (!store) return;
  try {
    store.removeItem(key);
  } catch {
    // ignore
  }
}
