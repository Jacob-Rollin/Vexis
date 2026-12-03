/**
 * Display cover for Library / Home / Game Details.
 * Prefer public remote (Store catalog / scrape), then local cached art.
 */

export function displayCoverUrl(game: {
  coverArtUrl?: string | null;
  coverRemoteUrl?: string | null;
}): string | null {
  const remote = game.coverRemoteUrl?.trim() || "";
  const local = game.coverArtUrl?.trim() || "";
  if (remote) return remote;
  if (local) return local;
  return null;
}

/** True when this library row came from (or matches) the Vexis Store catalog. */
export function isStoreLibraryGame(game: {
  metadataSource?: string | null;
}): boolean {
  return (game.metadataSource || "").trim().toLowerCase() === "vexis-store";
}
