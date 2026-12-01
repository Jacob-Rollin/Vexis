import {
  listUserGames,
  searchGamesLibrary,
  upsertUserGame,
  type AppwriteClients,
  type GameLibraryEntry,
} from "@retro-gaming/shared";

type SyncGame = {
  id: string;
  title: string;
  consoleSystem?: string | null;
  remoteGameId: string | null;
  raGameId?: number | null;
  /** Public http(s) cover for web shelf (Libretro raw / catalog). */
  coverRemoteUrl?: string | null;
  bannerRemoteUrl?: string | null;
  coverArtUrl?: string | null;
  bannerArtUrl?: string | null;
  customCoverOverride?: boolean;
  developer?: string | null;
  publisher?: string | null;
  genre?: string | null;
  year?: string | null;
  description?: string | null;
  screenshotUrls?: string[];
};

/** Stable Cloud `game_id` when no `games_library` row exists (fits string(36)). */
export function localUserGameId(localId: string): string {
  const cleaned = localId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 32);
  return `loc_${cleaned || "unknown"}`.slice(0, 36);
}

function publicArtUrl(
  remote: string | null | undefined,
  localOrRemote: string | null | undefined,
): string | null {
  if (remote && /^https?:\/\//i.test(remote)) return remote.slice(0, 2048);
  if (localOrRemote && /^https?:\/\//i.test(localOrRemote)) {
    return localOrRemote.slice(0, 2048);
  }
  return null;
}

async function resolveCatalogEntry(
  clients: AppwriteClients,
  game: SyncGame,
): Promise<GameLibraryEntry | null> {
  if (game.remoteGameId) {
    return {
      id: game.remoteGameId,
      title: game.title,
      console_system: game.consoleSystem || "",
      cover_art_url: publicArtUrl(game.coverRemoteUrl, game.coverArtUrl),
      ra_game_id: game.raGameId ?? null,
    };
  }
  try {
    const hits = await searchGamesLibrary(clients, game.title);
    return hits[0] ?? null;
  } catch {
    return null;
  }
}

function syncPayload(
  game: SyncGame,
  catalog: GameLibraryEntry | null,
): {
  gameId: string;
  raGameId: number | null;
  title: string;
  consoleSystem: string;
  coverArtUrl: string | null;
  bannerArtUrl: string | null;
} {
  const cover =
    publicArtUrl(game.coverRemoteUrl, game.coverArtUrl) ||
    catalog?.cover_art_url ||
    null;
  const banner = publicArtUrl(game.bannerRemoteUrl, game.bannerArtUrl);
  return {
    gameId: catalog?.id ?? localUserGameId(game.id),
    raGameId: game.raGameId ?? catalog?.ra_game_id ?? null,
    title: (catalog?.title || game.title || "Unknown").slice(0, 256),
    consoleSystem: (
      catalog?.console_system ||
      game.consoleSystem ||
      ""
    ).slice(0, 64),
    coverArtUrl: cover,
    bannerArtUrl: banner,
  };
}

/**
 * Push scraped public cover/banner URLs onto an existing `user_games` row
 * without bumping `last_played_at` or changing favorite. Used when background
 * scrape fills `coverRemoteUrl` after the initial favorite/play sync.
 */
export async function syncGameArtToCloud(
  clients: AppwriteClients | null,
  userId: string,
  game: SyncGame,
): Promise<string | null> {
  if (!clients || !userId) return null;
  const cover = publicArtUrl(game.coverRemoteUrl, game.coverArtUrl);
  const banner = publicArtUrl(game.bannerRemoteUrl, game.bannerArtUrl);
  const hasHubMeta = Boolean(
    game.developer ||
      game.publisher ||
      game.genre ||
      game.year ||
      game.description ||
      (game.screenshotUrls && game.screenshotUrls.length) ||
      game.customCoverOverride,
  );
  if (!cover && !banner && !hasHubMeta) return null;

  const catalog = await resolveCatalogEntry(clients, game);
  const payload = syncPayload(game, catalog);
  const localId = localUserGameId(game.id);

  try {
    const rows = await listUserGames(clients, userId, 100);
    const row = rows.find(
      (r) =>
        r.game_id === payload.gameId ||
        r.game_id === localId ||
        (game.remoteGameId != null && r.game_id === game.remoteGameId),
    );
    if (!row) return null;

    await upsertUserGame(clients, {
      userId,
      gameId: row.game_id,
      raGameId: payload.raGameId,
      title: payload.title,
      consoleSystem: payload.consoleSystem,
      coverArtUrl: game.customCoverOverride ? undefined : payload.coverArtUrl,
      bannerArtUrl: payload.bannerArtUrl,
      customCoverOverride: game.customCoverOverride ?? false,
      developer: game.developer ?? null,
      publisher: game.publisher ?? null,
      genre: game.genre ?? null,
      year: game.year ?? null,
      description: game.description ?? null,
      screenshotUrls: game.screenshotUrls ?? null,
    });
    return row.game_id;
  } catch {
    return null;
  }
}

/**
 * Best-effort Cloud sync for favorites. Prefers `games_library` match;
 * otherwise writes a local-scoped row with denormalized title/cover so the
 * web shelf can still show art.
 */
export async function syncFavoriteToCloud(
  clients: AppwriteClients | null,
  userId: string,
  game: SyncGame,
  favorite: boolean,
): Promise<string | null> {
  if (!clients || !userId) return null;
  const catalog = await resolveCatalogEntry(clients, game);
  const payload = syncPayload(game, catalog);
  try {
    await upsertUserGame(clients, {
      userId,
      gameId: payload.gameId,
      raGameId: payload.raGameId,
      favorite,
      title: payload.title,
      consoleSystem: payload.consoleSystem,
      coverArtUrl: game.customCoverOverride ? undefined : payload.coverArtUrl,
      bannerArtUrl: payload.bannerArtUrl,
      customCoverOverride: game.customCoverOverride ?? false,
      developer: game.developer ?? null,
      publisher: game.publisher ?? null,
      genre: game.genre ?? null,
      year: game.year ?? null,
      description: game.description ?? null,
      screenshotUrls: game.screenshotUrls ?? null,
    });
    return payload.gameId;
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
  const payload = syncPayload(game, catalog);
  try {
    await upsertUserGame(clients, {
      userId,
      gameId: payload.gameId,
      raGameId: payload.raGameId,
      lastPlayedAt: opts?.lastPlayedAt ?? new Date().toISOString(),
      playSecondsAdd: opts?.playSecondsAdd,
      title: payload.title,
      consoleSystem: payload.consoleSystem,
      coverArtUrl: game.customCoverOverride ? undefined : payload.coverArtUrl,
      bannerArtUrl: payload.bannerArtUrl,
      customCoverOverride: game.customCoverOverride ?? false,
      developer: game.developer ?? null,
      publisher: game.publisher ?? null,
      genre: game.genre ?? null,
      year: game.year ?? null,
      description: game.description ?? null,
      screenshotUrls: game.screenshotUrls ?? null,
    });
    return payload.gameId;
  } catch {
    return null;
  }
}
