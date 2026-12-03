/**
 * Weekly Bounties — fixed trio, Tuesday-UTC week boundary.
 * Progress is local only; claim via awardMedal + awardKey = `${slug}:${weekId}`.
 */

export const BOUNTY_MEDAL_IDS = [
  "bounty-console-hopper",
  "bounty-squad-night",
  "bounty-dedicated-player",
] as const;

export type BountyMedalId = (typeof BOUNTY_MEDAL_IDS)[number];

export type WeeklyBountyDef = {
  id: BountyMedalId;
  title: string;
  description: string;
  /** Catalog medal id (stable across weeks). */
  medalId: BountyMedalId;
  vx: number;
  /** Progress target units. */
  goal: number;
  kind: "consoles" | "squad" | "playMs";
};

/** Fixed three challenges — same definitions every week (v1). */
export const WEEKLY_BOUNTIES: readonly WeeklyBountyDef[] = [
  {
    id: "bounty-console-hopper",
    title: "Console Hopper",
    description: "Launch games on 2 different consoles this week.",
    medalId: "bounty-console-hopper",
    vx: 40,
    goal: 2,
    kind: "consoles",
  },
  {
    id: "bounty-squad-night",
    title: "Squad Night",
    description: "Play or chat with a friend this week.",
    medalId: "bounty-squad-night",
    vx: 50,
    goal: 1,
    kind: "squad",
  },
  {
    id: "bounty-dedicated-player",
    title: "Dedicated Player",
    description: "Play for 45 minutes this week.",
    medalId: "bounty-dedicated-player",
    vx: 45,
    goal: 45 * 60 * 1000,
    kind: "playMs",
  },
] as const;

export type WeeklyBountyProgress = {
  weekId: string;
  /** Distinct console system ids launched this week. */
  consoles: string[];
  squad: boolean;
  playMs: number;
  /** medalId → claimed for this weekId. */
  claimed: Record<string, boolean>;
};

const TUESDAY = 2; // Date.getUTCDay()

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

/** Fixed trio for the given week (definitions do not rotate in v1). */
export function getWeeklyBounties(_weekId?: string): readonly WeeklyBountyDef[] {
  return WEEKLY_BOUNTIES;
}

export function bountyAwardKey(medalId: string, weekId: string): string {
  return `${medalId}:${weekId}`;
}

export function emptyBountyProgress(weekId: string): WeeklyBountyProgress {
  return {
    weekId,
    consoles: [],
    squad: false,
    playMs: 0,
    claimed: {},
  };
}

export function bountyProgressValue(
  def: WeeklyBountyDef,
  progress: WeeklyBountyProgress,
): number {
  switch (def.kind) {
    case "consoles":
      return progress.consoles.length;
    case "squad":
      return progress.squad ? 1 : 0;
    case "playMs":
      return progress.playMs;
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
  if (def.kind === "consoles") {
    return `${Math.min(progress.consoles.length, def.goal)}/${def.goal} Consoles`;
  }
  if (def.kind === "squad") {
    return progress.squad ? "1/1 Squad" : "0/1 Squad";
  }
  const mins = Math.floor(progress.playMs / 60_000);
  return `${Math.min(mins, 45)}/45 Mins`;
}

export function bountyStorageKey(userId: string, weekId: string): string {
  return `vexis.weeklyBounty.${userId}.${weekId}`;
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
    const parsed = JSON.parse(raw) as Partial<WeeklyBountyProgress>;
    if (parsed.weekId && parsed.weekId !== weekId) {
      return emptyBountyProgress(weekId);
    }
    const consoles = Array.isArray(parsed.consoles)
      ? [
          ...new Set(
            parsed.consoles.filter(
              (c): c is string => typeof c === "string" && c.trim().length > 0,
            ),
          ),
        ]
      : [];
    return {
      weekId,
      consoles,
      squad: Boolean(parsed.squad),
      playMs: Math.max(0, Math.floor(Number(parsed.playMs) || 0)),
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

/** Record a console launch for Console Hopper. */
export function trackBountyConsoleLaunch(
  userId: string,
  consoleSystem: string,
): WeeklyBountyProgress {
  const weekId = getWeekId();
  const progress = readBountyProgress(userId, weekId);
  const id = consoleSystem.trim();
  if (!id) return progress;
  if (!progress.consoles.includes(id)) {
    progress.consoles = [...progress.consoles, id];
    writeBountyProgress(userId, progress);
  }
  return progress;
}

/** Mark Squad Night (friend chat or co-op). */
export function trackBountySquad(userId: string): WeeklyBountyProgress {
  const weekId = getWeekId();
  const progress = readBountyProgress(userId, weekId);
  if (!progress.squad) {
    progress.squad = true;
    writeBountyProgress(userId, progress);
  }
  return progress;
}

/** Add playtime ms for Dedicated Player. */
export function trackBountyPlayMs(
  userId: string,
  addMs: number,
): WeeklyBountyProgress {
  const weekId = getWeekId();
  const progress = readBountyProgress(userId, weekId);
  const n = Math.max(0, Math.floor(addMs));
  if (n > 0) {
    progress.playMs += n;
    writeBountyProgress(userId, progress);
  }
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
