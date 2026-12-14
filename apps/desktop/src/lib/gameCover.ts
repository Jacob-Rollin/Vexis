/**
 * Display cover for Library / Home / Game Details.
 * Prefer public remote (Store catalog / scrape), then local cached art,
 * then durable client snapshot (reopen/scroll without re-fetch).
 *
 * Exception: `customCoverOverride` — Change Cover must win over remote.
 */

import {
  cachedCoverUrl,
  rememberGameBanner,
  rememberGameCover,
} from "./gameStaticCache";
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
  // Prefer local whenever override is set so the pick actually paints.
  const fromGame = game.customCoverOverride
    ? local || remote || null
    : remote || local || null;
  if (fromGame) {
    if (game.id) rememberGameCover(game.id, fromGame);
    return fromGame;
  }
  if (game.id) return cachedCoverUrl(game.id);
  return null;
}

/**
 * Home / Library hover ambient — local banner cache only.
 * Never paints bannerRemoteUrl (Worker burn) or dual-decode remote heroes.
 */
export function displayLocalBannerUrl(game: {
  id?: string;
  bannerArtUrl?: string | null;
  bannerRemoteUrl?: string | null;
}): string | null {
  const local = (game.bannerArtUrl || "").trim();
  if (isLocalCachedArtUrl(local)) {
    if (game.id) rememberGameBanner(game.id, local);
    return local;
  }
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
