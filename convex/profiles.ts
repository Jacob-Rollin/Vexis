import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";
import { components, internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";

const profileStatus = v.union(
  v.literal("online"),
  v.literal("in_game"),
  v.literal("offline"),
);

const publicProfileValidator = v.object({
  id: v.id("profiles"),
  user_id: v.id("users"),
  username: v.string(),
  display_name: v.union(v.string(), v.null()),
  avatar_url: v.union(v.string(), v.null()),
  bio: v.union(v.string(), v.null()),
  status: profileStatus,
  current_game_title: v.union(v.string(), v.null()),
  current_console: v.union(v.string(), v.null()),
  ra_username: v.union(v.string(), v.null()),
  is_pro: v.boolean(),
  vx_score: v.number(),
  sync_level: v.number(),
  pinned_medals: v.array(v.string()),
  banner_theme: v.string(),
  favorite_system: v.union(v.string(), v.null()),
  is_founder: v.boolean(),
  avatar_frame: v.union(v.string(), v.null()),
  play_streak_days: v.number(),
  last_active_date: v.union(v.string(), v.null()),
  signature_game_title: v.union(v.string(), v.null()),
  signature_game_cover: v.union(v.string(), v.null()),
});

function mapPublicProfile(doc: Doc<"profiles">) {
  return {
    id: doc._id,
    user_id: doc.userId,
    username: doc.username,
    display_name: doc.display_name,
    avatar_url: doc.avatar_url,
    bio: doc.bio,
    status: doc.status,
    current_game_title: doc.current_game_title,
    current_console: doc.current_console,
    ra_username: doc.ra_username,
    is_pro: doc.is_pro,
    vx_score: doc.vx_score,
    sync_level: doc.sync_level,
    pinned_medals: doc.pinned_medals,
    banner_theme: doc.banner_theme,
    favorite_system: doc.favorite_system,
    is_founder: doc.is_founder,
    avatar_frame: doc.avatar_frame,
    play_streak_days: doc.play_streak_days,
    last_active_date: doc.last_active_date,
    signature_game_title: doc.signature_game_title,
    signature_game_cover: doc.signature_game_cover,
  };
}

/** Signed-in gamer card (owner). */
export const getMyProfile = query({
  args: {},
  returns: v.union(publicProfileValidator, v.null()),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const doc = await ctx.db
      .query("profiles")
      .withIndex("by_userId", (q) => q.eq("userId", userId as Id<"users">))
      .unique();
    return doc ? mapPublicProfile(doc) : null;
  },
});

/** Public lookup by username (friend card / search — Phase 2 expands). */
export const getByUsername = query({
  args: { username: v.string() },
  returns: v.union(publicProfileValidator, v.null()),
  handler: async (ctx, { username }) => {
    const doc = await ctx.db
      .query("profiles")
      .withIndex("by_username", (q) => q.eq("username", username.trim()))
      .unique();
    return doc ? mapPublicProfile(doc) : null;
  },
});

/**
 * After sign-up, set display name / starter avatar once Auth username exists.
 * Idempotent profile create.
 */
export const bootstrapProfile = mutation({
  args: {
    displayName: v.optional(v.union(v.string(), v.null())),
    avatarUrl: v.optional(v.union(v.string(), v.null())),
  },
  returns: publicProfileValidator,
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new Error("Not authenticated");
    }

    await ctx.runMutation(internal.users.ensureProfile, {
      userId: userId as Id<"users">,
      displayName: args.displayName,
      avatarUrl: args.avatarUrl,
    });

    const doc = await ctx.db
      .query("profiles")
      .withIndex("by_userId", (q) => q.eq("userId", userId as Id<"users">))
      .unique();
    if (!doc) throw new Error("Profile missing after bootstrap");

    const patch: Partial<Doc<"profiles">> = {};
    if (args.displayName !== undefined) patch.display_name = args.displayName;
    if (args.avatarUrl !== undefined) patch.avatar_url = args.avatarUrl;
    if (Object.keys(patch).length > 0) {
      await ctx.db.patch(doc._id, patch);
    }

    const fresh = await ctx.db.get(doc._id);
    if (!fresh) throw new Error("Profile missing");
    return mapPublicProfile(fresh);
  },
});

/** Owner edit for gamer card fields (Phase 2). */
export const updateMine = mutation({
  args: {
    displayName: v.optional(v.union(v.string(), v.null())),
    bio: v.optional(v.union(v.string(), v.null())),
    avatarUrl: v.optional(v.union(v.string(), v.null())),
    bannerTheme: v.optional(v.string()),
    favoriteSystem: v.optional(v.union(v.string(), v.null())),
    avatarFrame: v.optional(v.union(v.string(), v.null())),
  },
  returns: publicProfileValidator,
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    const doc = await ctx.db
      .query("profiles")
      .withIndex("by_userId", (q) => q.eq("userId", userId as Id<"users">))
      .unique();
    if (!doc) throw new Error("Profile missing");

    const patch: Partial<Doc<"profiles">> = {};
    if (args.displayName !== undefined) {
      const name = args.displayName?.trim() || null;
      patch.display_name = name;
    }
    if (args.bio !== undefined) {
      const bio = args.bio?.trim() || null;
      if (bio && bio.length > 280) throw new Error("Bio too long");
      patch.bio = bio;
    }
    if (args.avatarUrl !== undefined) {
      patch.avatar_url = args.avatarUrl;
    }
    if (args.bannerTheme !== undefined) {
      patch.banner_theme = args.bannerTheme.trim() || "indigo-horizon";
    }
    if (args.favoriteSystem !== undefined) {
      patch.favorite_system = args.favoriteSystem;
    }
    if (args.avatarFrame !== undefined) {
      patch.avatar_frame = args.avatarFrame;
    }

    if (Object.keys(patch).length > 0) {
      await ctx.db.patch(doc._id, patch);
    }
    const fresh = await ctx.db.get(doc._id);
    if (!fresh) throw new Error("Profile missing");
    return mapPublicProfile(fresh);
  },
});

/** Presence write — Phase 2 will subscribe peers; Phase 1 keeps own status fresh. */
export const setStatus = mutation({
  args: {
    status: profileStatus,
    currentGameTitle: v.optional(v.union(v.string(), v.null())),
    currentConsole: v.optional(v.union(v.string(), v.null())),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    const doc = await ctx.db
      .query("profiles")
      .withIndex("by_userId", (q) => q.eq("userId", userId as Id<"users">))
      .unique();
    if (!doc) throw new Error("Profile missing");

    const nextTitle =
      args.currentGameTitle !== undefined
        ? args.currentGameTitle
        : doc.current_game_title;
    const nextConsole =
      args.currentConsole !== undefined
        ? args.currentConsole
        : doc.current_console;

    if (
      doc.status === args.status &&
      doc.current_game_title === nextTitle &&
      doc.current_console === nextConsole
    ) {
      return null;
    }

    await ctx.db.patch(doc._id, {
      status: args.status,
      current_game_title: nextTitle,
      current_console: nextConsole,
    });
    return null;
  },
});

/** Auth username for change-password forms / password managers. */
export const loggedInUsername = query({
  args: {},
  returns: v.union(
    v.object({ id: v.id("users"), username: v.string() }),
    v.null(),
  ),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const username = await ctx.runQuery(
      components.authUsername.public.getUsername,
      { userId },
    );
    if (!username) return null;
    return { id: userId as Id<"users">, username };
  },
});
