import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";

const shelfItem = v.object({
  id: v.id("user_games"),
  user_id: v.id("users"),
  game_id: v.string(),
  title: v.string(),
  console_system: v.union(v.string(), v.null()),
  cover_art_url: v.union(v.string(), v.null()),
  is_favorite: v.boolean(),
  last_played_at: v.union(v.string(), v.null()),
  play_count: v.number(),
});

type UserGameDoc = {
  _id: Id<"user_games">;
  userId: Id<"users">;
  game_id: string;
  title: string;
  console_system: string | null;
  cover_art_url: string | null;
  is_favorite: boolean;
  last_played_at: number | null;
  play_count: number;
};

/** Favorites first, then most recently played — profile shelves care about both. */
function sortShelfRows(rows: UserGameDoc[]): UserGameDoc[] {
  return [...rows].sort((a, b) => {
    if (a.is_favorite !== b.is_favorite) return a.is_favorite ? -1 : 1;
    const at = a.last_played_at ?? 0;
    const bt = b.last_played_at ?? 0;
    if (at !== bt) return bt - at;
    return (b.play_count ?? 0) - (a.play_count ?? 0);
  });
}

function mapShelfRow(r: UserGameDoc) {
  return {
    id: r._id,
    user_id: r.userId,
    game_id: r.game_id,
    title: r.title,
    console_system: r.console_system,
    cover_art_url: r.cover_art_url,
    is_favorite: r.is_favorite,
    last_played_at: r.last_played_at
      ? new Date(r.last_played_at).toISOString()
      : null,
    play_count: r.play_count,
  };
}

export const listMine = query({
  args: { limit: v.optional(v.number()) },
  returns: v.array(shelfItem),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    const limit = Math.min(Math.max(args.limit ?? 24, 1), 100);
    // Take a wider window then rank — index order alone can hide favorites.
    const rows = await ctx.db
      .query("user_games")
      .withIndex("by_user", (q) => q.eq("userId", userId as Id<"users">))
      .take(Math.min(200, Math.max(limit * 4, limit)));
    return sortShelfRows(rows as UserGameDoc[])
      .slice(0, limit)
      .map(mapShelfRow);
  },
});

export const listForUser = query({
  args: {
    userId: v.id("users"),
    limit: v.optional(v.number()),
  },
  returns: v.array(shelfItem),
  handler: async (ctx, args) => {
    const limit = Math.min(Math.max(args.limit ?? 24, 1), 100);
    const rows = await ctx.db
      .query("user_games")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .take(Math.min(200, Math.max(limit * 4, limit)));
    return sortShelfRows(rows as UserGameDoc[])
      .slice(0, limit)
      .map(mapShelfRow);
  },
});

export const upsert = mutation({
  args: {
    gameId: v.string(),
    title: v.string(),
    consoleSystem: v.optional(v.union(v.string(), v.null())),
    coverArtUrl: v.optional(v.union(v.string(), v.null())),
    isFavorite: v.optional(v.boolean()),
    touchPlayed: v.optional(v.boolean()),
  },
  returns: shelfItem,
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    const me = userId as Id<"users">;
    const gameId = args.gameId.trim().slice(0, 64);
    if (!gameId) throw new Error("gameId required");

    const existing = await ctx.db
      .query("user_games")
      .withIndex("by_user_game", (q) => q.eq("userId", me).eq("game_id", gameId))
      .unique();

    if (existing) {
      const playCount = args.touchPlayed
        ? existing.play_count + 1
        : existing.play_count;
      await ctx.db.patch(existing._id, {
        title: args.title.trim().slice(0, 256) || existing.title,
        console_system:
          args.consoleSystem !== undefined
            ? args.consoleSystem
            : existing.console_system,
        cover_art_url:
          args.coverArtUrl !== undefined
            ? args.coverArtUrl
            : existing.cover_art_url,
        is_favorite:
          args.isFavorite !== undefined
            ? args.isFavorite
            : existing.is_favorite,
        last_played_at: args.touchPlayed ? Date.now() : existing.last_played_at,
        play_count: playCount,
      });
      const fresh = await ctx.db.get(existing._id);
      if (!fresh) throw new Error("Missing user_games row");
      return {
        id: fresh._id,
        user_id: fresh.userId,
        game_id: fresh.game_id,
        title: fresh.title,
        console_system: fresh.console_system,
        cover_art_url: fresh.cover_art_url,
        is_favorite: fresh.is_favorite,
        last_played_at: fresh.last_played_at
          ? new Date(fresh.last_played_at).toISOString()
          : null,
        play_count: fresh.play_count,
      };
    }

    const id = await ctx.db.insert("user_games", {
      userId: me,
      game_id: gameId,
      title: args.title.trim().slice(0, 256) || "Game",
      console_system: args.consoleSystem ?? null,
      cover_art_url: args.coverArtUrl ?? null,
      is_favorite: args.isFavorite ?? false,
      last_played_at: args.touchPlayed ? Date.now() : null,
      play_count: args.touchPlayed ? 1 : 0,
    });
    const fresh = await ctx.db.get(id);
    if (!fresh) throw new Error("Failed to create user_games");
    return {
      id: fresh._id,
      user_id: fresh.userId,
      game_id: fresh.game_id,
      title: fresh.title,
      console_system: fresh.console_system,
      cover_art_url: fresh.cover_art_url,
      is_favorite: fresh.is_favorite,
      last_played_at: fresh.last_played_at
        ? new Date(fresh.last_played_at).toISOString()
        : null,
      play_count: fresh.play_count,
    };
  },
});
