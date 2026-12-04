import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";

const messageValidator = v.object({
  id: v.id("messages"),
  sender_id: v.id("users"),
  receiver_id: v.id("users"),
  body: v.string(),
  created_at: v.string(),
});

async function requireAcceptedFriendship(
  ctx: { db: any },
  a: Id<"users">,
  b: Id<"users">,
) {
  const forward = await ctx.db
    .query("friendships")
    .withIndex("by_pair", (q: any) =>
      q.eq("requesterId", a).eq("addresseeId", b),
    )
    .unique();
  if (forward?.status === "accepted") return;
  const reverse = await ctx.db
    .query("friendships")
    .withIndex("by_pair", (q: any) =>
      q.eq("requesterId", b).eq("addresseeId", a),
    )
    .unique();
  if (reverse?.status === "accepted") return;
  throw new Error("You can only message accepted friends");
}

/** Reactive DM thread with a peer (both directions). */
export const listWithPeer = query({
  args: {
    peerUserId: v.id("users"),
    limit: v.optional(v.number()),
  },
  returns: v.array(messageValidator),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];

    const limit = Math.min(Math.max(args.limit ?? 100, 1), 200);
    const outgoing = await ctx.db
      .query("messages")
      .withIndex("by_pair_sender", (q) =>
        q.eq("senderId", userId).eq("receiverId", args.peerUserId),
      )
      .collect();
    const incoming = await ctx.db
      .query("messages")
      .withIndex("by_pair_receiver", (q) =>
        q.eq("receiverId", userId).eq("senderId", args.peerUserId),
      )
      .collect();

    const merged = [...outgoing, ...incoming].sort(
      (a, b) => a._creationTime - b._creationTime,
    );
    const slice = merged.slice(-limit);
    return slice.map((m) => ({
      id: m._id,
      sender_id: m.senderId,
      receiver_id: m.receiverId,
      body: m.body,
      created_at: new Date(m._creationTime).toISOString(),
    }));
  },
});

export const send = mutation({
  args: {
    peerUserId: v.id("users"),
    body: v.string(),
  },
  returns: v.id("messages"),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not signed in");

    const body = args.body.trim();
    if (!body) throw new Error("Message cannot be empty");
    if (body.length > 4000) throw new Error("Message too long");
    if (args.peerUserId === userId) {
      throw new Error("Cannot message yourself");
    }

    await requireAcceptedFriendship(ctx, userId, args.peerUserId);

    return await ctx.db.insert("messages", {
      senderId: userId,
      receiverId: args.peerUserId,
      body,
    });
  },
});
