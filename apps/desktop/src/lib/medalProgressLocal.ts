/**
 * Local counters for first-party Medal triggers (playtime / sessions / streaks).
 * Cloud `user_games.play_seconds` remains the long-term source when synced;
 * these keys keep offline / pre-sync awards working on desktop.
 */

type PlayStats = {
  playSeconds: number;
  sessionCount: number;
  /** YYYY-MM-DD local dates with a completed play session (newest last). */
  playDays: string[];
};

function key(userId: string): string {
  return `vexis.medals.playStats.${userId}`;
}

function todayLocal(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function readStats(userId: string): PlayStats {
  if (!userId || typeof localStorage === "undefined") {
    return { playSeconds: 0, sessionCount: 0, playDays: [] };
  }
  try {
    const raw = localStorage.getItem(key(userId));
    if (!raw) return { playSeconds: 0, sessionCount: 0, playDays: [] };
    const parsed = JSON.parse(raw) as Partial<PlayStats>;
    return {
      playSeconds:
        typeof parsed.playSeconds === "number" && Number.isFinite(parsed.playSeconds)
          ? Math.max(0, Math.floor(parsed.playSeconds))
          : 0,
      sessionCount:
        typeof parsed.sessionCount === "number" && Number.isFinite(parsed.sessionCount)
          ? Math.max(0, Math.floor(parsed.sessionCount))
          : 0,
      playDays: Array.isArray(parsed.playDays)
        ? parsed.playDays.filter((d): d is string => typeof d === "string").slice(-60)
        : [],
    };
  } catch {
    return { playSeconds: 0, sessionCount: 0, playDays: [] };
  }
}

function writeStats(userId: string, stats: PlayStats): void {
  if (!userId || typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(key(userId), JSON.stringify(stats));
  } catch {
    // ignore
  }
}

/** Record a finished play session; returns updated stats. */
export function recordPlaySession(
  userId: string,
  elapsedSeconds: number,
): PlayStats {
  const stats = readStats(userId);
  const add = Math.max(0, Math.floor(elapsedSeconds));
  if (add > 0) stats.playSeconds += add;
  // Count sessions that lasted at least ~30s so accidental launches don't inflate.
  if (add >= 30) {
    stats.sessionCount += 1;
    const day = todayLocal();
    if (!stats.playDays.includes(day)) {
      stats.playDays = [...stats.playDays, day].slice(-60);
    }
  }
  writeStats(userId, stats);
  return stats;
}

export function getPlayStats(userId: string): PlayStats {
  return readStats(userId);
}

function shiftDay(isoDay: string, deltaDays: number): string {
  const parts = isoDay.split("-").map((p) => Number(p));
  const year = parts[0] ?? 1970;
  const month = parts[1] ?? 1;
  const day = parts[2] ?? 1;
  const dt = new Date(year, month - 1, day, 12, 0, 0);
  dt.setDate(dt.getDate() + deltaDays);
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

/** Longest trailing consecutive calendar-day streak ending today or yesterday. */
export function consecutivePlayStreak(playDays: string[]): number {
  if (!playDays.length) return 0;
  const unique = [...new Set(playDays)].sort();
  const today = todayLocal();
  const yesterday = shiftDay(today, -1);
  let cursor: string | null = unique.includes(today)
    ? today
    : unique.includes(yesterday)
      ? yesterday
      : null;
  if (!cursor) return 0;
  const set = new Set(unique);
  let streak = 0;
  while (cursor && set.has(cursor)) {
    streak += 1;
    cursor = shiftDay(cursor, -1);
  }
  return streak;
}

export function medalIdsForPlayStats(
  stats: PlayStats,
  cloudOrLocalStreakDays?: number,
): string[] {
  const ids: string[] = [];
  if (stats.playSeconds >= 3600) ids.push("sys_playtime_1h");
  if (stats.playSeconds >= 36000) ids.push("sys_playtime_10h");
  if (stats.sessionCount >= 10) ids.push("sys_sessions_10");
  const streakDays =
    typeof cloudOrLocalStreakDays === "number" &&
    Number.isFinite(cloudOrLocalStreakDays)
      ? Math.max(0, Math.floor(cloudOrLocalStreakDays))
      : 0;
  const streak = Math.max(consecutivePlayStreak(stats.playDays), streakDays);
  if (streak >= 3) ids.push("sys_streak_3");
  if (streak >= 7) ids.push("sys_streak_7");
  if (streak >= 30) ids.push("sys_streak_30");
  return ids;
}

export function medalIdsForLibrary(games: Array<{ consoleSystem?: string | null }>): string[] {
  const ids: string[] = [];
  if (games.length >= 10) ids.push("sys_library_10");
  if (games.length >= 50) ids.push("sys_library_50");
  const systems = new Set(
    games
      .map((g) => (g.consoleSystem || "").trim().toLowerCase())
      .filter(Boolean),
  );
  if (systems.size >= 3) ids.push("sys_systems_3");
  return ids;
}
