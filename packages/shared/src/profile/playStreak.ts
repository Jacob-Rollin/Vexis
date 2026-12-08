/**
 * Calendar-day play streak helpers.
 * Persist locally; sync to Convex (profiles.updateMine) at most once per
 * **user-local** calendar day (`Date#getFullYear/Month/Date` — never UTC).
 */

export type PlayStreakState = {
  play_streak_days: number;
  last_active_date: string; // YYYY-MM-DD (local calendar)
};

/** Local calendar date as YYYY-MM-DD. */
export function localDateKey(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseDateKey(key: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key.trim());
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(d.getTime())) return null;
  return d;
}

/** Days between two YYYY-MM-DD keys (b - a), local midnight. */
export function calendarDayDiff(a: string, b: string): number | null {
  const da = parseDateKey(a);
  const db = parseDateKey(b);
  if (!da || !db) return null;
  const ms = db.getTime() - da.getTime();
  return Math.round(ms / 86_400_000);
}

/**
 * Apply today's activity to a streak snapshot.
 * same day → no-op; yesterday → +1; gap → reset to 1.
 */
export function bumpPlayStreak(
  prev: PlayStreakState | null | undefined,
  today: string = localDateKey(),
): PlayStreakState {
  const days = Math.max(0, Math.floor(Number(prev?.play_streak_days ?? 0)));
  const last = typeof prev?.last_active_date === "string"
    ? prev.last_active_date.trim()
    : "";

  if (last === today) {
    return {
      play_streak_days: Math.max(1, days || 1),
      last_active_date: today,
    };
  }

  if (last) {
    const diff = calendarDayDiff(last, today);
    if (diff === 1) {
      return {
        play_streak_days: Math.max(1, days) + 1,
        last_active_date: today,
      };
    }
  }

  return { play_streak_days: 1, last_active_date: today };
}

/**
 * Whether cloud streak fields are older than today (local) and need one write.
 */
export function shouldSyncPlayStreak(
  cloudLastActive: string | null | undefined,
  today: string = localDateKey(),
): boolean {
  const cloud = typeof cloudLastActive === "string" ? cloudLastActive.trim() : "";
  if (!cloud) return true;
  return cloud < today;
}

export type PlayStreakCloudFields = {
  play_streak_days?: number | null;
  last_active_date?: string | null;
};

/**
 * Merge localStorage streak with Convex profile before bumping.
 * Cloud wins when local is missing or lower — prevents cold UI flashing 1
 * over a hydrated cloud 5, and blocks pushing 1 back to Convex.
 */
export function reconcilePlayStreakWithCloud(
  local: PlayStreakState | null | undefined,
  cloud: PlayStreakCloudFields | null | undefined,
  today: string = localDateKey(),
): PlayStreakState {
  const cloudDays = Math.max(0, Math.floor(Number(cloud?.play_streak_days ?? 0)));
  const cloudLast =
    typeof cloud?.last_active_date === "string"
      ? cloud.last_active_date.trim()
      : "";
  const localDays = Math.max(0, Math.floor(Number(local?.play_streak_days ?? 0)));
  const localLast =
    typeof local?.last_active_date === "string"
      ? local.last_active_date.trim()
      : "";

  let days = Math.max(localDays, cloudDays);
  let last = "";
  if (cloudDays > localDays && cloudLast) {
    last = cloudLast;
  } else if (localDays > cloudDays && localLast) {
    last = localLast;
  } else if (localLast && cloudLast) {
    last = localLast >= cloudLast ? localLast : cloudLast;
  } else {
    last = localLast || cloudLast;
  }

  const seeded =
    days > 0 || last
      ? { play_streak_days: days, last_active_date: last }
      : null;
  return bumpPlayStreak(seeded, today);
}

export function streakStorageKey(userId: string): string {
  return `vexis.playStreak.${userId}`;
}

export function readLocalPlayStreak(userId: string): PlayStreakState | null {
  if (typeof window === "undefined" || !userId) return null;
  try {
    const raw = window.localStorage.getItem(streakStorageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PlayStreakState>;
    const days = Number(parsed.play_streak_days);
    const last =
      typeof parsed.last_active_date === "string"
        ? parsed.last_active_date
        : "";
    if (!Number.isFinite(days) || !last) return null;
    return {
      play_streak_days: Math.max(0, Math.floor(days)),
      last_active_date: last,
    };
  } catch {
    return null;
  }
}

export function writeLocalPlayStreak(
  userId: string,
  state: PlayStreakState,
): void {
  if (typeof window === "undefined" || !userId) return;
  try {
    window.localStorage.setItem(streakStorageKey(userId), JSON.stringify(state));
  } catch {
    /* quota */
  }
}
