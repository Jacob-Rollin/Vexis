import type { Profile, ProfileStatus } from "./types";

/** After this long with no profile update, treat in_game as stale. */
export const IN_GAME_STALE_MS = 15 * 60 * 1000;

/**
 * Active session with no heartbeat / input for this long → Away (not Offline).
 * Matches desktop idle Away and companion tab-minimized AFK.
 */
export const AWAY_AFTER_MS = 5 * 60 * 1000;

/**
 * Long-dead heartbeat while status is still `online` → display Offline.
 * Aligns with in_game stale window so a dead session does not linger Online.
 */
export const OFFLINE_AFTER_MS = 15 * 60 * 1000;

/** Display presence — `away` is derived (schema stays online|in_game|offline). */
export type DisplayPresenceStatus = ProfileStatus | "away";

export type ResolvedPresence = {
  status: DisplayPresenceStatus;
  current_game_title: string | null;
  current_console: string | null;
  /** True when stored status was in_game but we downgraded it for display. */
  stale: boolean;
};

export function presenceStatusLabel(status: DisplayPresenceStatus): string {
  if (status === "in_game") return "In Game";
  if (status === "online") return "Online";
  if (status === "away") return "Away";
  return "Offline";
}

/**
 * Resolve presence for display across companion + desktop.
 *
 * Rules (Free-tier friendly — pure client derivation from existing fields):
 * - Explicit `offline` → Offline
 * - Fresh `in_game` (≤15 min) → In Game
 * - Active `online` / stale in_game with last update ≤5 min → Online
 * - Same, last update 5–15 min → Away
 * - Same, last update >15 min (long-dead heartbeat) → Offline
 * - Missing `updated_at` with non-offline status → Online (legacy / first paint)
 */
export function resolvePresence(
  profile: Pick<
    Profile,
    "status" | "current_game_title" | "current_console" | "updated_at"
  >,
  nowMs: number = Date.now(),
): ResolvedPresence {
  const raw = profile.status ?? "offline";

  if (raw === "offline") {
    return {
      status: "offline",
      current_game_title: null,
      current_console: null,
      stale: false,
    };
  }

  const updated = profile.updated_at ? Date.parse(profile.updated_at) : NaN;
  const ageMs = Number.isFinite(updated) ? Math.max(0, nowMs - updated) : null;

  if (raw === "in_game") {
    const fresh = ageMs != null && ageMs <= IN_GAME_STALE_MS;
    if (fresh) {
      return {
        status: "in_game",
        current_game_title: profile.current_game_title ?? null,
        current_console: profile.current_console ?? null,
        stale: false,
      };
    }
    // Sticky in_game without a fresh write — fall through as idle/online age.
    return {
      ...ageToPresence(ageMs),
      current_game_title: null,
      current_console: null,
      stale: true,
    };
  }

  // online (and any future non-offline, non-in_game)
  return {
    ...ageToPresence(ageMs),
    current_game_title: null,
    current_console: null,
    stale: false,
  };
}

function ageToPresence(ageMs: number | null): {
  status: DisplayPresenceStatus;
} {
  if (ageMs == null) {
    return { status: "online" };
  }
  if (ageMs <= AWAY_AFTER_MS) {
    return { status: "online" };
  }
  if (ageMs <= OFFLINE_AFTER_MS) {
    return { status: "away" };
  }
  return { status: "offline" };
}
