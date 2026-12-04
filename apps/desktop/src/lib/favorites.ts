import type { AppwriteClients } from "@retro-gaming/shared";
import { getConvexReactClient } from "./convex-client";
import { syncShelfGameToConvex } from "./convexUserGames";
import { syncFavoriteToCloud } from "./userGamesSync";

const KEY_PREFIX = "vexis.favorites.";

function storageKey(userId: string): string {
  return `${KEY_PREFIX}${userId}`;
}

export function listFavorites(userId: string): string[] {
  if (!userId || typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === "string");
  } catch {
    return [];
  }
}

export function isFavorite(userId: string, gameId: string): boolean {
  return listFavorites(userId).includes(gameId);
}

export function toggleFavorite(userId: string, gameId: string): string[] {
  const current = listFavorites(userId);
  const next = current.includes(gameId)
    ? current.filter((id) => id !== gameId)
    : [...current, gameId];
  window.localStorage.setItem(storageKey(userId), JSON.stringify(next));
  return next;
}

/** Local toggle + best-effort Appwrite `user_games` sync. */
export async function toggleFavoriteAndSync(
  clients: AppwriteClients | null,
  userId: string,
  game: {
    id: string;
    title: string;
    remoteGameId: string | null;
    consoleSystem?: string | null;
    raGameId?: number | null;
    coverRemoteUrl?: string | null;
    bannerRemoteUrl?: string | null;
    coverArtUrl?: string | null;
    bannerArtUrl?: string | null;
  },
): Promise<string[]> {
  const next = toggleFavorite(userId, game.id);
  const favorited = next.includes(game.id);
  void syncFavoriteToCloud(clients, userId, game, favorited);
  // Convex is the live shelf SoT after Appwrite hard-cut.
  void syncShelfGameToConvex(getConvexReactClient(), game, {
    isFavorite: favorited,
  });
  return next;
}
