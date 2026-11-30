import {
  searchGamesLibrary,
  upsertUserGame,
  type AppwriteClients,
  type GameLibraryEntry,
} from "@retro-gaming/shared";

type SyncGame = {
  id: string;
  title: string;
  remoteGameId: string | null;
};

async function resolveCatalogEntry(
  clients: AppwriteClients,
  game: SyncGame,
): Promise<GameLibraryEntry | null> {
  if (game.remoteGameId) {
    return {
      id: game.remoteGameId,
      title: game.title,
      console_system: "",
      cover_art_url: null,
      ra_game_id: null,
    };
  }
  try {
    const hits = await searchGamesLibrary(clients, game.title);
    return hits[0] ?? null;
  } catch {
    return null;
  }
}

/**
 * Best-effort Cloud sync for favorites. Requires a `games_library` match
 * (`remoteGameId` or title search). Local favorites still work offline.
 */
export async function syncFavoriteToCloud(
  clients: AppwriteClients | null,
  userId: string,
  game: SyncGame,
  favorite: boolean,
): Promise<string | null> {
  if (!clients || !userId) return null;
  const catalog = await resolveCatalogEntry(clients, game);
  if (!catalog) return null;
  try {
    await upsertUserGame(clients, {
      userId,
      gameId: catalog.id,
      raGameId: catalog.ra_game_id,
      favorite,
    });
    return catalog.id;
  } catch {
    return null;
  }
}

/**
 * Best-effort Cloud sync for last played (+ optional play seconds).
 * Called on play start and on exit.
 */
export async function syncPlayedToCloud(
  clients: AppwriteClients | null,
  userId: string,
  game: SyncGame,
  opts?: { playSecondsAdd?: number; lastPlayedAt?: string },
): Promise<string | null> {
  if (!clients || !userId) return null;
  const catalog = await resolveCatalogEntry(clients, game);
  if (!catalog) return null;
  try {
    await upsertUserGame(clients, {
      userId,
      gameId: catalog.id,
      raGameId: catalog.ra_game_id,
      lastPlayedAt: opts?.lastPlayedAt ?? new Date().toISOString(),
      playSecondsAdd: opts?.playSecondsAdd,
    });
    return catalog.id;
  } catch {
    return null;
  }
}
