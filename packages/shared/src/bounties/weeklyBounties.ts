/**
 * Weekly Bounties — 12-pool rotating selection.
 * Each Tuesday-UTC week picks exactly 1 Exploration + 1 Playtime + 1 Social.
 * Progress is local only; claim via awardMedal + awardKey = `${slug}:${weekId}`.
 *
 * Night Shift / weekend gates use Date#getHours / #getDay (client local wall
 * clock) — never getUTCHours. Shared Night Owl helpers live in time/localClock.
 */

export type BountyCategory = "exploration" | "playtime" | "social";

export type BountyKind =
  | "consoles"
  | "zeroMin"
  | "handheldMs"
  | "polygonGames"
  | "sessionMs"
  | "weekend"
  | "night"
  | "playMs"
  | "squadChat"
  | "favoriteLaunch"
  | "squadPlay"
  | "friendInvite";

export const BOUNTY_MEDAL_IDS = [
  "bounty-era-traveler",
  "bounty-hidden-gem",
  "bounty-handheld-hero",
  "bounty-polygon-pioneer",
  "bounty-marathon-session",
  "bounty-weekend-warrior",
  "bounty-night-shift",
  "bounty-dedicated-player",
  "bounty-squad-check-in",
  "bounty-curators-pick",
  "bounty-squad-night",
  "bounty-coop-invite",
] as const;

export type BountyMedalId = (typeof BOUNTY_MEDAL_IDS)[number];

export type WeeklyBountyDef = {
  id: BountyMedalId;
  title: string;
  description: string;
  medalId: BountyMedalId;
  vx: number;
  goal: number;
  kind: BountyKind;
  category: BountyCategory;
};

/** Full 12-bounty catalog pool (4 per category). */
export const BOUNTY_POOL: readonly WeeklyBountyDef[] = [
  // Exploration
  {
    id: "bounty-era-traveler",
    title: "Era Traveler",
    description: "Play games on 3 different consoles this week.",
    medalId: "bounty-era-traveler",
    vx: 45,
    goal: 3,
    kind: "consoles",
    category: "exploration",
  },
  {
    id: "bounty-hidden-gem",
    title: "Hidden Gem",
    description: "Launch a game with 0 prior playtime.",
    medalId: "bounty-hidden-gem",
    vx: 40,
    goal: 1,
    kind: "zeroMin",
    category: "exploration",
  },
  {
    id: "bounty-handheld-hero",
    title: "Handheld Hero",
    description: "Log 30 minutes on GB / GBC / GBA / DS / PSP.",
    medalId: "bounty-handheld-hero",
    vx: 35,
    goal: 30 * 60 * 1000,
    kind: "handheldMs",
    category: "exploration",
  },
  {
    id: "bounty-polygon-pioneer",
    title: "Polygon Pioneer",
    description: "Play 2 different N64 or PS1 games.",
    medalId: "bounty-polygon-pioneer",
    vx: 40,
    goal: 2,
    kind: "polygonGames",
    category: "exploration",
  },
  // Playtime & Schedule
  {
    id: "bounty-marathon-session",
    title: "Marathon Session",
    description: "Complete a single session of 45+ minutes.",
    medalId: "bounty-marathon-session",
    vx: 55,
    goal: 45 * 60 * 1000,
    kind: "sessionMs",
    category: "playtime",
  },
  {
    id: "bounty-weekend-warrior",
    title: "Weekend Warrior",
    description: "Play on Saturday or Sunday (local time).",
    medalId: "bounty-weekend-warrior",
    vx: 45,
    goal: 1,
    kind: "weekend",
    category: "playtime",
  },
  {
    id: "bounty-night-shift",
    title: "Night Shift",
    description: "Launch a game between 10 PM and 3 AM local.",
    medalId: "bounty-night-shift",
    vx: 40,
    goal: 1,
    kind: "night",
    category: "playtime",
  },
  {
    id: "bounty-dedicated-player",
    title: "Dedicated Player",
    description: "Log 60 total minutes of play this week.",
    medalId: "bounty-dedicated-player",
    vx: 45,
    goal: 60 * 60 * 1000,
    kind: "playMs",
    category: "playtime",
  },
  // Social / Feature
  {
    id: "bounty-squad-check-in",
    title: "Squad Check-In",
    description: "Send a message to a friend.",
    medalId: "bounty-squad-check-in",
    vx: 30,
    goal: 1,
    kind: "squadChat",
    category: "social",
  },
  {
    id: "bounty-curators-pick",
    title: "Curator's Pick",
    description: "Favorite a game and launch it.",
    medalId: "bounty-curators-pick",
    vx: 30,
    goal: 1,
    kind: "favoriteLaunch",
    category: "social",
  },
  {
    id: "bounty-squad-night",
    title: "Squad Night",
    description: "Play or host a co-op session with a friend.",
    medalId: "bounty-squad-night",
    vx: 50,
    goal: 1,
    kind: "squadPlay",
    category: "social",
  },
  {
    id: "bounty-coop-invite",
    title: "Co-Op Invite",
    description: "Send a friend invite.",
    medalId: "bounty-coop-invite",
    vx: 30,
    goal: 1,
    kind: "friendInvite",
    category: "social",
  },
] as const;

/** @deprecated Prefer BOUNTY_POOL — kept as alias for callers. */
export const WEEKLY_BOUNTIES = BOUNTY_POOL;

export type WeeklyBountyProgress = {
  weekId: string;
  consoles: string[];
  gamesLaunched: string[];
  polygonGames: string[];
  handheldPlayMs: number;
  playMs: number;
  longestSessionMs: number;
  playedWeekend: boolean;
  nightLaunch: boolean;
  zeroMinLaunch: boolean;
  squadChat: boolean;
  squadPlay: boolean;
  favoritedAndLaunched: boolean;
  friendInviteSent: boolean;
  claimed: Record<string, boolean>;
};

const TUESDAY = 2;

const HANDHELD_SYSTEMS = new Set([
  "game boy",
  "gb",
  "game boy color",
  "gbc",
  "gba",
  "game boy advance",
  "ds",
  "nds",
  "nintendo ds",
  "dsi",
  "psp",
  "playstation portable",
  "psp / ps1",
]);

const POLYGON_SYSTEMS = new Set([
  "n64",
  "ps1",
  "playstation",
  "psp / ps1",
]);

/**
 * Deterministic week id from Tuesday 00:00 UTC boundary.
 * Format: `YYYY-MM-DD` of that Tuesday.
 */
export function getWeekId(now: Date = new Date()): string {
  const d = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const day = d.getUTCDay();
  const sinceTue = (day - TUESDAY + 7) % 7;
  d.setUTCDate(d.getUTCDate() - sinceTue);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

/** Instant of the current bounty week's Tuesday 00:00 UTC. */
export function getWeeklyBountyWeekStartAt(now: Date = new Date()): Date {
  const id = getWeekId(now);
  const [y, m, d] = id.split("-").map((part) => Number(part));
  return new Date(Date.UTC(y!, (m ?? 1) - 1, d ?? 1, 0, 0, 0, 0));
}

/**
 * Next Tuesday 00:00 UTC after the current week start (rotation boundary).
 * Always in the future relative to `now` (week start + 7d).
 */
export function getNextWeeklyBountyResetAt(now: Date = new Date()): Date {
  return new Date(getWeeklyBountyWeekStartAt(now).getTime() + 7 * 24 * 60 * 60 * 1000);
}

/**
 * Live subtitle for Weekly Bounties — never echoes weekId (that was the
 * week-start date, which read as a stale/wrong "reset" date).
 * Seconds included so a 1 Hz UI tick visibly counts down to next Tue 00:00 UTC.
 * Examples: `Resets in 5d 14:22:07`, `Resets in 09:41:12`, `Resets in 00:42:01`.
 */
export function formatWeeklyBountyResetCountdown(
  now: Date = new Date(),
): string {
  const ms = Math.max(0, getNextWeeklyBountyResetAt(now).getTime() - now.getTime());
  const totalSec = Math.floor(ms / 1000);
  const days = Math.floor(totalSec / 86_400);
  const hours = Math.floor((totalSec % 86_400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const hh = String(hours).padStart(2, "0");
  const mm = String(mins).padStart(2, "0");
  const ss = String(secs).padStart(2, "0");
  if (days > 0) return `Resets in ${days}d ${hh}:${mm}:${ss}`;
  return `Resets in ${hh}:${mm}:${ss}`;
}

/** Stable uint32 hash of weekId for rotation. */
export function hashWeekId(weekId: string): number {
  let h = 2166136261;
  for (let i = 0; i < weekId.length; i++) {
    h ^= weekId.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function poolByCategory(category: BountyCategory): WeeklyBountyDef[] {
  return BOUNTY_POOL.filter((b) => b.category === category);
}

/**
 * Deterministic Tuesday-UTC week pick: 1 Exploration + 1 Playtime + 1 Social.
 * No repeats within the week (one from each category).
 */
export function getWeeklyBounties(weekId?: string): WeeklyBountyDef[] {
  const id = weekId && weekId.trim() ? weekId.trim() : getWeekId();
  const h = hashWeekId(id);
  const exploration = poolByCategory("exploration");
  const playtime = poolByCategory("playtime");
  const social = poolByCategory("social");
  return [
    exploration[h % exploration.length]!,
    playtime[(h >>> 8) % playtime.length]!,
    social[(h >>> 16) % social.length]!,
  ];
}

export function bountyAwardKey(medalId: string, weekId: string): string {
  return `${medalId}:${weekId}`;
}

export function emptyBountyProgress(weekId: string): WeeklyBountyProgress {
  return {
    weekId,
    consoles: [],
    gamesLaunched: [],
    polygonGames: [],
    handheldPlayMs: 0,
    playMs: 0,
    longestSessionMs: 0,
    playedWeekend: false,
    nightLaunch: false,
    zeroMinLaunch: false,
    squadChat: false,
    squadPlay: false,
    favoritedAndLaunched: false,
    friendInviteSent: false,
    claimed: {},
  };
}

export function isHandheldSystem(consoleSystem: string): boolean {
  return HANDHELD_SYSTEMS.has(consoleSystem.trim().toLowerCase());
}

export function isPolygonSystem(consoleSystem: string): boolean {
  return POLYGON_SYSTEMS.has(consoleSystem.trim().toLowerCase());
}

/** Local hour in [22,23,0,1,2] counts as Night Shift (pass Date#getHours). */
export function isNightShiftHour(hour: number): boolean {
  return hour >= 22 || hour <= 2;
}

export function bountyProgressValue(
  def: WeeklyBountyDef,
  progress: WeeklyBountyProgress,
): number {
  switch (def.kind) {
    case "consoles":
      return progress.consoles.length;
    case "zeroMin":
      return progress.zeroMinLaunch ? 1 : 0;
    case "handheldMs":
      return progress.handheldPlayMs;
    case "polygonGames":
      return progress.polygonGames.length;
    case "sessionMs":
      return progress.longestSessionMs;
    case "weekend":
      return progress.playedWeekend ? 1 : 0;
    case "night":
      return progress.nightLaunch ? 1 : 0;
    case "playMs":
      return progress.playMs;
    case "squadChat":
      return progress.squadChat ? 1 : 0;
    case "favoriteLaunch":
      return progress.favoritedAndLaunched ? 1 : 0;
    case "squadPlay":
      return progress.squadPlay ? 1 : 0;
    case "friendInvite":
      return progress.friendInviteSent ? 1 : 0;
    default:
      return 0;
  }
}

export function bountyComplete(
  def: WeeklyBountyDef,
  progress: WeeklyBountyProgress,
): boolean {
  return bountyProgressValue(def, progress) >= def.goal;
}

export function bountyProgressLabel(
  def: WeeklyBountyDef,
  progress: WeeklyBountyProgress,
): string {
  const value = bountyProgressValue(def, progress);
  switch (def.kind) {
    case "consoles":
      return `${Math.min(value, def.goal)}/${def.goal} Consoles`;
    case "zeroMin":
      return progress.zeroMinLaunch ? "1/1 Gem" : "0/1 Gem";
    case "handheldMs": {
      const mins = Math.floor(value / 60_000);
      return `${Math.min(mins, 30)}/30 Handheld Mins`;
    }
    case "polygonGames":
      return `${Math.min(value, def.goal)}/${def.goal} 3D Games`;
    case "sessionMs": {
      const mins = Math.floor(value / 60_000);
      return `${Math.min(mins, 45)}/45 Session Mins`;
    }
    case "weekend":
      return progress.playedWeekend ? "1/1 Weekend" : "0/1 Weekend";
    case "night":
      return progress.nightLaunch ? "1/1 Night" : "0/1 Night";
    case "playMs": {
      const mins = Math.floor(value / 60_000);
      return `${Math.min(mins, 60)}/60 Mins`;
    }
    case "squadChat":
      return progress.squadChat ? "1/1 Message" : "0/1 Message";
    case "favoriteLaunch":
      return progress.favoritedAndLaunched ? "1/1 Launch" : "0/1 Launch";
    case "squadPlay":
      return progress.squadPlay ? "1/1 Co-Op" : "0/1 Co-Op";
    case "friendInvite":
      return progress.friendInviteSent ? "1/1 Invite" : "0/1 Invite";
    default:
      return `${value}/${def.goal}`;
  }
}

export function bountyStorageKey(userId: string, weekId: string): string {
  return `vexis.weeklyBounty.${userId}.${weekId}`;
}

function asStringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return [
    ...new Set(
      raw.filter(
        (c): c is string => typeof c === "string" && c.trim().length > 0,
      ),
    ),
  ];
}

export function readBountyProgress(
  userId: string,
  weekId: string = getWeekId(),
): WeeklyBountyProgress {
  if (typeof window === "undefined" || !userId) {
    return emptyBountyProgress(weekId);
  }
  try {
    const raw = window.localStorage.getItem(bountyStorageKey(userId, weekId));
    if (!raw) return emptyBountyProgress(weekId);
    const parsed = JSON.parse(raw) as Partial<WeeklyBountyProgress> & {
      squad?: boolean;
    };
    if (parsed.weekId && parsed.weekId !== weekId) {
      return emptyBountyProgress(weekId);
    }
    const base = emptyBountyProgress(weekId);
    return {
      ...base,
      consoles: asStringList(parsed.consoles),
      gamesLaunched: asStringList(parsed.gamesLaunched),
      polygonGames: asStringList(parsed.polygonGames),
      handheldPlayMs: Math.max(0, Math.floor(Number(parsed.handheldPlayMs) || 0)),
      playMs: Math.max(0, Math.floor(Number(parsed.playMs) || 0)),
      longestSessionMs: Math.max(
        0,
        Math.floor(Number(parsed.longestSessionMs) || 0),
      ),
      playedWeekend: Boolean(parsed.playedWeekend),
      nightLaunch: Boolean(parsed.nightLaunch),
      zeroMinLaunch: Boolean(parsed.zeroMinLaunch),
      // Legacy `squad` from Phase A fixed trio → maps to chat+play.
      squadChat: Boolean(parsed.squadChat ?? parsed.squad),
      squadPlay: Boolean(parsed.squadPlay ?? parsed.squad),
      favoritedAndLaunched: Boolean(parsed.favoritedAndLaunched),
      friendInviteSent: Boolean(parsed.friendInviteSent),
      claimed:
        parsed.claimed && typeof parsed.claimed === "object"
          ? { ...parsed.claimed }
          : {},
    };
  } catch {
    return emptyBountyProgress(weekId);
  }
}

export function writeBountyProgress(
  userId: string,
  progress: WeeklyBountyProgress,
): void {
  if (typeof window === "undefined" || !userId) return;
  try {
    window.localStorage.setItem(
      bountyStorageKey(userId, progress.weekId),
      JSON.stringify(progress),
    );
  } catch {
    /* quota */
  }
}

export type BountyLaunchInput = {
  consoleSystem: string;
  gameId?: string | null;
  /** Prior cumulative play seconds for this game (0 → Hidden Gem). */
  priorPlaySeconds?: number | null;
  /** Whether this game is currently favorited (Curator's Pick). */
  favorited?: boolean;
  /** Override "now" for tests. */
  now?: Date;
};

/** Record a successful game launch against exploration / schedule bounties. */
export function trackBountyGameLaunch(
  userId: string,
  input: BountyLaunchInput,
): WeeklyBountyProgress {
  const now = input.now ?? new Date();
  const weekId = getWeekId(now);
  const progress = readBountyProgress(userId, weekId);
  let dirty = false;

  const consoleId = (input.consoleSystem || "").trim();
  if (consoleId && !progress.consoles.includes(consoleId)) {
    progress.consoles = [...progress.consoles, consoleId];
    dirty = true;
  }

  const gameId = (input.gameId || "").trim();
  if (gameId && !progress.gamesLaunched.includes(gameId)) {
    progress.gamesLaunched = [...progress.gamesLaunched, gameId];
    dirty = true;
  }

  if (
    gameId &&
    consoleId &&
    isPolygonSystem(consoleId) &&
    !progress.polygonGames.includes(gameId)
  ) {
    progress.polygonGames = [...progress.polygonGames, gameId];
    dirty = true;
  }

  const prior = Math.max(0, Math.floor(Number(input.priorPlaySeconds) || 0));
  if (prior <= 0 && !progress.zeroMinLaunch) {
    progress.zeroMinLaunch = true;
    dirty = true;
  }

  const day = now.getDay(); // local weekday — never getUTCDay
  if ((day === 0 || day === 6) && !progress.playedWeekend) {
    progress.playedWeekend = true;
    dirty = true;
  }

  if (isNightShiftHour(now.getHours()) && !progress.nightLaunch) {
    progress.nightLaunch = true;
    dirty = true;
  }

  if (input.favorited && gameId && !progress.favoritedAndLaunched) {
    progress.favoritedAndLaunched = true;
    dirty = true;
  }

  if (dirty) writeBountyProgress(userId, progress);
  return progress;
}

/** @deprecated Use trackBountyGameLaunch. */
export function trackBountyConsoleLaunch(
  userId: string,
  consoleSystem: string,
): WeeklyBountyProgress {
  return trackBountyGameLaunch(userId, { consoleSystem });
}

/** Friend DM / quick chat. */
export function trackBountySquadChat(userId: string): WeeklyBountyProgress {
  const weekId = getWeekId();
  const progress = readBountyProgress(userId, weekId);
  if (!progress.squadChat) {
    progress.squadChat = true;
    writeBountyProgress(userId, progress);
  }
  return progress;
}

/** Co-op / netplay session with a friend. */
export function trackBountySquadPlay(userId: string): WeeklyBountyProgress {
  const weekId = getWeekId();
  const progress = readBountyProgress(userId, weekId);
  if (!progress.squadPlay) {
    progress.squadPlay = true;
    writeBountyProgress(userId, progress);
  }
  return progress;
}

/**
 * Legacy helper — marks both chat and play (Phase A Squad Night).
 * Prefer trackBountySquadChat / trackBountySquadPlay.
 */
export function trackBountySquad(userId: string): WeeklyBountyProgress {
  trackBountySquadChat(userId);
  return trackBountySquadPlay(userId);
}

/** Friend request sent. */
export function trackBountyFriendInvite(userId: string): WeeklyBountyProgress {
  const weekId = getWeekId();
  const progress = readBountyProgress(userId, weekId);
  if (!progress.friendInviteSent) {
    progress.friendInviteSent = true;
    writeBountyProgress(userId, progress);
  }
  return progress;
}

/** Favorite a game then launch it (or launch while already favorited). */
export function trackBountyFavoriteLaunch(
  userId: string,
): WeeklyBountyProgress {
  const weekId = getWeekId();
  const progress = readBountyProgress(userId, weekId);
  if (!progress.favoritedAndLaunched) {
    progress.favoritedAndLaunched = true;
    writeBountyProgress(userId, progress);
  }
  return progress;
}

/**
 * Add playtime from a finished session.
 * Updates total playMs, longestSessionMs, and handheldPlayMs when applicable.
 */
export function trackBountyPlayMs(
  userId: string,
  addMs: number,
  opts?: { consoleSystem?: string | null; sessionMs?: number },
): WeeklyBountyProgress {
  const weekId = getWeekId();
  const progress = readBountyProgress(userId, weekId);
  const n = Math.max(0, Math.floor(addMs));
  let dirty = false;
  if (n > 0) {
    progress.playMs += n;
    dirty = true;
    if (opts?.consoleSystem && isHandheldSystem(opts.consoleSystem)) {
      progress.handheldPlayMs += n;
    }
  }
  const session = Math.max(
    0,
    Math.floor(opts?.sessionMs ?? n),
  );
  if (session > progress.longestSessionMs) {
    progress.longestSessionMs = session;
    dirty = true;
  }
  if (dirty) writeBountyProgress(userId, progress);
  return progress;
}

export function markBountyClaimed(
  userId: string,
  medalId: string,
  weekId: string = getWeekId(),
): WeeklyBountyProgress {
  const progress = readBountyProgress(userId, weekId);
  progress.claimed = { ...progress.claimed, [medalId]: true };
  writeBountyProgress(userId, progress);
  return progress;
}

export function isBountyMedalId(id: string): boolean {
  return id.startsWith("bounty-");
}
