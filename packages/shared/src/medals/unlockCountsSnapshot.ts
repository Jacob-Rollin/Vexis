/**
 * Worker D1 medal unlock-count aggregates (public rarity chrome).
 * Never dual-reads Appwrite; personal ownership stays listUserMedals.
 */

const DEFAULT_WORKER_ORIGIN = "https://vexis.vexisos.workers.dev";

export type UnlockCountSnapshotEntry = {
  medal_id: string;
  unlock_count: number;
};

export type UnlockCountSnapshotResponse = {
  ok: boolean;
  source?: string;
  entries?: UnlockCountSnapshotEntry[];
  syncedAt?: string | null;
  error?: string;
};

const UNLOCK_COUNTS_TTL_MS = 120_000;
let mem:
  | {
      at: number;
      data: Map<string, number>;
      inflight?: Promise<Map<string, number>>;
    }
  | undefined;

function readProcessEnv(name: string): string | undefined {
  const proc = (
    globalThis as { process?: { env?: Record<string, string | undefined> } }
  ).process;
  return proc?.env?.[name];
}

function unlockCountsWorkerOrigin(): string {
  const fromEnv =
    readProcessEnv("NEXT_PUBLIC_VEXIS_WORKER_ORIGIN")?.trim() ||
    readProcessEnv("VEXIS_METADATA_WORKER_ORIGIN")?.trim() ||
    readProcessEnv("VEXIS_WORKER_ORIGIN")?.trim() ||
    "";
  if (fromEnv) return fromEnv.replace(/\/$/, "");

  if (typeof globalThis !== "undefined") {
    const loc = (globalThis as { location?: { origin?: string } }).location;
    if (loc?.origin && /workers\.dev$/i.test(new URL(loc.origin).host)) {
      return "";
    }
  }

  return DEFAULT_WORKER_ORIGIN;
}

export function medalUnlockCountsSnapshotUrl(): string {
  const origin = unlockCountsWorkerOrigin();
  const path = "/api/medal-unlock-counts";
  return origin ? `${origin}${path}` : path;
}

/**
 * Fetch anonymized medal_id → unlock_count map. Cold → empty Map
 * (no Appwrite fallback).
 */
export async function fetchMedalUnlockCounts(
  fetchImpl: typeof fetch = fetch,
): Promise<Map<string, number>> {
  if (mem && !mem.inflight && Date.now() - mem.at < UNLOCK_COUNTS_TTL_MS) {
    return mem.data;
  }
  if (mem?.inflight) return mem.inflight;

  const request = (async () => {
    try {
      const res = await fetchImpl(medalUnlockCountsSnapshotUrl(), {
        method: "GET",
        headers: { Accept: "application/json" },
      });
      if (!res.ok) {
        const empty = new Map<string, number>();
        mem = { at: Date.now(), data: empty };
        return empty;
      }
      const body = (await res.json()) as UnlockCountSnapshotResponse;
      const map = new Map<string, number>();
      if (body?.ok && Array.isArray(body.entries)) {
        for (const e of body.entries) {
          const id = String(e.medal_id || "").trim();
          if (!id) continue;
          map.set(id, Math.max(0, Math.floor(Number(e.unlock_count ?? 0))));
        }
      }
      mem = { at: Date.now(), data: map };
      return map;
    } catch {
      const empty = new Map<string, number>();
      mem = { at: Date.now(), data: empty };
      return empty;
    }
  })();

  mem = {
    at: mem?.at ?? 0,
    data: mem?.data ?? new Map(),
    inflight: request,
  };
  return request;
}

export function clearMedalUnlockCountsCache(): void {
  mem = undefined;
}
