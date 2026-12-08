/**
 * Bump local play streak and sync to Convex ≤1 write/day (user-local calendar).
 * Cloud profile is source of truth when local is lower/stale — never overwrite
 * a hydrated cloud streak (e.g. 5) with a cold local 1.
 */
import {
  localDateKey,
  readLocalPlayStreak,
  reconcilePlayStreakWithCloud,
  shouldSyncPlayStreak,
  writeLocalPlayStreak,
  type PlayStreakState,
  type Profile,
} from "@retro-gaming/shared";

export function bumpLocalPlayStreak(
  userId: string,
  cloud?: Pick<Profile, "play_streak_days" | "last_active_date"> | null,
): PlayStreakState {
  const today = localDateKey();
  const prev = readLocalPlayStreak(userId);
  const next = reconcilePlayStreakWithCloud(prev, cloud ?? null, today);
  writeLocalPlayStreak(userId, next);
  return next;
}

export type PlayStreakCloudPatch = {
  playStreakDays: number;
  lastActiveDate: string;
};

/**
 * After local bump: if cloud last_active_date is older than today (local),
 * return the patch for Convex `profiles.updateMine`. Caller applies mutation.
 * Never push a lower streak than cloud already has.
 */
export function playStreakCloudPatchIfNeeded(
  profile: Profile | null | undefined,
  local: PlayStreakState,
): PlayStreakCloudPatch | null {
  if (!profile) return null;
  const cloudDays = Math.max(0, Math.floor(Number(profile.play_streak_days ?? 0)));
  if (local.play_streak_days < cloudDays) return null;
  if (!shouldSyncPlayStreak(profile.last_active_date, local.last_active_date)) {
    // Same calendar day already on cloud — still lift cloud if local is ahead.
    if (local.play_streak_days > cloudDays) {
      return {
        playStreakDays: local.play_streak_days,
        lastActiveDate: local.last_active_date,
      };
    }
    return null;
  }
  return {
    playStreakDays: local.play_streak_days,
    lastActiveDate: local.last_active_date,
  };
}
