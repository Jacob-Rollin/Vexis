/**
 * Server-side play streak rules. Clients report the user-local calendar day
 * they were active; the count is always derived from the stored profile.
 */

export const MAX_PLAY_STREAK_DAYS = 3650;
/** How far back a client may replay a day whose write failed. */
export const MAX_REPLAY_DAYS = 7;

const DAY_MS = 86_400_000;

/** Days since the Unix epoch for a YYYY-MM-DD key, or null when invalid. */
export function dateKeyToDay(key: string | null | undefined): number | null {
  if (typeof key !== "string") return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  const ms = Date.UTC(y, mo, d);
  const check = new Date(ms);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo || check.getUTCDate() !== d) {
    return null;
  }
  return Math.round(ms / DAY_MS);
}

/**
 * Next stored streak after activity on `localDate`, or null when nothing changes.
 * Same or older day → no change; next day → +1; gap → 1.
 */
export function nextPlayStreak(
  stored: { play_streak_days?: number | null; last_active_date?: string | null },
  localDate: string | null | undefined,
  nowMs: number,
): { play_streak_days: number; last_active_date: string } | null {
  const day = dateKeyToDay(localDate);
  if (day === null || typeof localDate !== "string") return null;

  // User-local dates are within one day of UTC.
  const utcToday = Math.floor(nowMs / DAY_MS);
  if (day > utcToday + 1 || day < utcToday - MAX_REPLAY_DAYS) return null;

  const last = dateKeyToDay(stored.last_active_date);
  const days = Math.max(0, Math.floor(Number(stored.play_streak_days ?? 0) || 0));
  if (last !== null && day <= last) return null;

  const next = last !== null && day === last + 1 ? Math.max(1, days) + 1 : 1;
  return {
    play_streak_days: Math.min(MAX_PLAY_STREAK_DAYS, next),
    last_active_date: localDate.trim(),
  };
}
