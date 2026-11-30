import type { ProfileStatus } from "@retro-gaming/shared";

/** Manual presence choices (In Game is automatic on Play only). */
export type PresenceChoice = "online" | "away" | "offline";

/** How Away was entered — manual never auto-swaps; idle resumes on input. */
export type AwaySource = "manual" | "idle";

type StoredPresence = {
  choice: PresenceChoice;
  awaySource: AwaySource | null;
};

const KEY = (userId: string) => `vexis.presencePreference.${userId}`;

function readStored(userId: string): StoredPresence | null {
  try {
    const raw = window.localStorage.getItem(KEY(userId));
    if (!raw) return null;
    // Legacy: bare "online" | "away" | "offline"
    if (raw === "online" || raw === "away" || raw === "offline") {
      return {
        choice: raw,
        awaySource: raw === "away" ? "manual" : null,
      };
    }
    const parsed = JSON.parse(raw) as Partial<StoredPresence>;
    if (
      parsed.choice === "online" ||
      parsed.choice === "away" ||
      parsed.choice === "offline"
    ) {
      const awaySource =
        parsed.choice === "away"
          ? parsed.awaySource === "idle" || parsed.awaySource === "manual"
            ? parsed.awaySource
            : "manual"
          : null;
      return { choice: parsed.choice, awaySource };
    }
  } catch {
    // ignore
  }
  return null;
}

function writeStored(userId: string, value: StoredPresence): void {
  try {
    window.localStorage.setItem(KEY(userId), JSON.stringify(value));
  } catch {
    // ignore
  }
}

export function getPresencePreference(
  userId: string,
  remoteStatus: ProfileStatus,
): PresenceChoice {
  if (remoteStatus === "offline") return "offline";
  if (remoteStatus === "in_game") return "online";
  return readStored(userId)?.choice ?? "online";
}

export function getAwaySource(userId: string): AwaySource | null {
  const stored = readStored(userId);
  if (!stored || stored.choice !== "away") return null;
  return stored.awaySource ?? "manual";
}

/** True when the user explicitly chose Away — idle timers must not change it. */
export function isManualAway(userId: string): boolean {
  return getAwaySource(userId) === "manual";
}

export function setPresencePreference(
  userId: string,
  choice: PresenceChoice,
  opts?: { awaySource?: AwaySource | null },
): void {
  const awaySource =
    choice === "away"
      ? opts?.awaySource === "idle"
        ? "idle"
        : "manual"
      : null;
  writeStored(userId, { choice, awaySource });
}
