/**
 * Calendar-day play streak helpers.
 * Convex derives the stored count from the user-local calendar day reported
 * through `profiles.updateMine` (`Date#getFullYear/Month/Date` — never UTC).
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

function streakDays(value: unknown): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
}

function dateKey(value: unknown): string {
  return typeof value === "string" && parseDateKey(value) ? value.trim() : "";
}

/**
 * Apply today's activity to a streak snapshot.
 * same or older day → no-op; yesterday → +1; gap → reset to 1.
 */
export function bumpPlayStreak(
  prev: PlayStreakState | null | undefined,
  today: string = localDateKey(),
): PlayStreakState {
  const days = streakDays(prev?.play_streak_days);
  const last = dateKey(prev?.last_active_date);

  if (last) {
    const diff = calendarDayDiff(last, today);
    if (diff !== null && diff <= 0) {
      return { play_streak_days: Math.max(1, days), last_active_date: last };
    }
    if (diff === 1) {
      return { play_streak_days: Math.max(1, days) + 1, last_active_date: today };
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
  const cloud = dateKey(cloudLastActive);
  if (!cloud) return true;
  return cloud < today;
}

export type PlayStreakCloudFields = {
  play_streak_days?: number | null;
  last_active_date?: string | null;
};

function cloudState(cloud: PlayStreakCloudFields): PlayStreakState {
  return {
    play_streak_days: streakDays(cloud.play_streak_days),
    last_active_date: dateKey(cloud.last_active_date),
  };
}

/**
 * Replay activity days onto a cloud snapshot. Only dates matter, so a stale
 * or cold local count can never replace the cloud value.
 */
export function replayPlayStreak(
  cloud: PlayStreakCloudFields,
  days: readonly string[],
): PlayStreakState {
  let state = cloudState(cloud);
  for (const day of [...new Set(days.map(dateKey).filter(Boolean))].sort()) {
    if (state.last_active_date && day <= state.last_active_date) continue;
    state = bumpPlayStreak(state, day);
  }
  return state;
}

/**
 * Merge localStorage streak with Convex profile for today's activity.
 * Cloud is authoritative; a newer unsynced local day is replayed on top.
 */
export function reconcilePlayStreakWithCloud(
  local: PlayStreakState | null | undefined,
  cloud: PlayStreakCloudFields | null | undefined,
  today: string = localDateKey(),
): PlayStreakState {
  if (!cloud) return bumpPlayStreak(local, today);
  const localLast = dateKey(local?.last_active_date);
  const days = localLast && localLast < today ? [localLast, today] : [today];
  return replayPlayStreak(cloud, days);
}

/**
 * Streak to display: the stored count while the last active day is today or
 * yesterday, otherwise 0. One day ahead is allowed for other timezones.
 */
export function activePlayStreakDays(
  profile: PlayStreakCloudFields | null | undefined,
  today: string = localDateKey(),
): number {
  const days = streakDays(profile?.play_streak_days);
  const last = dateKey(profile?.last_active_date);
  if (!days || !last) return 0;
  const diff = calendarDayDiff(last, today);
  return diff !== null && diff >= -1 && diff <= 1 ? days : 0;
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

/** Matches the server replay window in `convex/playStreak.ts`. */
const MAX_PENDING_AGE_DAYS = 6;

function pendingStorageKey(userId: string): string {
  return `${streakStorageKey(userId)}.pending`;
}

function readPendingDays(userId: string): string[] {
  if (typeof window === "undefined" || !userId) return [];
  try {
    const parsed: unknown = JSON.parse(
      window.localStorage.getItem(pendingStorageKey(userId)) ?? "[]",
    );
    return Array.isArray(parsed) ? parsed.map(dateKey).filter(Boolean) : [];
  } catch {
    return [];
  }
}

function writePendingDays(userId: string, days: string[]): void {
  if (typeof window === "undefined" || !userId) return;
  try {
    if (days.length) {
      window.localStorage.setItem(pendingStorageKey(userId), JSON.stringify(days));
    } else {
      window.localStorage.removeItem(pendingStorageKey(userId));
    }
  } catch {
    /* quota */
  }
}

export type PlayStreakCloudPatch = {
  playStreakDays: number;
  lastActiveDate: string;
};

export type PlayStreakSyncOptions<T extends PlayStreakCloudFields> = {
  userId: string;
  getCloud: () => PlayStreakCloudFields | null | undefined;
  send: (patch: PlayStreakCloudPatch) => Promise<T>;
  onSynced?: (result: T) => void;
  today?: () => string;
  now?: () => number;
};

const RETRY_DELAYS_MS = [5_000, 30_000, 120_000, 300_000];

/**
 * Reports activity days to Convex at most once per local day. Days that fail
 * to sync stay queued on the device and are retried with backoff, including
 * on a later day so one dropped write does not break the streak.
 */
export function createPlayStreakSync<T extends PlayStreakCloudFields>(
  opts: PlayStreakSyncOptions<T>,
) {
  const today = opts.today ?? (() => localDateKey());
  const now = opts.now ?? (() => Date.now());
  let confirmed: PlayStreakState | null = null;
  let pending = readPendingDays(opts.userId);
  let inFlight = false;
  let failures = 0;
  let retryAt = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;
  const declined = new Set<string>();

  const cloud = (): PlayStreakState | null => {
    const raw = opts.getCloud();
    if (!raw) return null;
    const live = cloudState(raw);
    return confirmed && confirmed.last_active_date > live.last_active_date
      ? confirmed
      : live;
  };

  const setPending = (days: string[]) => {
    pending = days;
    writePendingDays(opts.userId, days);
  };

  const clearTimer = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };

  const flush = () => {
    if (disposed || inFlight) return;
    const base = cloud();
    if (!base) return;
    const current = today();
    const queued = [...new Set(pending)]
      .filter((day) => {
        const age = calendarDayDiff(day, current);
        return (
          age !== null &&
          age >= 0 &&
          age <= MAX_PENDING_AGE_DAYS &&
          shouldSyncPlayStreak(base.last_active_date, day)
        );
      })
      .sort();
    if (queued.length !== pending.length) setPending(queued);

    const next = queued[0];
    if (!next) {
      if (base.last_active_date) writeLocalPlayStreak(opts.userId, base);
      return;
    }
    writeLocalPlayStreak(opts.userId, replayPlayStreak(base, queued));
    if (now() < retryAt) return;

    inFlight = true;
    clearTimer();
    const expected = bumpPlayStreak(base, next);
    Promise.resolve()
      .then(() =>
        opts.send({ playStreakDays: expected.play_streak_days, lastActiveDate: next }),
      )
      .then(
        (result) => {
          inFlight = false;
          failures = 0;
          retryAt = 0;
          confirmed = cloudState(result);
          // Drop the day even if the server declined it, so it is not resent.
          if (confirmed.last_active_date < next) declined.add(next);
          setPending(pending.filter((day) => day > next));
          if (disposed) return;
          opts.onSynced?.(result);
          flush();
        },
        () => {
          inFlight = false;
          const delay = RETRY_DELAYS_MS[Math.min(failures, RETRY_DELAYS_MS.length - 1)]!;
          failures += 1;
          retryAt = now() + delay;
          if (disposed) return;
          clearTimer();
          timer = setTimeout(flush, delay);
        },
      );
  };

  return {
    /** Record that the user was active today. Cheap when already synced. */
    noteActivity() {
      if (disposed) return;
      const base = cloud();
      if (!base) return;
      const current = today();
      if (declined.has(current) || !shouldSyncPlayStreak(base.last_active_date, current)) {
        if (pending.length) flush();
        return;
      }
      if (!pending.includes(current)) setPending([...pending, current]);
      flush();
    },
    /** Retry queued days now, e.g. when the network comes back. */
    retryNow() {
      retryAt = 0;
      flush();
    },
    /** Mirror the latest cloud snapshot locally and resume queued days. */
    refresh: flush,
    dispose() {
      disposed = true;
      clearTimer();
    },
  };
}
