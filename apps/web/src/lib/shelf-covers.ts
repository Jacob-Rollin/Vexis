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

async function lookupCoverUrl(
  item: UserGameShelfItem,
): Promise<string | null> {
  const rawMangled = isMangledRaCoverUrl(item.cover_art_url);
  const existing = httpsArtUrl(item.cover_art_url);
  // httpsArtUrl rewrites mangled media…/NNNN.png → /Images/NNNN.png. Prefer
  // healed URL when the source was already a proper Images/ path; still
  // soft-fill when empty or when Convex stored the 404 mangled shape.
  if (existing && !rawMangled) {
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
      // Bust durable stickiness when Convex cover was empty/mangled.
      !existing || rawMangled ? { bypassCache: true } : undefined,
    );
    return httpsArtUrl(meta.coverUrl) || existing;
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
    .map((item, i) =>
      !httpsArtUrl(item.cover_art_url) || isMangledRaCoverUrl(item.cover_art_url)
        ? i
        : -1,
    )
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
