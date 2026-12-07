/**
 * Soft-fill missing Cloud shelf covers from Worker `/api/game-metadata`.
 * Heals display immediately on web/mobile when `user_games.cover_art_url` is empty
 * (desktop had local `vexis-art://` only when the row was first synced).
 */

import {
  httpsArtUrl,
  isMangledRaCoverUrl,
  upsertUserGame,
  type AppwriteClients,
  type UserGameShelfItem,
} from "@retro-gaming/shared";
import { fetchGameMetadata } from "./game-metadata";

const inflight = new Map<string, Promise<string | null>>();

function shelfKey(item: UserGameShelfItem): string {
  return `${item.id}|${item.title}|${item.console_system}`;
}

function isRaImagesCover(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const u = new URL(url);
    return (
      /(^|\.)retroachievements\.org$/i.test(u.hostname) &&
      /^\/Images\//i.test(u.pathname)
    );
  } catch {
    return false;
  }
}

async function lookupCoverUrl(
  item: UserGameShelfItem,
): Promise<string | null> {
  const rawMangled = isMangledRaCoverUrl(item.cover_art_url);
  const existing = httpsArtUrl(item.cover_art_url);
  // Prefer a proper RA /Images/ seed. Soft-fill when empty, mangled, or when
  // Convex stuck a non-RA CDN (SGDB/etc.) that browsers may fail to paint.
  if (existing && !rawMangled && isRaImagesCover(existing)) {
    return existing;
  }

  const key = shelfKey(item);
  const pending = inflight.get(key);
  if (pending) return pending;

  const task = (async () => {
    const meta = await fetchGameMetadata(
      {
        title: item.title,
        system: item.console_system || undefined,
        raGameId: item.ra_game_id ?? undefined,
      },
      // Bust durable stickiness when Convex cover was empty/mangled/non-RA.
      !existing || rawMangled || !isRaImagesCover(existing)
        ? { bypassCache: true }
        : undefined,
    );
    const found = httpsArtUrl(meta.coverUrl);
    const hasSystemOrRa =
      !!(item.console_system && item.console_system.trim()) ||
      item.ra_game_id != null;
    // System/ra scoped lookups must land RA /Images/ — never persist SGDB
    // title collisions (MK64 checkered remake, KI reboot, etc.).
    if (hasSystemOrRa) {
      if (found && isRaImagesCover(found)) return found;
      return existing && isRaImagesCover(existing) ? existing : null;
    }
    if (found && (isRaImagesCover(found) || !isRaImagesCover(existing))) {
      return found;
    }
    return existing && !rawMangled ? existing : found;
  })().finally(() => {
    inflight.delete(key);
  });

  inflight.set(key, task);
  return task;
}

/**
 * Returns a new shelf array with Worker covers filled where Cloud was empty.
 * Optionally persists onto `user_games` for the signed-in owner.
 */
export async function enrichShelfCovers(
  items: UserGameShelfItem[],
  opts?: {
    clients?: AppwriteClients | null;
    userId?: string | null;
    persist?: boolean;
  },
): Promise<UserGameShelfItem[]> {
  if (!items.length) return items;

  const next = items.slice();
  const missingIdx = next
    .map((item, i) => {
      const healed = httpsArtUrl(item.cover_art_url);
      if (!healed || isMangledRaCoverUrl(item.cover_art_url)) return i;
      // Also refresh non-RA seeds so soft-fill can land RA /Images/ art.
      if (!isRaImagesCover(healed)) return i;
      return -1;
    })
    .filter((i) => i >= 0);

  if (missingIdx.length === 0) return next;

  await Promise.all(
    missingIdx.map(async (i) => {
      const item = next[i]!;
      const cover = await lookupCoverUrl(item);
      if (!cover) return;
      next[i] = { ...item, cover_art_url: cover };

      if (opts?.persist && opts.clients && opts.userId) {
        try {
          await upsertUserGame(opts.clients, {
            userId: opts.userId,
            gameId: item.id,
            raGameId: item.ra_game_id,
            title: item.title,
            consoleSystem: item.console_system,
            coverArtUrl: cover,
            bannerArtUrl: httpsArtUrl(item.banner_art_url) ?? undefined,
          });
        } catch {
          // Display still works; Cloud write is best-effort.
        }
      }
    }),
  );

  return next;
}
