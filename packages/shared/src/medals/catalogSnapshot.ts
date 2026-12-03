/**
 * Worker D1 medals_catalog snapshot client.
 * Prefer this over Appwrite listDocuments when the edge copy is warm.
 */

import type { MedalCatalogEntry, MedalTier, MedalUnlockType } from "../types";

/**
 * Keep in sync with `leaderboardSnapshot.ts` / `roms/raProgress.ts` default
 * Worker origin — inlined so node:test can import this module without ESM hops.
 */
const DEFAULT_WORKER_ORIGIN = "https://vexis.vexisos.workers.dev";

export type CatalogSnapshotEntry = {
  id: string;
  unlock_type?: string;
  game_id?: string | null;
  title?: string;
  description?: string;
  tier?: string;
  vx_value?: number;
  icon_name?: string;
  is_secret?: boolean;
};

export type CatalogSnapshotResponse = {
  ok: boolean;
  source?: string;
  entries?: CatalogSnapshotEntry[];
  syncedAt?: string | null;
  error?: string;
};

function readProcessEnv(name: string): string | undefined {
  const proc = (
    globalThis as { process?: { env?: Record<string, string | undefined> } }
  ).process;
  return proc?.env?.[name];
}

function catalogWorkerOrigin(): string {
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

export function medalsCatalogSnapshotUrl(): string {
  const origin = catalogWorkerOrigin();
  const path = "/api/medals-catalog";
  return origin ? `${origin}${path}` : path;
}

export function snapshotEntryToCatalog(
  entry: CatalogSnapshotEntry,
): MedalCatalogEntry | null {
  const id = String(entry.id || "").trim();
  const title = String(entry.title ?? "").trim();
  if (!id || !title) return null;
  const unlock_type: MedalUnlockType =
    entry.unlock_type === "game" ? "game" : "system";
  const tier = (entry.tier as MedalTier) || "standard";
  return {
    id,
    unlock_type,
    game_id:
      typeof entry.game_id === "string" && entry.game_id.trim()
        ? entry.game_id.trim()
        : null,
    title,
    description: String(entry.description ?? ""),
    tier,
    vx_value: Math.max(0, Math.floor(Number(entry.vx_value ?? 0))),
    icon_name: String(entry.icon_name || "medal"),
    is_secret: Boolean(entry.is_secret),
  };
}

/**
 * Fetch D1 catalog from Worker. Returns null on miss/error so callers
 * can fall back to Appwrite `listDocuments` / seed.
 */
export async function fetchMedalsCatalogSnapshot(
  fetchImpl: typeof fetch = fetch,
): Promise<MedalCatalogEntry[] | null> {
  try {
    const res = await fetchImpl(medalsCatalogSnapshotUrl(), {
      method: "GET",
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    const body = (await res.json()) as CatalogSnapshotResponse;
    if (!body?.ok || !Array.isArray(body.entries) || body.entries.length === 0) {
      return null;
    }
    return body.entries
      .map(snapshotEntryToCatalog)
      .filter((e): e is MedalCatalogEntry => Boolean(e));
  } catch {
    return null;
  }
}
