import type { MedalCatalogEntry } from "../types";

/**
 * Mirror `RETIRED_SYSTEM_MEDAL_IDS` — avoid importing catalog.ts so Node
 * strip-types unit tests stay extension-light (no catalog → filter cycle).
 */
const RETIRED_SYSTEM_IDS = new Set(["sys_dj_mode"]);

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
  // Retired / never-shipped (e.g. DJ Mode) — never advertise as locked.
  // Owned rows may still show under Unlocked if somehow awarded historically.
  if (RETIRED_SYSTEM_IDS.has(medal.id) && !owned) return false;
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
