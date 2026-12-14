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

/** True when scrape should still hunt for an SGDB (or other) wide hero. */
export function needsPublicBanner(g: {
  bannerRemoteUrl?: string | null;
}): boolean {
  return !hasWideHeroBannerRemote(g.bannerRemoteUrl);
}
