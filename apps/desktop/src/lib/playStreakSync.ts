/**
 * Bump local play streak and optionally sync to Appwrite (≤1 write/day).
 */
import {
  bumpPlayStreak,
  localDateKey,
  readLocalPlayStreak,
  shouldSyncPlayStreak,
  updateProfile,
  writeLocalPlayStreak,
  type AppwriteClients,
  type AuthSession,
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

/**
 * After local bump: if cloud last_active_date is older than today, one updateProfile.
 * Returns updated profile when a write happened; otherwise null.
 */
export async function syncPlayStreakIfNeeded(
  clients: AppwriteClients,
  session: AuthSession,
  local: PlayStreakState,
): Promise<Profile | null> {
  const profile = session.profile;
  if (!profile) return null;
  if (!shouldSyncPlayStreak(profile.last_active_date, local.last_active_date)) {
    return null;
  }
  try {
    return await updateProfile(
      clients,
      profile.id,
      {
        play_streak_days: local.play_streak_days,
        last_active_date: local.last_active_date,
      },
      { current: profile },
    );
  } catch {
    // Attr may be missing until migrate — keep local only.
    return null;
  }
}
