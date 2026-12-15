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
  play_seconds: v.number(),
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
  play_seconds?: number;
};

/** Clamp one session write — avoid stuck-session dumps (12h). */
const MAX_PLAY_SECONDS_ADD = 12 * 3600;

function normalizePlaySecondsAdd(raw: number | undefined): number {
  if (raw == null || !Number.isFinite(raw)) return 0;
  return Math.min(MAX_PLAY_SECONDS_ADD, Math.max(0, Math.floor(raw)));
}

function docPlaySeconds(doc: { play_seconds?: number | null }): number {
  const n = doc.play_seconds;
  if (typeof n !== "number" || !Number.isFinite(n)) return 0;
  return Math.max(0, Math.floor(n));
}

const RA_MEDIA_HOST = "https://media.retroachievements.org";

/** Mirror shared raMediaUrl numeric-box heal (Convex cannot import packages/shared). */
function healCoverArtUrl(url: string | null | undefined): string | null {
  if (!url || typeof url !== "string") return null;
  const raw = url.trim();
  if (!raw) return null;
  try {
    if (/^https?:\/\//i.test(raw) || raw.startsWith("//")) {
      const u = new URL(raw.startsWith("//") ? `https:${raw}` : raw);
      if (/(^|\.)retroachievements\.org$/i.test(u.hostname)) {
        if (/^\/Images\//i.test(u.pathname) || /^\/Badge\//i.test(u.pathname)) {
          return `${RA_MEDIA_HOST}${u.pathname}${u.search}`;
        }
        const bare = u.pathname.replace(/^\/+/, "").match(/^(\d+)(\.png)?$/i);
        if (bare) {
          return `${RA_MEDIA_HOST}/Images/${bare[1]}.png${u.search}`;
        }
      }
      return u.toString();
    }
  } catch {
    /* fall through */
  }
  const bare = raw.replace(/^\/+/, "").match(/^(\d+)(\.png)?$/i);
  if (bare) return `${RA_MEDIA_HOST}/Images/${bare[1]}.png`;
  if (/^\/?Images\//i.test(raw)) {
    return `${RA_MEDIA_HOST}${raw.startsWith("/") ? "" : "/"}${raw}`;
  }
  return raw;
}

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
    // Read-path heal: media…/001906.png → /Images/001906.png (404 otherwise).
    cover_art_url: healCoverArtUrl(r.cover_art_url) ?? r.cover_art_url,
    is_favorite: r.is_favorite,
    last_played_at: r.last_played_at
      ? new Date(r.last_played_at).toISOString()
      : null,
    play_count: r.play_count,
    play_seconds: docPlaySeconds(r),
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
    /** Seconds to add once per session end — piggyback, not a separate mutation. */
    playSecondsAdd: v.optional(v.number()),
  },
  returns: shelfItem,
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    const me = userId as Id<"users">;
    const gameId = args.gameId.trim().slice(0, 64);
    if (!gameId) throw new Error("gameId required");
    const addSec = normalizePlaySecondsAdd(args.playSecondsAdd);

    const existing = await ctx.db
      .query("user_games")
      .withIndex("by_user_game", (q) => q.eq("userId", me).eq("game_id", gameId))
      .unique();

    if (existing) {
      const playCount = args.touchPlayed
        ? existing.play_count + 1
        : existing.play_count;
      const playSeconds = docPlaySeconds(existing as UserGameDoc) + addSec;
      await ctx.db.patch(existing._id, {
        title: args.title.trim().slice(0, 256) || existing.title,
        console_system:
          args.consoleSystem !== undefined
            ? args.consoleSystem
            : existing.console_system,
        cover_art_url:
          args.coverArtUrl !== undefined
            ? healCoverArtUrl(args.coverArtUrl) ?? args.coverArtUrl
            : healCoverArtUrl(existing.cover_art_url) ?? existing.cover_art_url,
        is_favorite:
          args.isFavorite !== undefined
            ? args.isFavorite
            : existing.is_favorite,
        last_played_at: args.touchPlayed ? Date.now() : existing.last_played_at,
        play_count: playCount,
        play_seconds: playSeconds,
      });
      const fresh = await ctx.db.get(existing._id);
      if (!fresh) throw new Error("Missing user_games row");
      return mapShelfRow(fresh as UserGameDoc);
    }

    const id = await ctx.db.insert("user_games", {
      userId: me,
      game_id: gameId,
      title: args.title.trim().slice(0, 256) || "Game",
      console_system: args.consoleSystem ?? null,
      cover_art_url: healCoverArtUrl(args.coverArtUrl) ?? args.coverArtUrl ?? null,
      is_favorite: args.isFavorite ?? false,
      last_played_at: args.touchPlayed ? Date.now() : null,
      play_count: args.touchPlayed ? 1 : 0,
      play_seconds: addSec,
    });
    const fresh = await ctx.db.get(id);
    if (!fresh) throw new Error("Failed to create user_games");
    return mapShelfRow(fresh as UserGameDoc);
  },
});

/**
 * Allowlist heal for sticky SteamGridDB / non-RA shelf covers → known RA
 * /Images/ box art (title+system). Used once after #286 title-only soft-fill
 * poisoned Convex; safe to re-run. Confirm string avoids accidental calls.
 */
export const healStickyNonRaCoversAllowlist = mutation({
  args: { confirm: v.literal("heal-sgdb-covers") },
  returns: v.object({ scanned: v.number(), patched: v.number() }),
  handler: async (ctx, args) => {
    void args;
    const RA = "https://media.retroachievements.org/Images";
    // Proven Worker/system matches (2026-12-07 dogfood after #286).
    const byTitleSystem: Record<string, string> = {
      "mario kart 64|n64": `${RA}/155504.png`,
      "killer instinct|snes": `${RA}/000169.png`,
      "goldeneye 007|n64": `${RA}/066357.png`,
      "mighty morphin power rangers|snes": `${RA}/001906.png`,
    };
    const rows = await ctx.db.query("user_games").take(500);
    let patched = 0;
    for (const row of rows) {
      const cover = (row.cover_art_url || "").trim();
      if (/media\.retroachievements\.org\/Images\//i.test(cover)) continue;
      const key = `${(row.title || "").trim().toLowerCase()}|${(
        row.console_system || ""
      )
        .trim()
        .toLowerCase()}`;
      const next = byTitleSystem[key];
      if (!next || next === cover) continue;
      await ctx.db.patch(row._id, { cover_art_url: next });
      patched += 1;
    }
    return { scanned: rows.length, patched };
  },
});
