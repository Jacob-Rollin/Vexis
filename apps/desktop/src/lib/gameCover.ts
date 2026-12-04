/**
 * Display cover for Library / Home / Game Details.
 * Prefer public remote (Store catalog / scrape), then local cached art,
 * then durable client snapshot (reopen/scroll without re-fetch).
 */

import { cachedCoverUrl, rememberGameCover } from "./gameStaticCache";

export function displayCoverUrl(game: {
  id?: string;
  coverArtUrl?: string | null;
  coverRemoteUrl?: string | null;
}): string | null {
  const remote = game.coverRemoteUrl?.trim() || "";
  const local = game.coverArtUrl?.trim() || "";
  const fromGame = remote || local || null;
  if (fromGame) {
    if (game.id) rememberGameCover(game.id, fromGame);
    return fromGame;
  }
  if (game.id) return cachedCoverUrl(game.id);
  return null;
}

/** True when this library row came from (or matches) the Vexis Store catalog. */
export function isStoreLibraryGame(game: {
  metadataSource?: string | null;
}): boolean {
  return (game.metadataSource || "").trim().toLowerCase() === "vexis-store";
}
