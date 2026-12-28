import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";
import { components, internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { resolvePersistedAvatarFrame } from "./avatarFrames";
import { PIONEER_MEDAL_ID } from "./medalsSeed";
import { nextPlayStreak } from "./playStreak";

/** Owner-only RA credentials (never returned from public profile queries). */
export const getMyRaCredentials = query({
  args: {},
  returns: v.union(
    v.object({
      ra_username: v.union(v.string(), v.null()),
      ra_api_key: v.union(v.string(), v.null()),
    }),
    v.null(),
  ),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const doc = await ctx.db
      .query("profiles")
      .withIndex("by_userId", (q) => q.eq("userId", userId as Id<"users">))
      .unique();
    if (!doc) return null;
    return {
      ra_username: doc.ra_username,
      ra_api_key: doc.ra_api_key ?? null,
    };
  },
});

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
  /** Owner-only; omitted / false on public lookups. */
  is_admin: v.optional(v.boolean()),
  avatar_frame: v.union(v.string(), v.null()),
  play_streak_days: v.number(),
  last_active_date: v.union(v.string(), v.null()),
  signature_game_title: v.union(v.string(), v.null()),
  signature_game_cover: v.union(v.string(), v.null()),
  /** ISO join date from profile `_creationTime` (Member since). */
  created_at: v.string(),
  /** ISO from last_seen_ms for resolvePresence stale checks. */
  updated_at: v.optional(v.union(v.string(), v.null())),
});

function mapPublicProfile(doc: Doc<"profiles">, opts?: { includeAdmin?: boolean }) {
  const lastSeen = doc.last_seen_ms ?? doc._creationTime;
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
    ...(opts?.includeAdmin ? { is_admin: Boolean(doc.is_admin) } : {}),
    avatar_frame: doc.avatar_frame,
    play_streak_days: doc.play_streak_days,
    last_active_date: doc.last_active_date,
    signature_game_title: doc.signature_game_title,
    signature_game_cover: doc.signature_game_cover,
    created_at: new Date(doc._creationTime).toISOString(),
    updated_at: new Date(lastSeen).toISOString(),
  };
}

/** Signed-in gamer card (owner). */
export const getMyProfile = query({
  args: {},
  returns: v.union(publicProfileValidator, v.null()),
  handler: async (ctx) => {
    try {
      const userId = await getAuthUserId(ctx);
      if (!userId) return null;
      const doc = await ctx.db
        .query("profiles")
        .withIndex("by_userId", (q) => q.eq("userId", userId as Id<"users">))
        .unique();
      return doc ? mapPublicProfile(doc, { includeAdmin: true }) : null;
    } catch (err) {
      // Soft-fail for stale clients / partial docs — never hard-crash the shell.
      console.error("[profiles.getMyProfile] soft-fail", err);
      return null;
    }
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

/** Public peer card by Auth user id (desktop Friend Profile). */
export const getByUserId = query({
  args: { userId: v.id("users") },
  returns: v.union(publicProfileValidator, v.null()),
  handler: async (ctx, { userId }) => {
    const doc = await ctx.db
      .query("profiles")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .unique();
    return doc ? mapPublicProfile(doc) : null;
  },
});

/**
 * Navbar player search — prefix on `by_username` (no full table scan).
 * Keeps Free-tier reads tiny for companion chrome.
 */
export const searchByPrefix = query({
  args: {
    q: v.string(),
    limit: v.optional(v.number()),
  },
  returns: v.array(publicProfileValidator),
  handler: async (ctx, { q, limit }) => {
    const prefix = q.trim();
    if (prefix.length < 2) return [];
    const take = Math.min(Math.max(limit ?? 8, 1), 20);
    const upper = `${prefix}\uffff`;
    const rows = await ctx.db
      .query("profiles")
      .withIndex("by_username", (idx) =>
        idx.gte("username", prefix).lt("username", upper),
      )
      .take(take);
    return rows.map((doc) => mapPublicProfile(doc));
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
    return mapPublicProfile(fresh, { includeAdmin: true });
  },
});

/** Owner edit for gamer card fields (Phase 2 + profile chrome restore). */
export const updateMine = mutation({
  args: {
    displayName: v.optional(v.union(v.string(), v.null())),
    bio: v.optional(v.union(v.string(), v.null())),
    avatarUrl: v.optional(v.union(v.string(), v.null())),
    bannerTheme: v.optional(v.string()),
    favoriteSystem: v.optional(v.union(v.string(), v.null())),
    avatarFrame: v.optional(v.union(v.string(), v.null())),
    pinnedMedals: v.optional(v.array(v.string())),
    signatureGameTitle: v.optional(v.union(v.string(), v.null())),
    signatureGameCover: v.optional(v.union(v.string(), v.null())),
    /** Accepted for 0.2.130 clients; the server derives the count itself. */
    playStreakDays: v.optional(v.number()),
    lastActiveDate: v.optional(v.union(v.string(), v.null())),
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
      let hasApexMedal = false;
      if (args.avatarFrame) {
        const apex = await ctx.db
          .query("user_medals")
          .withIndex("by_user_medal", (q) =>
            q
              .eq("userId", userId as Id<"users">)
              .eq("medal_id", PIONEER_MEDAL_ID),
          )
          .unique();
        hasApexMedal = Boolean(apex);
      }
      // Sync / Apex gate — never persist a locked decorative frame.
      patch.avatar_frame = resolvePersistedAvatarFrame(
        args.avatarFrame,
        doc.sync_level ?? 1,
        { hasApexMedal },
      );
    }
    if (args.pinnedMedals !== undefined) {
      patch.pinned_medals = args.pinnedMedals
        .map((id) => id.trim())
        .filter(Boolean)
        .slice(0, 3);
    }
    if (args.signatureGameTitle !== undefined) {
      const title = args.signatureGameTitle?.trim() || null;
      patch.signature_game_title = title ? title.slice(0, 128) : null;
    }
    if (args.signatureGameCover !== undefined) {
      const cover = args.signatureGameCover?.trim() || null;
      patch.signature_game_cover = cover ? cover.slice(0, 512) : null;
    }
    if (args.lastActiveDate !== undefined) {
      // Derive from the stored profile so a cold client cannot overwrite the
      // streak and a real gap can still reset it.
      const streak = nextPlayStreak(doc, args.lastActiveDate, Date.now());
      if (streak) {
        patch.play_streak_days = streak.play_streak_days;
        patch.last_active_date = streak.last_active_date;
      }
    }

    // Skip no-op patches — avoids billing a mutation write + invalidating
    // every getMyProfile / friends join that reads this doc.
    const next: Partial<Doc<"profiles">> = {};
    for (const [key, value] of Object.entries(patch) as Array<
      [keyof Doc<"profiles">, Doc<"profiles">[keyof Doc<"profiles">]]
    >) {
      const cur = doc[key];
      if (Array.isArray(cur) && Array.isArray(value)) {
        if (
          cur.length === value.length &&
          cur.every((v, i) => v === (value as unknown[])[i])
        ) {
          continue;
        }
        next[key] = value as never;
        continue;
      }
      if (cur === value) continue;
      next[key] = value as never;
    }

    if (Object.keys(next).length > 0) {
      await ctx.db.patch(doc._id, next);
    }
    const fresh = await ctx.db.get(doc._id);
    if (!fresh) throw new Error("Profile missing");
    return mapPublicProfile(fresh, { includeAdmin: true });
  },
});

/** Presence write — also bumps last_seen_ms. */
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
    const now = Date.now();

    if (
      doc.status === args.status &&
      doc.current_game_title === nextTitle &&
      doc.current_console === nextConsole &&
      (doc.last_seen_ms ?? 0) > now - 30_000
    ) {
      return null;
    }

    await ctx.db.patch(doc._id, {
      status: args.status,
      current_game_title: nextTitle,
      current_console: nextConsole,
      last_seen_ms: now,
    });
    return null;
  },
});

/**
 * Throttled heartbeat (client ≥60s). Refreshes last_seen_ms only —
 * no status flip. Skips write if last_seen within 45s.
 */
export const heartbeat = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const doc = await ctx.db
      .query("profiles")
      .withIndex("by_userId", (q) => q.eq("userId", userId as Id<"users">))
      .unique();
    if (!doc) return null;
    const now = Date.now();
    if ((doc.last_seen_ms ?? 0) > now - 45_000) return null;
    await ctx.db.patch(doc._id, { last_seen_ms: now });
    return null;
  },
});

/**
 * Link RetroAchievements username (+ optional API key). Caller should run
 * `raSync.syncHardcoreOnLink` after this so prior hardcore unlocks → VX.
 * Relinking a *different* RA account requires `unlinkRa` first.
 */
export const linkRa = mutation({
  args: {
    raUsername: v.string(),
    raApiKey: v.optional(v.union(v.string(), v.null())),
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

    const raUsername = args.raUsername.trim().slice(0, 64);
    if (!raUsername) throw new Error("Enter a RetroAchievements username");

    const existing = (doc.ra_username || "").trim();
    if (
      existing &&
      existing.toLowerCase() !== raUsername.toLowerCase()
    ) {
      throw new Error(
        "Unlink your current RetroAchievements account before linking a different one",
      );
    }

    const patch: Partial<Doc<"profiles">> = {
      ra_username: raUsername,
    };
    if (args.raApiKey !== undefined) {
      const key = args.raApiKey?.trim() || null;
      patch.ra_api_key = key ? key.slice(0, 64) : null;
    }

    await ctx.db.patch(doc._id, patch);
    const fresh = await ctx.db.get(doc._id);
    if (!fresh) throw new Error("Profile missing");
    return mapPublicProfile(fresh);
  },
});

/**
 * Clear cloud RA link (username + API key). Desktop still clears local
 * RetroArch token separately via Electron `ra.unlink`.
 */
export const unlinkRa = mutation({
  args: {},
  returns: publicProfileValidator,
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    const doc = await ctx.db
      .query("profiles")
      .withIndex("by_userId", (q) => q.eq("userId", userId as Id<"users">))
      .unique();
    if (!doc) throw new Error("Profile missing");

    await ctx.db.patch(doc._id, {
      ra_username: null,
      ra_api_key: null,
    });
    const fresh = await ctx.db.get(doc._id);
    if (!fresh) throw new Error("Profile missing");
    return mapPublicProfile(fresh);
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
