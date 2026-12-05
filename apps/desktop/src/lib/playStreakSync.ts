/**
 * Bump local play streak and sync to Convex ≤1 write/day (user-local calendar).
 */
import {
  bumpPlayStreak,
  localDateKey,
  readLocalPlayStreak,
  shouldSyncPlayStreak,
  writeLocalPlayStreak,
  type PlayStreakState,
  type Profile,
} from "@retro-gaming/shared";

export function bumpLocalPlayStreak(userId: string): PlayStreakState {
  const today = localDateKey();
  const prev = readLocalPlayStreak(userId);
  const next = bumpPlayStreak(prev, today);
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
 */
export function playStreakCloudPatchIfNeeded(
  profile: Profile | null | undefined,
  local: PlayStreakState,
): PlayStreakCloudPatch | null {
  if (!profile) return null;
  if (!shouldSyncPlayStreak(profile.last_active_date, local.last_active_date)) {
    return null;
  }
  return {
    playStreakDays: local.play_streak_days,
    lastActiveDate: local.last_active_date,
  };
}
