import { httpsArtUrl } from "@retro-gaming/shared";
import type { ConvexReactClient } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { localUserGameId } from "./userGamesSync";

type ShelfGame = {
  id: string;
  title: string;
  consoleSystem?: string | null;
  remoteGameId?: string | null;
  coverRemoteUrl?: string | null;
  coverArtUrl?: string | null;
};

/**
 * Persist favorite / last-played onto Convex `user_games` so peer Friend Profile
 * shelves (and web Profile) can read them after the Appwrite hard-cut.
 *
 * `playSecondsAdd` piggybacks on the same upsert (session-end only) — no extra
 * Convex mutation. Free-tier safe for hobby-scale (~20 users).
 */
export async function syncShelfGameToConvex(
  convex: ConvexReactClient | null | undefined,
  game: ShelfGame,
  opts?: {
    isFavorite?: boolean;
    touchPlayed?: boolean;
    playSecondsAdd?: number;
  },
): Promise<string | null> {
  if (!convex) return null;
  const gameId = (game.remoteGameId?.trim() || localUserGameId(game.id)).slice(
    0,
    64,
  );
  if (!gameId) return null;
  const cover =
    httpsArtUrl(game.coverRemoteUrl) || httpsArtUrl(game.coverArtUrl) || null;
  const add =
    typeof opts?.playSecondsAdd === "number" &&
    Number.isFinite(opts.playSecondsAdd) &&
    opts.playSecondsAdd > 0
      ? Math.floor(opts.playSecondsAdd)
      : undefined;
  try {
    const row = await convex.mutation(api.userGames.upsert, {
      gameId,
      title: (game.title || "Game").slice(0, 256),
      consoleSystem: game.consoleSystem ?? null,
      coverArtUrl: cover,
      ...(opts?.isFavorite !== undefined
        ? { isFavorite: opts.isFavorite }
        : {}),
      ...(opts?.touchPlayed ? { touchPlayed: true } : {}),
      ...(add != null ? { playSecondsAdd: add } : {}),
    });
    return row?.game_id ?? gameId;
  } catch {
    return null;
  }
}
