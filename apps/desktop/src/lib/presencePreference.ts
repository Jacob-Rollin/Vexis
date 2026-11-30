import type { ProfileStatus } from "@retro-gaming/shared";

/** Manual presence choices (In Game is automatic on Play only). */
export type PresenceChoice = "online" | "away" | "offline";

const KEY = (userId: string) => `vexis.presencePreference.${userId}`;

export function getPresencePreference(
  userId: string,
  remoteStatus: ProfileStatus,
): PresenceChoice {
  if (remoteStatus === "offline") return "offline";
  if (remoteStatus === "in_game") return "online";
  try {
    const raw = window.localStorage.getItem(KEY(userId));
    if (raw === "online" || raw === "away" || raw === "offline") return raw;
  } catch {
    // ignore
  }
  return "online";
}

export function setPresencePreference(
  userId: string,
  choice: PresenceChoice,
): void {
  try {
    window.localStorage.setItem(KEY(userId), choice);
  } catch {
    // ignore
  }
}
