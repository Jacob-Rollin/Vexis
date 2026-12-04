/**
 * Pure helper: which scrape fields should push `library:game-updated`.
 * Kept free of Electron so unit tests can cover the cold-details broadcast.
 */

export type ScrapeUiGame = {
  coverArtUrl?: string | null;
  coverRemoteUrl?: string | null;
  bannerArtUrl?: string | null;
  bannerRemoteUrl?: string | null;
  titleScreenUrl?: string | null;
  raGameId?: number | null;
  title?: string | null;
  customCoverOverride?: boolean | null;
  developer?: string | null;
  publisher?: string | null;
  genre?: string | null;
  year?: string | null;
  description?: string | null;
  screenshotUrls?: string[] | null;
};

function shotKey(urls: string[] | null | undefined): string {
  if (!Array.isArray(urls) || urls.length === 0) return "";
  return urls
    .filter((u) => typeof u === "string" && u.trim())
    .map((u) => u.trim())
    .join("|");
}

/**
 * True when the renderer must merge the updated row.
 * Includes Game Details fields (studio copy + screenshots) — the prior
 * shelf-only gate left DETAILS / screenshots stuck after cold scrapes.
 * Library/Home cards memo on cover URLs, so details-only IPC is cheap.
 */
export function libraryUiChanged(
  before: ScrapeUiGame | null | undefined,
  updated: ScrapeUiGame,
): boolean {
  if (!before) return true;
  return (
    before.coverArtUrl !== updated.coverArtUrl ||
    before.coverRemoteUrl !== updated.coverRemoteUrl ||
    before.bannerArtUrl !== updated.bannerArtUrl ||
    before.bannerRemoteUrl !== updated.bannerRemoteUrl ||
    before.titleScreenUrl !== updated.titleScreenUrl ||
    before.raGameId !== updated.raGameId ||
    before.title !== updated.title ||
    before.customCoverOverride !== updated.customCoverOverride ||
    before.developer !== updated.developer ||
    before.publisher !== updated.publisher ||
    before.genre !== updated.genre ||
    before.year !== updated.year ||
    before.description !== updated.description ||
    shotKey(before.screenshotUrls) !== shotKey(updated.screenshotUrls)
  );
}
