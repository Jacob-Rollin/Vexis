/**
 * Apply Phase-1 Store catalog cover URLs onto installed library rows so
 * Library / Home / Game Details match Store art (not ROM-extension placeholders).
 * Pure helpers — Electron catalog IO lives in store-catalog-load.ts.
 */

import path from "node:path";
import { cleanRomTitle } from "@retro-gaming/shared/roms/cleanTitle";
import { httpsArtUrl } from "@retro-gaming/shared/roms/gameMetadata";
import type { StoreCatalogEntry } from "./store-install";

export type StoreCoverGame = {
  id: string;
  title: string;
  filePath: string;
  coverArtUrl: string | null;
  coverRemoteUrl: string | null;
  developer: string | null;
  publisher: string | null;
  metadataSource: string | null;
  customCoverOverride: boolean;
};

export function matchCatalogEntryForGame(
  game: Pick<StoreCoverGame, "filePath" | "title">,
  catalog: StoreCatalogEntry[],
): StoreCatalogEntry | null {
  const base = path.basename(game.filePath).toLowerCase();
  const titleWant = game.title.trim().toLowerCase();
  return (
    catalog.find((e) => e.romFilename.toLowerCase() === base) ||
    catalog.find((e) => e.title.toLowerCase() === titleWant) ||
    catalog.find(
      (e) => cleanRomTitle(e.romFilename).toLowerCase() === titleWant,
    ) ||
    null
  );
}

/**
 * Fill covers from the Store catalog. Never overrides a user custom cover.
 * Returns games (possibly mutated copies) and whether anything changed.
 */
export function applyStoreCatalogCovers<T extends StoreCoverGame>(
  games: T[],
  catalog: StoreCatalogEntry[],
): { games: T[]; changed: boolean } {
  if (catalog.length === 0) return { games, changed: false };
  let changed = false;
  const next = games.map((game) => {
    if (game.customCoverOverride) return game;
    const entry = matchCatalogEntryForGame(game, catalog);
    if (!entry) return game;
    // Bundled `/store-covers/…` first — httpsArtUrl/raMediaUrl would rewrite
    // those paths onto the RA CDN (breaks COEP / Store+Library art).
    const raw = (entry.coverUrl || "").trim();
    const cover =
      (/^\/store-covers\/[A-Za-z0-9._/-]+$/.test(raw) ? raw : null) ||
      httpsArtUrl(raw);
    if (!cover) return game;

    // Store/homebrew titles always use catalog art so Library / Store / details match.
    const needsCover =
      game.coverArtUrl !== cover || game.coverRemoteUrl !== cover;
    const needsSource = game.metadataSource !== "vexis-store";
    const needsMeta =
      (!game.developer && Boolean(entry.developer)) ||
      (!game.publisher && Boolean(entry.publisher || entry.developer));

    if (!needsCover && !needsSource && !needsMeta) return game;

    changed = true;
    return {
      ...game,
      coverArtUrl: cover,
      coverRemoteUrl: cover,
      metadataSource: "vexis-store",
      developer: game.developer || entry.developer || null,
      publisher:
        game.publisher || entry.publisher || entry.developer || null,
    };
  });
  return { games: next, changed };
}
