import type { Profile, ProfileStatus } from "./types";

/** After this long with no profile update, treat in_game as stale. */
export const IN_GAME_STALE_MS = 15 * 60 * 1000;

export type ResolvedPresence = {
  status: ProfileStatus;
  current_game_title: string | null;
  current_console: string | null;
  /** True when stored status was in_game but we downgraded it for display. */
  stale: boolean;
};

/**
 * Resolve presence for display. Sticky `in_game` without a fresh profile
 * update (launch / clear write — no heartbeat spam) is shown as online
 * with no game title.
 */
export function resolvePresence(
  profile: Pick<
    Profile,
    "status" | "current_game_title" | "current_console" | "updated_at"
  >,
  nowMs: number = Date.now(),
): ResolvedPresence {
  const status = profile.status ?? "offline";
  if (status !== "in_game") {
    return {
      status,
      current_game_title: null,
      current_console: null,
      stale: false,
    };
  }

  const updated = profile.updated_at ? Date.parse(profile.updated_at) : NaN;
  const fresh =
    Number.isFinite(updated) && nowMs - updated <= IN_GAME_STALE_MS;

  if (!fresh) {
    return {
      status: "online",
      current_game_title: null,
      current_console: null,
      stale: true,
    };
  }

  return {
    status: "in_game",
    current_game_title: profile.current_game_title ?? null,
    current_console: profile.current_console ?? null,
    stale: false,
  };
}
