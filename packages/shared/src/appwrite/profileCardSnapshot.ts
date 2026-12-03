/**
 * Worker D1 profile_card snapshot client.
 * Public card / search / friends hydrate — never dual-read Appwrite.
 * Live In Game presence still comes from Appwrite Realtime patches.
 */

import type { Profile, ProfileStatus } from "../types";

/** Keep http(s) only — peers cannot load vexis-art:// / file:// washes. */
function publicSignatureCover(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const p = raw.trim();
  if (!p) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(p) && !/^https?:/i.test(p)) return null;
  if (!/^https?:\/\//i.test(p)) return null;
  return p.slice(0, 2048);
}

const DEFAULT_WORKER_ORIGIN = "https://vexis.vexisos.workers.dev";

export type ProfileCardSnapshotEntry = {
  user_id: string;
  username: string;
  display_name?: string | null;
  avatar_url?: string | null;
  bio?: string | null;
  status?: string | null;
  current_game_title?: string | null;
  current_console?: string | null;
  ra_username?: string | null;
  vx_score?: number;
  sync_level?: number;
  pinned_medals?: string[] | string | null;
  banner_theme?: string | null;
  favorite_system?: string | null;
  is_founder?: boolean | number | null;
  avatar_frame?: string | null;
  play_streak_days?: number | null;
  last_active_date?: string | null;
  signature_game_title?: string | null;
  signature_game_cover?: string | null;
};

export type ProfileCardSnapshotResponse = {
  ok: boolean;
  source?: string;
  entries?: ProfileCardSnapshotEntry[];
  syncedAt?: string | null;
  error?: string;
};

const PROFILE_CARD_TTL_MS = 60_000;
const memByIds = new Map<
  string,
  { at: number; data: Profile[]; inflight?: Promise<Profile[]> }
>();
const memByUsername = new Map<
  string,
  { at: number; data: Profile | null; inflight?: Promise<Profile | null> }
>();
const memSearch = new Map<
  string,
  { at: number; data: Profile[]; inflight?: Promise<Profile[]> }
>();

function readProcessEnv(name: string): string | undefined {
  const proc = (
    globalThis as { process?: { env?: Record<string, string | undefined> } }
  ).process;
  return proc?.env?.[name];
}

export function profileCardsWorkerOrigin(): string {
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

function profileCardsUrl(params: Record<string, string>): string {
  const origin = profileCardsWorkerOrigin();
  const qs = new URLSearchParams(params).toString();
  const path = `/api/profile-cards?${qs}`;
  return origin ? `${origin}${path}` : path;
}

function parsePinned(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw
      .map((id) => (typeof id === "string" ? id.trim() : ""))
      .filter(Boolean)
      .slice(0, 3);
  }
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        return parsed
          .map((id) => (typeof id === "string" ? id.trim() : ""))
          .filter(Boolean)
          .slice(0, 3);
      }
    } catch {
      // ignore
    }
  }
  return [];
}

function normalizeStatus(raw: unknown): ProfileStatus {
  if (raw === "online" || raw === "in_game") return raw;
  return "offline";
}

export function snapshotEntryToProfile(entry: ProfileCardSnapshotEntry): Profile {
  const userId = String(entry.user_id || "").trim();
  const rawAvatar =
    typeof entry.avatar_url === "string" && entry.avatar_url.trim()
      ? entry.avatar_url.trim()
      : null;
  return {
    id: userId,
    user_id: userId,
    username: String(entry.username ?? ""),
    display_name:
      typeof entry.display_name === "string" && entry.display_name.trim()
        ? entry.display_name.trim()
        : null,
    // Keep raw Storage / pool paths — VexisAvatar / resolveAvatarSrc heal on render.
    avatar_url: rawAvatar,
    bio:
      typeof entry.bio === "string" && entry.bio.trim()
        ? entry.bio.trim()
        : null,
    status: normalizeStatus(entry.status),
    current_game_title:
      typeof entry.current_game_title === "string" &&
      entry.current_game_title.trim()
        ? entry.current_game_title.trim()
        : null,
    current_console:
      typeof entry.current_console === "string" && entry.current_console.trim()
        ? entry.current_console.trim()
        : null,
    ra_username:
      typeof entry.ra_username === "string" && entry.ra_username.trim()
        ? entry.ra_username.trim()
        : null,
    is_pro: false,
    vx_score: Math.max(0, Math.floor(Number(entry.vx_score ?? 0))),
    sync_level: Math.max(1, Math.floor(Number(entry.sync_level ?? 1))),
    pinned_medals: parsePinned(entry.pinned_medals),
    banner_theme:
      typeof entry.banner_theme === "string" && entry.banner_theme.trim()
        ? entry.banner_theme.trim()
        : "indigo-horizon",
    favorite_system:
      typeof entry.favorite_system === "string" && entry.favorite_system.trim()
        ? entry.favorite_system.trim()
        : null,
    is_founder: Boolean(entry.is_founder),
    avatar_frame:
      typeof entry.avatar_frame === "string" && entry.avatar_frame.trim()
        ? entry.avatar_frame.trim()
        : null,
    play_streak_days: Math.max(
      0,
      Math.floor(Number(entry.play_streak_days ?? 0)),
    ),
    last_active_date:
      typeof entry.last_active_date === "string" &&
      entry.last_active_date.trim()
        ? entry.last_active_date.trim()
        : null,
    signature_game_title:
      typeof entry.signature_game_title === "string" &&
      entry.signature_game_title.trim()
        ? entry.signature_game_title.trim()
        : null,
    signature_game_cover: publicSignatureCover(entry.signature_game_cover),
  };
}

async function fetchProfileCards(
  params: Record<string, string>,
  fetchImpl: typeof fetch = fetch,
): Promise<Profile[] | null> {
  try {
    const res = await fetchImpl(profileCardsUrl(params), {
      method: "GET",
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    const body = (await res.json()) as ProfileCardSnapshotResponse;
    if (!body?.ok || !Array.isArray(body.entries)) return null;
    return body.entries
      .map(snapshotEntryToProfile)
      .filter((p) => p.user_id && p.username);
  } catch {
    return null;
  }
}

/** Batch public cards by user id. Cold / miss → [] (no Appwrite fallback). */
export async function fetchProfileCardsByIds(
  userIds: string[],
  fetchImpl: typeof fetch = fetch,
): Promise<Profile[]> {
  const unique = [...new Set(userIds.filter(Boolean))];
  if (unique.length === 0) return [];

  const out: Profile[] = [];

  for (let i = 0; i < unique.length; i += 50) {
    const chunk = unique.slice(i, i + 50);
    const key = chunk.slice().sort().join(",");
    const hit = memByIds.get(key);
    if (hit && !hit.inflight && Date.now() - hit.at < PROFILE_CARD_TTL_MS) {
      out.push(...hit.data);
      continue;
    }
    if (hit?.inflight) {
      out.push(...(await hit.inflight));
      continue;
    }

    const request = (async () => {
      const rows =
        (await fetchProfileCards({ ids: chunk.join(",") }, fetchImpl)) ?? [];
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

  const seen = new Set<string>();
  return out.filter((p) => {
    if (seen.has(p.user_id) || seen.has(p.id)) return false;
    seen.add(p.user_id);
    seen.add(p.id);
    return true;
  });
}

export async function fetchProfileCardByUsername(
  username: string,
  fetchImpl: typeof fetch = fetch,
): Promise<Profile | null> {
  const handle = username.trim();
  if (!handle) return null;
  const key = handle.toLowerCase();
  const hit = memByUsername.get(key);
  if (hit && !hit.inflight && Date.now() - hit.at < PROFILE_CARD_TTL_MS) {
    return hit.data;
  }
  if (hit?.inflight) return hit.inflight;

  const request = (async () => {
    const rows = await fetchProfileCards({ username: handle }, fetchImpl);
    const profile = rows?.[0] ?? null;
    memByUsername.set(key, { at: Date.now(), data: profile });
    return profile;
  })();
  memByUsername.set(key, {
    at: hit?.at ?? 0,
    data: hit?.data ?? null,
    inflight: request,
  });
  return request;
}

export async function fetchProfileCardsSearch(
  query: string,
  limit = 8,
  fetchImpl: typeof fetch = fetch,
): Promise<Profile[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const key = `${q.toLowerCase()}:${limit}`;
  const hit = memSearch.get(key);
  if (hit && !hit.inflight && Date.now() - hit.at < PROFILE_CARD_TTL_MS) {
    return hit.data;
  }
  if (hit?.inflight) return hit.inflight;

  const request = (async () => {
    const rows =
      (await fetchProfileCards(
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

/** Test helper — clear TTL maps. */
export function clearProfileCardSnapshotCache(): void {
  memByIds.clear();
  memByUsername.clear();
  memSearch.clear();
}
