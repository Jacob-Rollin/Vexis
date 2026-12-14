import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";

const joinMethod = v.union(
  v.literal("webrtc_stream"),
  v.literal("parsec"),
  v.literal("retroarch_netplay"),
);

const inviteStatus = v.union(
  v.literal("pending"),
  v.literal("accepted"),
  v.literal("declined"),
  v.literal("expired"),
  v.literal("cancelled"),
);

const publicSessionValidator = v.object({
  id: v.id("game_sessions"),
  host_id: v.id("users"),
  game_id: v.union(v.string(), v.null()),
  title: v.string(),
  join_method: joinMethod,
  is_active: v.boolean(),
  max_players: v.number(),
  netplay_mode: v.union(v.literal("host"), v.literal("relay"), v.null()),
  netplay_nick: v.union(v.string(), v.null()),
  /** Password stripped from public listActive — only on invite/own session. */
  netplay_password: v.optional(v.union(v.string(), v.null())),
  netplay_port: v.union(v.number(), v.null()),
  host_address: v.union(v.string(), v.null()),
  relay_server: v.union(v.string(), v.null()),
  core_name: v.union(v.string(), v.null()),
  rom_crc: v.union(v.string(), v.null()),
  rom_sha1: v.union(v.string(), v.null()),
  rom_filename: v.union(v.string(), v.null()),
  console_system: v.union(v.string(), v.null()),
  created_at: v.string(),
});

function mapSession(
  doc: Doc<"game_sessions">,
  opts?: { includePassword?: boolean },
) {
  return {
    id: doc._id,
    host_id: doc.hostId,
    game_id: doc.game_id,
    title: doc.title,
    join_method: doc.join_method,
    is_active: doc.is_active,
    max_players: doc.max_players,
    netplay_mode: doc.netplay_mode ?? null,
    netplay_nick: doc.netplay_nick ?? null,
    ...(opts?.includePassword
      ? { netplay_password: doc.netplay_password ?? null }
      : {}),
    netplay_port: doc.netplay_port ?? null,
    host_address: doc.host_address ?? null,
    relay_server: doc.relay_server ?? null,
    core_name: doc.core_name ?? null,
    rom_crc: doc.rom_crc ?? null,
    rom_sha1: doc.rom_sha1 ?? null,
    rom_filename: doc.rom_filename ?? null,
    console_system: doc.console_system ?? null,
    created_at: new Date(doc._creationTime).toISOString(),
  };
}

const STALE_MS = 4 * 60 * 60 * 1000;

/** Active lobbies for Multiplayer hub (password stripped). */
export const listActive = query({
  args: { limit: v.optional(v.number()) },
  returns: v.array(publicSessionValidator),
  handler: async (ctx, args) => {
    const limit = Math.min(Math.max(args.limit ?? 40, 1), 100);
    const rows = await ctx.db
      .query("game_sessions")
      .withIndex("by_active", (q) => q.eq("is_active", true))
      .order("desc")
      .take(limit * 2);
    const cutoff = Date.now() - STALE_MS;
    const fresh = rows.filter((r) => r._creationTime >= cutoff).slice(0, limit);
    return fresh.map((r) => mapSession(r));
  },
});

export const getMineActive = query({
  args: {},
  returns: v.union(publicSessionValidator, v.null()),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const rows = await ctx.db
      .query("game_sessions")
      .withIndex("by_host", (q) => q.eq("hostId", userId as Id<"users">))
      .order("desc")
      .take(10);
    const active = rows.find((r) => r.is_active);
    return active ? mapSession(active, { includePassword: true }) : null;
  },
});

/**
 * Fetch one session by id (deep link / join). Authenticated callers who know
 * the id get netplay password — listActive still strips it. Session ids are
 * unguessable; public hub never exposes passwords.
 */
export const get = query({
  args: { sessionId: v.id("game_sessions") },
  returns: v.union(publicSessionValidator, v.null()),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const doc = await ctx.db.get(args.sessionId);
    if (!doc) return null;
    return mapSession(doc, { includePassword: true });
  },
});

async function deactivateHostSessions(
  ctx: { db: any },
  hostId: Id<"users">,
) {
  const rows = await ctx.db
    .query("game_sessions")
    .withIndex("by_host", (q: any) => q.eq("hostId", hostId))
    .take(50);
  for (const row of rows) {
    if (row.is_active) {
      await ctx.db.patch(row._id, { is_active: false });
    }
  }
}

export const create = mutation({
  args: {
    title: v.string(),
    gameId: v.optional(v.union(v.string(), v.null())),
    joinMethod: v.optional(joinMethod),
    maxPlayers: v.optional(v.number()),
    netplayMode: v.optional(v.union(v.literal("host"), v.literal("relay"))),
    netplayNick: v.optional(v.union(v.string(), v.null())),
    netplayPassword: v.optional(v.union(v.string(), v.null())),
    netplayPort: v.optional(v.union(v.number(), v.null())),
    hostAddress: v.optional(v.union(v.string(), v.null())),
    relayServer: v.optional(v.union(v.string(), v.null())),
    coreName: v.optional(v.union(v.string(), v.null())),
    romCrc: v.optional(v.union(v.string(), v.null())),
    romSha1: v.optional(v.union(v.string(), v.null())),
    romFilename: v.optional(v.union(v.string(), v.null())),
    consoleSystem: v.optional(v.union(v.string(), v.null())),
  },
  returns: publicSessionValidator,
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    const me = userId as Id<"users">;
    await deactivateHostSessions(ctx, me);

    const join = args.joinMethod ?? "webrtc_stream";
    const isNetplay = join === "retroarch_netplay";
    const id = await ctx.db.insert("game_sessions", {
      hostId: me,
      game_id: args.gameId ?? null,
      title: args.title.trim().slice(0, 128) || "Party",
      join_method: join,
      is_active: true,
      max_players: Math.min(Math.max(args.maxPlayers ?? 2, 2), 16),
      netplay_mode: isNetplay ? (args.netplayMode ?? "relay") : null,
      netplay_nick: isNetplay
        ? (args.netplayNick?.trim().slice(0, 32) || null)
        : null,
      netplay_password: isNetplay
        ? (args.netplayPassword?.trim().slice(0, 64) || null)
        : null,
      netplay_port: isNetplay ? (args.netplayPort ?? 55435) : null,
      host_address: isNetplay ? (args.hostAddress?.trim() || null) : null,
      relay_server: isNetplay
        ? (args.relayServer?.trim() || "nyc")
        : null,
      core_name: args.coreName?.trim() || null,
      rom_crc: args.romCrc?.trim().toLowerCase() || null,
      rom_sha1: args.romSha1?.trim().toLowerCase() || null,
      rom_filename: args.romFilename?.trim().slice(0, 256) || null,
      console_system: args.consoleSystem?.trim() || null,
    });
    const doc = await ctx.db.get(id);
    if (!doc) throw new Error("Failed to create session");
    return mapSession(doc, { includePassword: true });
  },
});

export const end = mutation({
  args: { sessionId: v.id("game_sessions") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    const doc = await ctx.db.get(args.sessionId);
    if (!doc) return null;
    if (doc.hostId !== userId) throw new Error("Only the host can end this party");
    await ctx.db.patch(doc._id, { is_active: false });
    // Lobby hygiene — pending invites die with the session.
    const invites = await ctx.db
      .query("session_invites")
      .withIndex("by_session", (q) => q.eq("sessionId", args.sessionId))
      .take(100);
    for (const invite of invites) {
      if (invite.status === "pending") {
        await ctx.db.patch(invite._id, { status: "cancelled" });
      }
    }
    return null;
  },
});

export const sendInvite = mutation({
  args: {
    sessionId: v.id("game_sessions"),
    inviteeUserId: v.id("users"),
    body: v.optional(v.union(v.string(), v.null())),
  },
  returns: v.object({
    id: v.id("session_invites"),
    status: inviteStatus,
  }),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    const me = userId as Id<"users">;
    const session = await ctx.db.get(args.sessionId);
    if (!session || !session.is_active) {
      throw new Error("Session not found or inactive");
    }
    if (session.hostId !== me) throw new Error("Only the host can invite");
    if (args.inviteeUserId === me) {
      throw new Error("Cannot invite yourself");
    }

    // Must be accepted friends.
    const forward = await ctx.db
      .query("friendships")
      .withIndex("by_pair", (q) =>
        q.eq("requesterId", me).eq("addresseeId", args.inviteeUserId),
      )
      .unique();
    const reverse = forward
      ? null
      : await ctx.db
          .query("friendships")
          .withIndex("by_pair", (q) =>
            q
              .eq("requesterId", args.inviteeUserId)
              .eq("addresseeId", me),
          )
          .unique();
    const friendship = forward ?? reverse;
    if (!friendship || friendship.status !== "accepted") {
      throw new Error("You can only invite accepted friends");
    }

    const id = await ctx.db.insert("session_invites", {
      sessionId: args.sessionId,
      hostId: me,
      inviteeId: args.inviteeUserId,
      status: "pending",
      body: args.body?.trim().slice(0, 512) || null,
      messageId: null,
    });

    // Companion DM so inbox shows the invite.
    const msgId = await ctx.db.insert("messages", {
      senderId: me,
      receiverId: args.inviteeUserId,
      body:
        args.body?.trim() ||
        `Party invite: ${session.title} — open Multiplayer to join.`,
    });
    await ctx.db.patch(id, { messageId: msgId });

    return { id, status: "pending" as const };
  },
});

export const listMyInvites = query({
  args: {},
  returns: v.array(
    v.object({
      id: v.id("session_invites"),
      session_id: v.id("game_sessions"),
      host_id: v.id("users"),
      invitee_id: v.id("users"),
      status: inviteStatus,
      body: v.union(v.string(), v.null()),
      session: v.union(publicSessionValidator, v.null()),
    }),
  ),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    const rows = await ctx.db
      .query("session_invites")
      .withIndex("by_invitee_status", (q) =>
        q.eq("inviteeId", userId as Id<"users">).eq("status", "pending"),
      )
      .take(50);
    const out = [];
    for (const row of rows) {
      const session = await ctx.db.get(row.sessionId);
      out.push({
        id: row._id,
        session_id: row.sessionId,
        host_id: row.hostId,
        invitee_id: row.inviteeId,
        status: row.status,
        body: row.body,
        session: session
          ? mapSession(session, { includePassword: true })
          : null,
      });
    }
    return out;
  },
});

export const respondInvite = mutation({
  args: {
    inviteId: v.id("session_invites"),
    status: v.union(v.literal("accepted"), v.literal("declined")),
  },
  returns: v.object({
    id: v.id("session_invites"),
    status: inviteStatus,
  }),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    const row = await ctx.db.get(args.inviteId);
    if (!row) throw new Error("Invite not found");
    if (row.inviteeId !== userId) {
      throw new Error("Only the invitee can respond");
    }
    if (row.status !== "pending") {
      throw new Error("Invite is no longer pending");
    }
    await ctx.db.patch(row._id, { status: args.status });
    return { id: row._id, status: args.status };
  },
});
