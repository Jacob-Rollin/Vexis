import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

/**
 * Phase 1–3 schema: Auth, profiles, friendships, messages, medals.
 * Later: sessions, user_games, parties.
 */
export default defineSchema({
  /** Convex Auth account row — keep lean; gamer card lives in `profiles`. */
  users: defineTable({}),

  profiles: defineTable({
    userId: v.id("users"),
    /** Same string as Convex Auth username (3–32 `[a-zA-Z0-9_]`). */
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
    /** Owner-only; never return to other users in public queries. */
    ra_api_key: v.optional(v.union(v.string(), v.null())),
    is_pro: v.boolean(),
    /** Mutated only by awardMedal mutation (Phase 3). */
    vx_score: v.number(),
    sync_level: v.number(),
    pinned_medals: v.array(v.string()),
    banner_theme: v.string(),
    favorite_system: v.union(v.string(), v.null()),
    is_founder: v.boolean(),
    /** Owner-only; mint invite codes. First bootstrap signup is granted admin. */
    is_admin: v.optional(v.boolean()),
    avatar_frame: v.union(v.string(), v.null()),
    play_streak_days: v.number(),
    last_active_date: v.union(v.string(), v.null()),
    signature_game_title: v.union(v.string(), v.null()),
    signature_game_cover: v.union(v.string(), v.null()),
    /** Throttled presence heartbeat (ms). Used for in_game stale detection. */
    last_seen_ms: v.optional(v.number()),
  })
    .index("by_userId", ["userId"])
    .index("by_username", ["username"]),

  /**
   * One-use signup invite codes. Rows are deleted on successful signup so
   * used codes vanish from the admin list and DB (Free-tier friendly).
   */
  invite_codes: defineTable({
    /** Normalized uppercase opaque code (8–12 chars, readable alphabet). */
    code: v.string(),
    /** When true, redeeming this code sets is_admin on the new profile. */
    grantsAdmin: v.boolean(),
    createdAt: v.number(),
    createdBy: v.optional(v.union(v.id("users"), v.null())),
  }).index("by_code", ["code"]),

  /**
   * One-shot signup tickets minted inside `signUpWithInvite` and consumed by
   * `users.createUser` in the same transaction. Blocks open signup.
   */
  signup_tickets: defineTable({
    grantsAdmin: v.boolean(),
    createdAt: v.number(),
  }),

  /** Pending admin flag until the profile row exists. */
  pending_admin_grants: defineTable({
    userId: v.id("users"),
  }).index("by_userId", ["userId"]),

  /**
   * Social graph — parties are Auth `users` ids (not profile doc ids).
   * Reactive listMine joins peer `profiles` for presence.
   */
  friendships: defineTable({
    requesterId: v.id("users"),
    addresseeId: v.id("users"),
    status: v.union(
      v.literal("pending"),
      v.literal("accepted"),
      v.literal("blocked"),
    ),
  })
    .index("by_requester", ["requesterId"])
    .index("by_addressee", ["addresseeId"])
    .index("by_pair", ["requesterId", "addresseeId"]),

  /** 1:1 DMs between Auth users (party/session invites come in Phase 4). */
  messages: defineTable({
    senderId: v.id("users"),
    receiverId: v.id("users"),
    body: v.string(),
  })
    .index("by_sender", ["senderId"])
    .index("by_receiver", ["receiverId"])
    .index("by_pair_sender", ["senderId", "receiverId"])
    .index("by_pair_receiver", ["receiverId", "senderId"]),

  /**
   * Tiny per-user DM inbox rows for chrome notifications.
   * Site-wide sub watches this table only — never full message history.
   * Later: group inbox rows share the same shape (peerId → channelId).
   */
  dm_inbox: defineTable({
    userId: v.id("users"),
    peerId: v.id("users"),
    lastMessageId: v.id("messages"),
    lastMessageAt: v.number(),
    lastBodyPreview: v.string(),
    lastSenderId: v.id("users"),
    /** When the user last opened this thread (unread = lastMessageAt > lastReadAt && lastSender ≠ me). */
    lastReadAt: v.number(),
    /**
     * Denormalized peer chrome for shell toasts — avoids joining `profiles`
     * (which would re-run listInbox on every peer heartbeat).
     */
    peerDisplayName: v.optional(v.union(v.string(), v.null())),
    peerAvatarUrl: v.optional(v.union(v.string(), v.null())),
  })
    .index("by_user", ["userId"])
    .index("by_user_peer", ["userId", "peerId"])
    .index("by_user_activity", ["userId", "lastMessageAt"]),

  /** System + RA game medals. Seeded from SYSTEM_MEDALS_SEED; RA rows upserted on award. */
  medals_catalog: defineTable({
    medalId: v.string(),
    unlock_type: v.union(v.literal("system"), v.literal("game")),
    game_id: v.union(v.string(), v.null()),
    title: v.string(),
    description: v.string(),
    tier: v.union(
      v.literal("standard"),
      v.literal("enhanced"),
      v.literal("elite"),
      v.literal("apex"),
    ),
    vx_value: v.number(),
    icon_name: v.string(),
    is_secret: v.boolean(),
  }).index("by_medalId", ["medalId"]),

  /**
   * Unlocks. `award_key` is globally unique (user-scoped), e.g.
   * `{userId}:sys_first_boot` or `{userId}:ra:{achievementId}:hc`.
   */
  user_medals: defineTable({
    userId: v.id("users"),
    medal_id: v.string(),
    award_key: v.string(),
    unlocked_at: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_award_key", ["award_key"])
    .index("by_user_medal", ["userId", "medal_id"]),

  /** RA trophy art / metadata for friend showcase (parallel to user_medals ra-*). */
  user_trophies: defineTable({
    userId: v.id("users"),
    game_id: v.union(v.string(), v.null()),
    ra_achievement_id: v.number(),
    title: v.string(),
    description: v.union(v.string(), v.null()),
    badge_url: v.union(v.string(), v.null()),
    points: v.number(),
    unlocked_at: v.number(),
    is_hardcore: v.boolean(),
  })
    .index("by_user", ["userId"])
    .index("by_user_ra", ["userId", "ra_achievement_id"]),

  /** Party / netplay lobbies (Phase 4). */
  game_sessions: defineTable({
    hostId: v.id("users"),
    game_id: v.union(v.string(), v.null()),
    title: v.string(),
    join_method: v.union(
      v.literal("webrtc_stream"),
      v.literal("parsec"),
      v.literal("retroarch_netplay"),
    ),
    is_active: v.boolean(),
    max_players: v.number(),
    netplay_mode: v.optional(
      v.union(v.literal("host"), v.literal("relay"), v.null()),
    ),
    netplay_nick: v.optional(v.union(v.string(), v.null())),
    netplay_password: v.optional(v.union(v.string(), v.null())),
    netplay_port: v.optional(v.union(v.number(), v.null())),
    host_address: v.optional(v.union(v.string(), v.null())),
    relay_server: v.optional(v.union(v.string(), v.null())),
    core_name: v.optional(v.union(v.string(), v.null())),
    rom_crc: v.optional(v.union(v.string(), v.null())),
    rom_sha1: v.optional(v.union(v.string(), v.null())),
    rom_filename: v.optional(v.union(v.string(), v.null())),
    console_system: v.optional(v.union(v.string(), v.null())),
  })
    .index("by_host", ["hostId"])
    .index("by_active", ["is_active"]),

  session_invites: defineTable({
    sessionId: v.id("game_sessions"),
    hostId: v.id("users"),
    inviteeId: v.id("users"),
    status: v.union(
      v.literal("pending"),
      v.literal("accepted"),
      v.literal("declined"),
      v.literal("expired"),
      v.literal("cancelled"),
    ),
    body: v.union(v.string(), v.null()),
    messageId: v.optional(v.union(v.id("messages"), v.null())),
  })
    .index("by_invitee_status", ["inviteeId", "status"])
    .index("by_session", ["sessionId"])
    .index("by_host", ["hostId"]),

  /** Per-user library shelf (favorites / last played). */
  user_games: defineTable({
    userId: v.id("users"),
    game_id: v.string(),
    title: v.string(),
    console_system: v.union(v.string(), v.null()),
    cover_art_url: v.union(v.string(), v.null()),
    is_favorite: v.boolean(),
    last_played_at: v.union(v.number(), v.null()),
    play_count: v.number(),
    /** Cumulative play seconds — session-end upsert piggyback (optional on legacy rows). */
    play_seconds: v.optional(v.number()),
  })
    .index("by_user", ["userId"])
    .index("by_user_game", ["userId", "game_id"]),
});
