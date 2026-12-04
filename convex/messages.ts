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

const inboxRowValidator = v.object({
  peer_user_id: v.id("users"),
  last_message_id: v.id("messages"),
  last_message_at: v.string(),
  last_body_preview: v.string(),
  last_sender_id: v.id("users"),
  unread: v.boolean(),
  /** Lite peer display for shell toasts — avoids a shell-wide friends listMine. */
  peer_display_name: v.union(v.string(), v.null()),
  peer_avatar_url: v.union(v.string(), v.null()),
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

async function upsertInboxRow(
  ctx: { db: any },
  opts: {
    userId: Id<"users">;
    peerId: Id<"users">;
    messageId: Id<"messages">;
    at: number;
    bodyPreview: string;
    senderId: Id<"users">;
    /** Receiver gets unread; sender marks read up to this message. */
    markRead: boolean;
    peerDisplayName?: string | null;
    peerAvatarUrl?: string | null;
  },
) {
  const existing = await ctx.db
    .query("dm_inbox")
    .withIndex("by_user_peer", (q: any) =>
      q.eq("userId", opts.userId).eq("peerId", opts.peerId),
    )
    .unique();
  const preview = opts.bodyPreview.slice(0, 120);
  const peerPatch = {
    peerDisplayName: opts.peerDisplayName ?? null,
    peerAvatarUrl: opts.peerAvatarUrl ?? null,
  };
  if (existing) {
    await ctx.db.patch(existing._id, {
      lastMessageId: opts.messageId,
      lastMessageAt: opts.at,
      lastBodyPreview: preview,
      lastSenderId: opts.senderId,
      lastReadAt: opts.markRead ? opts.at : existing.lastReadAt,
      ...peerPatch,
    });
    return;
  }
  await ctx.db.insert("dm_inbox", {
    userId: opts.userId,
    peerId: opts.peerId,
    lastMessageId: opts.messageId,
    lastMessageAt: opts.at,
    lastBodyPreview: preview,
    lastSenderId: opts.senderId,
    lastReadAt: opts.markRead ? opts.at : 0,
    ...peerPatch,
  });
}

async function profileChromeByUserId(
  ctx: { db: any },
  userId: Id<"users">,
): Promise<{ displayName: string | null; avatarUrl: string | null }> {
  const peer = await ctx.db
    .query("profiles")
    .withIndex("by_userId", (q: any) => q.eq("userId", userId))
    .unique();
  if (!peer) return { displayName: null, avatarUrl: null };
  const displayName =
    peer.display_name?.trim() || peer.username?.trim() || null;
  return { displayName, avatarUrl: peer.avatar_url ?? null };
}

/**
 * Narrow open-thread subscription: last `limit` msgs for one peer only.
 * Uses desc+take on pair indexes — never collect() full history.
 * Skip this query when no peer is selected (client passes "skip").
 */
export const listWithPeer = query({
  args: {
    peerUserId: v.id("users"),
    limit: v.optional(v.number()),
  },
  returns: v.array(messageValidator),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];

    const limit = Math.min(Math.max(args.limit ?? 50, 1), 100);
    const outgoing = await ctx.db
      .query("messages")
      .withIndex("by_pair_sender", (q) =>
        q.eq("senderId", userId).eq("receiverId", args.peerUserId),
      )
      .order("desc")
      .take(limit);
    const incoming = await ctx.db
      .query("messages")
      .withIndex("by_pair_receiver", (q) =>
        q.eq("receiverId", userId).eq("senderId", args.peerUserId),
      )
      .order("desc")
      .take(limit);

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

/**
 * Tiny inbox for chrome / notifications — one row per peer, no message bodies
 * beyond a short preview. Safe for site-wide reactive sub while signed in.
 * Peer name/avatar are denormalized on the inbox row (no profiles join) so
 * peer heartbeats do not re-run this query. Group channels later: same shape.
 */
export const listInbox = query({
  args: { limit: v.optional(v.number()) },
  returns: v.array(inboxRowValidator),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    const limit = Math.min(Math.max(args.limit ?? 30, 1), 50);
    const rows = await ctx.db
      .query("dm_inbox")
      .withIndex("by_user_activity", (q) => q.eq("userId", userId as Id<"users">))
      .order("desc")
      .take(limit);
    return rows.map((r) => ({
      peer_user_id: r.peerId,
      last_message_id: r.lastMessageId,
      last_message_at: new Date(r.lastMessageAt).toISOString(),
      last_body_preview: r.lastBodyPreview,
      last_sender_id: r.lastSenderId,
      unread:
        r.lastSenderId !== userId && r.lastMessageAt > (r.lastReadAt || 0),
      peer_display_name: r.peerDisplayName ?? null,
      peer_avatar_url: r.peerAvatarUrl ?? null,
    }));
  },
});

/** Badge-only: unread conversation count (not message count). Narrowest chrome sub. */
export const unreadBadge = query({
  args: {},
  returns: v.object({
    unread_threads: v.number(),
    latest_peer_id: v.union(v.id("users"), v.null()),
  }),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return { unread_threads: 0, latest_peer_id: null };
    const rows = await ctx.db
      .query("dm_inbox")
      .withIndex("by_user", (q) => q.eq("userId", userId as Id<"users">))
      .take(50);
    let unread = 0;
    let latestPeer: Id<"users"> | null = null;
    let latestAt = 0;
    for (const r of rows) {
      if (r.lastSenderId !== userId && r.lastMessageAt > (r.lastReadAt || 0)) {
        unread += 1;
        if (r.lastMessageAt > latestAt) {
          latestAt = r.lastMessageAt;
          latestPeer = r.peerId;
        }
      }
    }
    return { unread_threads: unread, latest_peer_id: latestPeer };
  },
});

/** Mark thread read when the messages screen has that peer open. */
export const markThreadRead = mutation({
  args: { peerUserId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const row = await ctx.db
      .query("dm_inbox")
      .withIndex("by_user_peer", (q) =>
        q
          .eq("userId", userId as Id<"users">)
          .eq("peerId", args.peerUserId),
      )
      .unique();
    if (!row) return null;
    await ctx.db.patch(row._id, { lastReadAt: Date.now() });
    return null;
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

    const messageId = await ctx.db.insert("messages", {
      senderId: userId,
      receiverId: args.peerUserId,
      body,
    });
    const at = Date.now();

    // Chrome fields for the other party's row (who they see as peer).
    const [meChrome, peerChrome] = await Promise.all([
      profileChromeByUserId(ctx, userId as Id<"users">),
      profileChromeByUserId(ctx, args.peerUserId),
    ]);

    // Both parties get an inbox row; sender is already "read".
    await upsertInboxRow(ctx, {
      userId: userId as Id<"users">,
      peerId: args.peerUserId,
      messageId,
      at,
      bodyPreview: body,
      senderId: userId as Id<"users">,
      markRead: true,
      peerDisplayName: peerChrome.displayName,
      peerAvatarUrl: peerChrome.avatarUrl,
    });
    await upsertInboxRow(ctx, {
      userId: args.peerUserId,
      peerId: userId as Id<"users">,
      messageId,
      at,
      bodyPreview: body,
      senderId: userId as Id<"users">,
      markRead: false,
      peerDisplayName: meChrome.displayName,
      peerAvatarUrl: meChrome.avatarUrl,
    });

    return messageId;
  },
});
