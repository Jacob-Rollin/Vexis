/**
 * Worker D1 games_library snapshot client.
 * Shelf join / title search — never dual-read Appwrite.
 * Store browse still uses static /store-catalog.json.
 */

import type { GameLibraryEntry } from "../types";

const DEFAULT_WORKER_ORIGIN = "https://vexis.vexisos.workers.dev";

export type GamesLibrarySnapshotEntry = {
  id: string;
  title: string;
  console_system?: string;
  cover_art_url?: string | null;
  ra_game_id?: number | null;
};

export type GamesLibrarySnapshotResponse = {
  ok: boolean;
  source?: string;
  entries?: GamesLibrarySnapshotEntry[];
  syncedAt?: string | null;
  error?: string;
};

const GAMES_TTL_MS = 300_000;
const memByIds = new Map<
  string,
  { at: number; data: GameLibraryEntry[]; inflight?: Promise<GameLibraryEntry[]> }
>();
const memSearch = new Map<
  string,
  { at: number; data: GameLibraryEntry[]; inflight?: Promise<GameLibraryEntry[]> }
>();
let memList:
  | {
      at: number;
      limit: number;
      data: GameLibraryEntry[];
      inflight?: Promise<GameLibraryEntry[]>;
    }
  | undefined;

function readProcessEnv(name: string): string | undefined {
  const proc = (
    globalThis as { process?: { env?: Record<string, string | undefined> } }
  ).process;
  return proc?.env?.[name];
}

function gamesLibraryWorkerOrigin(): string {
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

function gamesLibraryUrl(params: Record<string, string>): string {
  const origin = gamesLibraryWorkerOrigin();
  const qs = new URLSearchParams(params).toString();
  const path = qs ? `/api/games-library?${qs}` : "/api/games-library";
  return origin ? `${origin}${path}` : path;
}

export function snapshotEntryToGame(
  entry: GamesLibrarySnapshotEntry,
): GameLibraryEntry | null {
  const id = String(entry.id || "").trim();
  const title = String(entry.title ?? "").trim();
  if (!id || !title) return null;
  const ra = Number(entry.ra_game_id);
  return {
    id,
    title,
    console_system: String(entry.console_system ?? "").trim(),
    cover_art_url:
      typeof entry.cover_art_url === "string" && entry.cover_art_url.trim()
        ? entry.cover_art_url.trim()
        : null,
    ra_game_id: Number.isFinite(ra) && ra > 0 ? Math.floor(ra) : null,
  };
}

async function fetchGames(
  params: Record<string, string>,
  fetchImpl: typeof fetch = fetch,
): Promise<GameLibraryEntry[] | null> {
  try {
    const res = await fetchImpl(gamesLibraryUrl(params), {
      method: "GET",
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    const body = (await res.json()) as GamesLibrarySnapshotResponse;
    if (!body?.ok || !Array.isArray(body.entries)) return null;
    return body.entries
      .map(snapshotEntryToGame)
      .filter((e): e is GameLibraryEntry => Boolean(e));
  } catch {
    return null;
  }
}

export async function fetchGamesLibraryByIds(
  ids: string[],
  fetchImpl: typeof fetch = fetch,
): Promise<GameLibraryEntry[]> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return [];

  const out: GameLibraryEntry[] = [];
  for (let i = 0; i < unique.length; i += 50) {
    const chunk = unique.slice(i, i + 50);
    const key = chunk.slice().sort().join(",");
    const hit = memByIds.get(key);
    if (hit && !hit.inflight && Date.now() - hit.at < GAMES_TTL_MS) {
      out.push(...hit.data);
      continue;
    }
    if (hit?.inflight) {
      out.push(...(await hit.inflight));
      continue;
    }
    const request = (async () => {
      const rows =
        (await fetchGames({ ids: chunk.join(",") }, fetchImpl)) ?? [];
      memByIds.set(key, { at: Date.now(), data: rows });
      return rows;
    })();
    memByIds.set(key, {
      at: hit?.at ?? 0,
      data: hit?.data ?? [],
      inflight: request,
    });
    out.push(...(await request));
  }
  return out;
}

export async function fetchGamesLibrarySearch(
  title: string,
  limit = 10,
  fetchImpl: typeof fetch = fetch,
): Promise<GameLibraryEntry[]> {
  const q = title.trim();
  if (!q) return [];
  const key = `${q.toLowerCase()}:${limit}`;
  const hit = memSearch.get(key);
  if (hit && !hit.inflight && Date.now() - hit.at < GAMES_TTL_MS) {
    return hit.data;
  }
  if (hit?.inflight) return hit.inflight;

  const request = (async () => {
    const rows =
      (await fetchGames(
        { q, limit: String(Math.min(25, Math.max(1, limit))) },
        fetchImpl,
      )) ?? [];
    memSearch.set(key, { at: Date.now(), data: rows });
    return rows;
  })();
  memSearch.set(key, {
    at: hit?.at ?? 0,
    data: hit?.data ?? [],
    inflight: request,
  });
  return request;
}

export async function fetchGamesLibraryList(
  limit = 50,
  fetchImpl: typeof fetch = fetch,
): Promise<GameLibraryEntry[]> {
  const cap = Math.min(200, Math.max(1, Math.floor(limit) || 50));
  if (
    memList &&
    !memList.inflight &&
    memList.limit >= cap &&
    Date.now() - memList.at < GAMES_TTL_MS
  ) {
    return memList.data.slice(0, cap);
  }
  if (memList?.inflight) {
    const rows = await memList.inflight;
    return rows.slice(0, cap);
  }

  const request = (async () => {
    const rows =
      (await fetchGames({ limit: String(cap) }, fetchImpl)) ?? [];
    memList = { at: Date.now(), limit: cap, data: rows };
    return rows;
  })();
  memList = {
    at: memList?.at ?? 0,
    limit: memList?.limit ?? 0,
    data: memList?.data ?? [],
    inflight: request,
  };
  const rows = await request;
  return rows.slice(0, cap);
}

export function clearGamesLibrarySnapshotCache(): void {
  memByIds.clear();
  memSearch.clear();
  memList = undefined;
}
