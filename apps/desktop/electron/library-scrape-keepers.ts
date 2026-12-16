import { collapseLibraryMultiFileSets } from "@retro-gaming/shared/roms/libraryDisplay";

/**
 * Ids that should receive Worker/SGDB/RA scrape — same soft filter as Library
 * tiles (`collapseLibraryMultiFileSets`). Junk Track bins stay in the JSON
 * shelf but must not burn metadata slots.
 */
export function libraryScrapeKeeperIds(
  games: Array<{ id: string; filePath: string; extension: string }>,
): Set<string> {
  return new Set(
    collapseLibraryMultiFileSets(games)
      .map((g) => String(g.id || "").trim())
      .filter(Boolean),
  );
}
