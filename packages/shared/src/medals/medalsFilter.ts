import type { MedalCatalogEntry } from "../types";

export type MedalsFilter =
  | "all"
  | "unlocked"
  | "locked"
  | "system"
  | "games";

/** Whether a catalog row belongs in the active Medals filter tab. */
export function matchesMedalsFilter(
  medal: Pick<MedalCatalogEntry, "id" | "unlock_type">,
  filter: MedalsFilter,
  unlockedIds: ReadonlySet<string>,
): boolean {
  // Weekly bounties never appear on profile Medals (any filter).
  if (medal.id.startsWith("bounty-")) return false;
  const owned = unlockedIds.has(medal.id);
  switch (filter) {
    case "unlocked":
      return owned;
    case "locked":
      return !owned;
    case "system":
      return medal.unlock_type === "system";
    case "games":
      return medal.unlock_type === "game";
    default:
      return true;
  }
}
