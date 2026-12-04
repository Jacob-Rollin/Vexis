import { v } from "convex/values";
import { components, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import {
  internalMutation,
  internalQuery,
} from "./_generated/server";

/**
 * Create the Auth `users` row. Profile bootstrap happens in `onSignIn` /
 * `bootstrapProfile` so we can read the username component after signup.
 *
 * Requires a one-shot `signup_tickets` row minted by `inviteCodes.signUpWithInvite`
 * in the same transaction — blocks open / bypass signup.
 */
export const createUser = internalMutation({
  args: {
    method: v.object({
      name: v.literal("usernamePassword"),
      profile: v.object({}),
    }),
  },
  returns: v.id("users"),
  handler: async (ctx) => {
    const ticket = await ctx.db.query("signup_tickets").take(1);
    if (!ticket[0]) {
      throw new Error("Invite code required to create an account");
    }
    const grantsAdmin = ticket[0].grantsAdmin;
    await ctx.db.delete(ticket[0]._id);

    const userId = await ctx.db.insert("users", {});
    if (grantsAdmin) {
      await ctx.db.insert("pending_admin_grants", { userId });
    }
    return userId;
  },
});

export const getUsernameForUser = internalQuery({
  args: { userId: v.id("users") },
  returns: v.union(v.string(), v.null()),
  handler: async (ctx, { userId }) => {
    return await ctx.runQuery(components.authUsername.public.getUsername, {
      userId,
    });
  },
});

/**
 * Ensure a `profiles` row exists for this Auth user (idempotent).
 * Called from Auth `onSignIn` and from client `profiles.bootstrapProfile`.
 */
export const ensureProfile = internalMutation({
  args: {
    userId: v.id("users"),
    displayName: v.optional(v.union(v.string(), v.null())),
    avatarUrl: v.optional(v.union(v.string(), v.null())),
  },
  returns: v.id("profiles"),
  handler: async (ctx, args): Promise<Id<"profiles">> => {
    const existing = await ctx.db
      .query("profiles")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .unique();
    if (existing) {
      const grant = await ctx.db
        .query("pending_admin_grants")
        .withIndex("by_userId", (q) => q.eq("userId", args.userId))
        .unique();
      if (grant) {
        if (!existing.is_admin) {
          await ctx.db.patch(existing._id, { is_admin: true });
        }
        await ctx.db.delete(grant._id);
      }
      return existing._id;
    }

    const username: string | null = await ctx.runQuery(
      internal.users.getUsernameForUser,
      { userId: args.userId },
    );
    if (!username) {
      throw new Error("Username missing for new Convex user");
    }

    const taken = await ctx.db
      .query("profiles")
      .withIndex("by_username", (q) => q.eq("username", username))
      .unique();
    if (taken && taken.userId !== args.userId) {
      throw new Error("Username already has a profile");
    }

    const grant = await ctx.db
      .query("pending_admin_grants")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .unique();
    const isAdmin = Boolean(grant);

    const profileId = await ctx.db.insert("profiles", {
      userId: args.userId,
      username,
      display_name: args.displayName ?? username,
      avatar_url: args.avatarUrl ?? "/avatars/avatar-01.png",
      bio: null,
      status: "offline",
      current_game_title: null,
      current_console: null,
      ra_username: null,
      ra_api_key: null,
      is_pro: false,
      vx_score: 0,
      sync_level: 1,
      pinned_medals: [],
      banner_theme: "indigo-horizon",
      favorite_system: null,
      is_founder: false,
      is_admin: isAdmin,
      avatar_frame: null,
      play_streak_days: 0,
      last_active_date: null,
      signature_game_title: null,
      signature_game_cover: null,
    });

    if (grant) {
      await ctx.db.delete(grant._id);
    }

    return profileId;
  },
});

/** Auth onSignIn hook — mint profile on first and later sign-ins. */
export const onSignIn = internalMutation({
  args: {
    method: v.object({
      name: v.literal("usernamePassword"),
      profile: v.object({}),
    }),
    userId: v.id("users"),
  },
  returns: v.null(),
  handler: async (ctx, { userId }) => {
    // Username+password sign-up sets the username *after* completeSignUp,
    // so first onSignIn may run before a username exists — skip; client
    // calls profiles.bootstrapProfile right after sign-up.
    const username = await ctx.runQuery(internal.users.getUsernameForUser, {
      userId,
    });
    if (!username) return null;
    await ctx.runMutation(internal.users.ensureProfile, { userId });
    return null;
  },
});
