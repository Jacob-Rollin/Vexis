/**
 * Display cover for Library / Home / Game Details.
 * Prefer local disk cache (`*-art://` / file:) when present — scrape already
 * paid for it; preferring https remotes caused large-library CDN decode storms
 * while ignoring on-disk art (partner NR class). Then remote, then durable
 * client snapshot (reopen without re-fetch).
 *
 * Exception: `customCoverOverride` — Change Cover must win over remote.
 *
 * Pure paint helper — never write localStorage here. Remembering covers from
 * every Library card render was O(N) sync durable writes on first visit.
 */

import { cachedCoverUrl } from "./gameStaticCache";
import { isLocalCachedArtUrl } from "./localArtUrl";

export { isLocalCachedArtUrl } from "./localArtUrl";

export function displayCoverUrl(game: {
  id?: string;
  coverArtUrl?: string | null;
  coverRemoteUrl?: string | null;
  customCoverOverride?: boolean | null;
}): string | null {
  const remote = game.coverRemoteUrl?.trim() || "";
  const local = game.coverArtUrl?.trim() || "";
  // Manual Change Cover stores local `*-art://` and leaves remote for web sync.
  if (game.customCoverOverride) {
    return local || remote || (game.id ? cachedCoverUrl(game.id) : null);
  }
  // Prefer on-disk / protocol cache over https when scrape already cached it.
  if (isLocalCachedArtUrl(local)) return local;
  if (remote) return remote;
  if (local) return local;
  if (game.id) return cachedCoverUrl(game.id);
  return null;
}

/**
 * Home / Library hover ambient — local banner cache only.
 * Never paints bannerRemoteUrl (Worker burn) or dual-decode remote heroes.
 * Pure — no durable writes (highlight effects own rememberGameBanner).
 */
export function displayLocalBannerUrl(game: {
  id?: string;
  bannerArtUrl?: string | null;
  bannerRemoteUrl?: string | null;
}): string | null {
  const local = (game.bannerArtUrl || "").trim();
  if (isLocalCachedArtUrl(local)) return local;
  // Do not resurrect static-cache banners when the shelf row has no local —
  // rematch / Refresh heal nulls bannerArtUrl; a stale Named_Titles *-art://
  // in static cache would re-stick Home/Details after 0.2.107 (RGU-472).
  return null;
}

/** True when this library row came from (or matches) the Vexis Store catalog. */
export function isStoreLibraryGame(game: {
  metadataSource?: string | null;
}): boolean {
  return (game.metadataSource || "").trim().toLowerCase() === "[REDACTED]-store";
}
