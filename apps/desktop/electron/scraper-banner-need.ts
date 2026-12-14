/**
 * Pure scrape-gate for Home heroes (RGU-470).
 * Named_Titles remotes are title screens — must not satisfy "has public banner".
 * Kept free of Electron / workspace package imports so unit tests run under
 * `--experimental-strip-types`.
 */

export function isTitleScreenBannerRemote(
  url: string | null | undefined,
): boolean {
  const raw = typeof url === "string" ? url.trim() : "";
  if (!raw) return false;
  return /Named_Titles/i.test(raw);
}

export function hasWideHeroBannerRemote(
  url: string | null | undefined,
): boolean {
  const raw = typeof url === "string" ? url.trim() : "";
  if (!raw || !/^https?:\/\//i.test(raw)) return false;
  return !isTitleScreenBannerRemote(raw);
}

/**
 * True when scrape should still hunt for / cache an SGDB (or other) wide hero.
 *
 * Named_Titles / missing remotes always need work. A wide remote with no local
 * disk protocol URL also needs enrich — rematch can keep SGDB remote while
 * nulling bannerArtUrl; Refresh used to skip those rows (RGU-472).
 */
export function needsPublicBanner(g: {
  bannerRemoteUrl?: string | null;
  bannerArtUrl?: string | null;
}): boolean {
  if (!hasWideHeroBannerRemote(g.bannerRemoteUrl)) return true;
  const local = typeof g.bannerArtUrl === "string" ? g.bannerArtUrl.trim() : "";
  if (!local) return true;
  // https left in the local slot = unfinished cache; keep scraping.
  if (/^https?:\/\//i.test(local)) return true;
  return false;
}
