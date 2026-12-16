/**
 * Durable client cache for static game details / cover URLs (Home, Library,
 * Game Details). RA unlock progress stays on short TTL elsewhere.
 * Keyed by library game id — never cross-user.
 */

import {
  readDurableJson,
  writeDurableJson,
} from "@retro-gaming/shared";

export type GameStaticSnapshot = {
  gameId: string;
  title?: string | null;
  coverUrl?: string | null;
  bannerUrl?: string | null;
  developer?: string | null;
  publisher?: string | null;
  genre?: string | null;
  year?: string | null;
  description?: string | null;
  raGameId?: number | null;
  screenshotUrls?: string[] | null;
};

const NS = "gameStatic";

export function readGameStaticCache(gameId: string): GameStaticSnapshot | null {
  const id = String(gameId || "").trim();
  if (!id) return null;
  const hit = readDurableJson<GameStaticSnapshot>(NS, id);
  if (!hit || hit.gameId !== id) return null;
  return hit;
}

export function writeGameStaticCache(snapshot: GameStaticSnapshot): void {
  const id = String(snapshot.gameId || "").trim();
  if (!id) return;
  const prev = readGameStaticCache(id);
  writeDurableJson(
    NS,
    {
      ...prev,
      ...snapshot,
      gameId: id,
      // Prefer non-empty fields so partial updates don't wipe art.
      coverUrl: snapshot.coverUrl || prev?.coverUrl || null,
      bannerUrl: snapshot.bannerUrl || prev?.bannerUrl || null,
      title: snapshot.title || prev?.title || null,
      developer: snapshot.developer || prev?.developer || null,
      publisher: snapshot.publisher || prev?.publisher || null,
      genre: snapshot.genre || prev?.genre || null,
      year: snapshot.year || prev?.year || null,
      description: snapshot.description || prev?.description || null,
      raGameId:
        snapshot.raGameId != null && snapshot.raGameId > 0
          ? snapshot.raGameId
          : prev?.raGameId ?? null,
      screenshotUrls:
        snapshot.screenshotUrls?.length
          ? snapshot.screenshotUrls
          : prev?.screenshotUrls ?? null,
    },
    id,
  );
}

/** Remember a resolved cover so scroll/reopen skips re-deriving from network. */
export function rememberGameCover(
  gameId: string,
  coverUrl: string | null | undefined,
): void {
  const url = (coverUrl || "").trim();
  if (!url) return;
  const id = String(gameId || "").trim();
  if (!id) return;
  // Skip-if-unchanged — callers may fire from highlight effects often.
  const prev = readGameStaticCache(id);
  if (prev?.coverUrl?.trim() === url) return;
  writeGameStaticCache({ gameId: id, coverUrl: url });
}

/** Drop cached cover (Clear Cover) so stale Change Cover art does not linger. */
export function forgetGameCover(gameId: string): void {
  const id = String(gameId || "").trim();
  if (!id) return;
  const prev = readGameStaticCache(id);
  if (!prev) return;
  writeDurableJson(NS, { ...prev, gameId: id, coverUrl: null }, id);
}

export function cachedCoverUrl(gameId: string): string | null {
  return readGameStaticCache(gameId)?.coverUrl?.trim() || null;
}

/** Remember a local banner URL for Home/Library reopen (skip https). */
export function rememberGameBanner(
  gameId: string,
  bannerUrl: string | null | undefined,
): void {
  const url = (bannerUrl || "").trim();
  if (!url || /^https?:\/\//i.test(url)) return;
  const id = String(gameId || "").trim();
  if (!id) return;
  const prev = readGameStaticCache(id);
  if (prev?.bannerUrl?.trim() === url) return;
  writeGameStaticCache({ gameId: id, bannerUrl: url });
}

/** Drop cached banner (soft-reject / rematch) so Named_Titles do not linger. */
export function forgetGameBanner(gameId: string): void {
  const id = String(gameId || "").trim();
  if (!id) return;
  const prev = readGameStaticCache(id);
  if (!prev?.bannerUrl) return;
  writeDurableJson(NS, { ...prev, gameId: id, bannerUrl: null }, id);
}

export function cachedBannerUrl(gameId: string): string | null {
  return readGameStaticCache(gameId)?.bannerUrl?.trim() || null;
}
