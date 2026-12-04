import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";

const friendshipStatus = v.union(
  v.literal("pending"),
  v.literal("accepted"),
  v.literal("blocked"),
);

const publicProfileValidator = v.object({
  id: v.id("profiles"),
  user_id: v.id("users"),
  username: v.string(),
  display_name: v.union(v.string(), v.null()),
  avatar_url: v.union(v.string(), v.null()),
  bio: v.union(v.string(), v.null()),
  status: v.union(
    v.literal("online"),
    v.literal("in_game"),
    v.literal("offline"),
  ),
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
  /** ISO join date from profile `_creationTime` (Member since). */
  created_at: v.string(),
  updated_at: v.optional(v.union(v.string(), v.null())),
});

const friendRowValidator = v.object({
  friendship: v.object({
    id: v.id("friendships"),
    requester_id: v.id("users"),
    addressee_id: v.id("users"),
    status: friendshipStatus,
  }),
  peerUserId: v.id("users"),
  peer: v.union(publicProfileValidator, v.null()),
});

function mapPublicProfile(doc: Doc<"profiles">) {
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
    avatar_frame: doc.avatar_frame,
    play_streak_days: doc.play_streak_days,
    last_active_date: doc.last_active_date,
    signature_game_title: doc.signature_game_title,
    signature_game_cover: doc.signature_game_cover,
    created_at: new Date(doc._creationTime).toISOString(),
    updated_at: new Date(lastSeen).toISOString(),
  };
}

async function findFriendshipBetween(
  ctx: { db: any },
  userA: Id<"users">,
  userB: Id<"users">,
): Promise<Doc<"friendships"> | null> {
  const a = await ctx.db
    .query("friendships")
    .withIndex("by_pair", (q: any) =>
      q.eq("requesterId", userA).eq("addresseeId", userB),
    )
    .unique();
  if (a) return a;
  return await ctx.db
    .query("friendships")
    .withIndex("by_pair", (q: any) =>
      q.eq("requesterId", userB).eq("addresseeId", userA),
    )
    .unique();
}

async function profileByUserId(ctx: { db: any }, userId: Id<"users">) {
  return await ctx.db
    .query("profiles")
    .withIndex("by_userId", (q: any) => q.eq("userId", userId))
    .unique();
}

/**
 * Accepted + pending friendships for the signed-in user, with peer profiles.
 * Reactive: peer `profiles.status` patches re-run this query (narrow subscribe).
 * Desktop: mount-scope only (Friends / Chat) — never hang this on shell chrome.
 */
export const listMine = query({
  args: {},
  returns: v.array(friendRowValidator),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    const me = userId as Id<"users">;

    const [asRequester, asAddressee] = await Promise.all([
      ctx.db
        .query("friendships")
        .withIndex("by_requester", (q) => q.eq("requesterId", me))
        .take(100),
      ctx.db
        .query("friendships")
        .withIndex("by_addressee", (q) => q.eq("addresseeId", me))
        .take(100),
    ]);

    const byId = new Map<string, Doc<"friendships">>();
    for (const row of [...asRequester, ...asAddressee]) {
      byId.set(row._id, row);
    }

    const rows = [...byId.values()].filter(
      (f) => f.status === "accepted" || f.status === "pending",
    );

    const out = [];
    for (const friendship of rows) {
      const peerUserId =
        friendship.requesterId === me
          ? friendship.addresseeId
          : friendship.requesterId;
      const peerDoc = await profileByUserId(ctx, peerUserId);
      out.push({
        friendship: {
          id: friendship._id,
          requester_id: friendship.requesterId,
          addressee_id: friendship.addresseeId,
          status: friendship.status,
        },
        peerUserId,
        peer: peerDoc ? mapPublicProfile(peerDoc) : null,
      });
    }
    return out;
  },
});

/**
 * Shell chrome only: inbound pending requests with peer profiles.
 * Does not join accepted friends — peer presence patches on the accepted
 * graph will not re-run this (unlike listMine).
 */
export const listPendingIncoming = query({
  args: {},
  returns: v.array(friendRowValidator),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    const me = userId as Id<"users">;

    const asAddressee = await ctx.db
      .query("friendships")
      .withIndex("by_addressee", (q) => q.eq("addresseeId", me))
      .take(50);

    const pending = asAddressee.filter((f) => f.status === "pending");
    const out = [];
    for (const friendship of pending) {
      const peerDoc = await profileByUserId(ctx, friendship.requesterId);
      out.push({
        friendship: {
          id: friendship._id,
          requester_id: friendship.requesterId,
          addressee_id: friendship.addresseeId,
          status: friendship.status,
        },
        peerUserId: friendship.requesterId,
        peer: peerDoc ? mapPublicProfile(peerDoc) : null,
      });
    }
    return out;
  },
});

/** Count-only accepted friends — no peer profile joins (medal / chrome). */
export const acceptedCount = query({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return 0;
    const me = userId as Id<"users">;

    const [asRequester, asAddressee] = await Promise.all([
      ctx.db
        .query("friendships")
        .withIndex("by_requester", (q) => q.eq("requesterId", me))
        .take(100),
      ctx.db
        .query("friendships")
        .withIndex("by_addressee", (q) => q.eq("addresseeId", me))
        .take(100),
    ]);

    const byId = new Map<string, Doc<"friendships">>();
    for (const row of [...asRequester, ...asAddressee]) {
      byId.set(row._id, row);
    }
    let n = 0;
    for (const row of byId.values()) {
      if (row.status === "accepted") n += 1;
    }
    return n;
  },
});

/**
 * Accepted friendships for a public profile card (Friends tab).
 * Pending requests stay private to the signed-in owner via listMine.
 */
export const listForUser = query({
  args: { userId: v.id("users") },
  returns: v.array(friendRowValidator),
  handler: async (ctx, args) => {
    const target = args.userId;
    const [asRequester, asAddressee] = await Promise.all([
      ctx.db
        .query("friendships")
        .withIndex("by_requester", (q) => q.eq("requesterId", target))
        .take(100),
      ctx.db
        .query("friendships")
        .withIndex("by_addressee", (q) => q.eq("addresseeId", target))
        .take(100),
    ]);

    const byId = new Map<string, Doc<"friendships">>();
    for (const row of [...asRequester, ...asAddressee]) {
      if (row.status === "accepted") byId.set(row._id, row);
    }

    const out = [];
    for (const friendship of byId.values()) {
      const peerUserId =
        friendship.requesterId === target
          ? friendship.addresseeId
          : friendship.requesterId;
      const peerDoc = await profileByUserId(ctx, peerUserId);
      out.push({
        friendship: {
          id: friendship._id,
          requester_id: friendship.requesterId,
          addressee_id: friendship.addresseeId,
          status: friendship.status,
        },
        peerUserId,
        peer: peerDoc ? mapPublicProfile(peerDoc) : null,
      });
    }
    return out;
  },
});

export const sendRequest = mutation({
  args: { addresseeUsername: v.string() },
  returns: v.object({
    id: v.id("friendships"),
    requester_id: v.id("users"),
    addressee_id: v.id("users"),
    status: friendshipStatus,
  }),
  handler: async (ctx, { addresseeUsername }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    const me = userId as Id<"users">;

    const username = addresseeUsername.trim();
    if (!username) throw new Error("Enter a username.");

    const peer = await ctx.db
      .query("profiles")
      .withIndex("by_username", (q) => q.eq("username", username))
      .unique();
    if (!peer) throw new Error("No player found with that username.");
    if (peer.userId === me) {
      throw new Error("You cannot friend yourself.");
    }

    const existing = await findFriendshipBetween(ctx, me, peer.userId);
    if (existing) {
      if (existing.status === "accepted") {
        throw new Error("You are already friends with this player.");
      }
      if (existing.status === "blocked") {
        throw new Error("Unable to send a friend request to this player.");
      }
      return {
        id: existing._id,
        requester_id: existing.requesterId,
        addressee_id: existing.addresseeId,
        status: existing.status,
      };
    }

    const id = await ctx.db.insert("friendships", {
      requesterId: me,
      addresseeId: peer.userId,
      status: "pending",
    });
    return {
      id,
      requester_id: me,
      addressee_id: peer.userId,
      status: "pending" as const,
    };
  },
});

export const respond = mutation({
  args: {
    friendshipId: v.id("friendships"),
    status: v.union(v.literal("accepted"), v.literal("blocked")),
  },
  returns: v.object({
    id: v.id("friendships"),
    requester_id: v.id("users"),
    addressee_id: v.id("users"),
    status: friendshipStatus,
  }),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    const me = userId as Id<"users">;

    const row = await ctx.db.get(args.friendshipId);
    if (!row) throw new Error("Friend request not found.");
    if (row.status !== "pending") {
      throw new Error("Only pending friend requests can be updated.");
    }
    if (row.addresseeId !== me) {
      throw new Error("Only the recipient can accept or deny this request.");
    }

    await ctx.db.patch(row._id, { status: args.status });
    return {
      id: row._id,
      requester_id: row.requesterId,
      addressee_id: row.addresseeId,
      status: args.status,
    };
  },
});

export const cancel = mutation({
  args: { friendshipId: v.id("friendships") },
  returns: v.null(),
  handler: async (ctx, { friendshipId }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    const me = userId as Id<"users">;

    const row = await ctx.db.get(friendshipId);
    if (!row) return null;
    if (row.requesterId !== me) {
      throw new Error("Only the sender can cancel this request.");
    }
    if (row.status !== "pending") {
      throw new Error("Only pending requests can be cancelled.");
    }
    await ctx.db.delete(row._id);
    return null;
  },
});

export const remove = mutation({
  args: { friendshipId: v.id("friendships") },
  returns: v.null(),
  handler: async (ctx, { friendshipId }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    const me = userId as Id<"users">;

    const row = await ctx.db.get(friendshipId);
    if (!row) return null;
    if (row.requesterId !== me && row.addresseeId !== me) {
      throw new Error("Not a party to this friendship.");
    }
    await ctx.db.delete(row._id);
    return null;
  },
});
