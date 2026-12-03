/**
 * Worker D1 leaderboard snapshot client.
 * Prefer this over Appwrite profile list reads when the edge copy is warm.
 */

import type { Profile, ProfileStatus } from "../types";

/**
 * Keep in sync with `roms/raProgress.ts` DEFAULT_GAME_METADATA_WORKER_ORIGIN —
 * inlined so Node tests can import this module without extensioned ESM hops.
 */
const DEFAULT_WORKER_ORIGIN = "https://vexis.vexisos.workers.dev";

export type LeaderboardSnapshotEntry = {
  id?: string;
  user_id: string;
  username: string;
  display_name?: string | null;
  avatar_url?: string | null;
  vx_score: number;
  sync_level?: number;
};

export type LeaderboardSnapshotResponse = {
  ok: boolean;
  source?: string;
  entries?: LeaderboardSnapshotEntry[];
  syncedAt?: string | null;
  error?: string;
};

function readProcessEnv(name: string): string | undefined {
  const proc = (
    globalThis as { process?: { env?: Record<string, string | undefined> } }
  ).process;
  return proc?.env?.[name];
}

/** Absolute Worker origin for desktop / override; empty → same-origin relative. */
export function leaderboardWorkerOrigin(): string {
  const fromEnv =
    readProcessEnv("NEXT_PUBLIC_VEXIS_WORKER_ORIGIN")?.trim() ||
    readProcessEnv("VEXIS_METADATA_WORKER_ORIGIN")?.trim() ||
    readProcessEnv("VEXIS_WORKER_ORIGIN")?.trim() ||
    "";
  if (fromEnv) return fromEnv.replace(/\/$/, "");

  // Browser on the Worker host: relative `/api/leaderboard` (same origin).
  if (typeof globalThis !== "undefined") {
    const loc = (globalThis as { location?: { origin?: string } }).location;
    if (loc?.origin && /workers\.dev$/i.test(new URL(loc.origin).host)) {
      return "";
    }
  }

  // Desktop / Node without override — packaged prod Worker.
  return DEFAULT_WORKER_ORIGIN;
}

export function leaderboardSnapshotUrl(limit = 20): string {
  const cap = Math.min(100, Math.max(1, Math.floor(limit) || 20));
  const origin = leaderboardWorkerOrigin();
  const path = `/api/leaderboard?limit=${cap}`;
  return origin ? `${origin}${path}` : path;
}

export function snapshotEntryToProfile(entry: LeaderboardSnapshotEntry): Profile {
  const userId = String(entry.user_id || entry.id || "").trim();
  // Keep raw Storage / pool paths — VexisAvatar / resolveAvatarSrc heal on render.
  const rawAvatar =
    typeof entry.avatar_url === "string" && entry.avatar_url.trim()
      ? entry.avatar_url.trim()
      : null;
  const status: ProfileStatus = "offline";
  return {
    id: String(entry.id || userId),
    user_id: userId,
    username: String(entry.username ?? ""),
    display_name:
      typeof entry.display_name === "string" && entry.display_name.trim()
        ? entry.display_name.trim()
        : null,
    avatar_url: rawAvatar,
    bio: null,
    status,
    current_game_title: null,
    current_console: null,
    ra_username: null,
    is_pro: false,
    vx_score: Math.max(0, Math.floor(Number(entry.vx_score ?? 0))),
    sync_level: Math.max(1, Math.floor(Number(entry.sync_level ?? 1))),
    pinned_medals: [],
    banner_theme: "indigo-horizon",
    favorite_system: null,
    is_founder: false,
    avatar_frame: null,
    play_streak_days: 0,
    last_active_date: null,
    signature_game_title: null,
    signature_game_cover: null,
  };
}

/**
 * Fetch D1 snapshot from Worker. Returns null on miss/error — callers must
 * not fall back to Appwrite listDocuments (single source of truth: D1).
 */
export async function fetchVxLeaderboardSnapshot(
  limit = 20,
  fetchImpl: typeof fetch = fetch,
): Promise<Profile[] | null> {
  try {
    const res = await fetchImpl(leaderboardSnapshotUrl(limit), {
      method: "GET",
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    const body = (await res.json()) as LeaderboardSnapshotResponse;
    if (!body?.ok || !Array.isArray(body.entries) || body.entries.length === 0) {
      return null;
    }
    return body.entries
      .map(snapshotEntryToProfile)
      .filter((p) => p.user_id && p.username && p.vx_score > 0)
      .sort((a, b) => b.vx_score - a.vx_score)
      .slice(0, Math.min(100, Math.max(1, Math.floor(limit) || 20)));
  } catch {
    return null;
  }
}
