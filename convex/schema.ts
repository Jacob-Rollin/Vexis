import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

/**
 * Phase 1–2 schema: Auth `users` + `profiles` + `friendships` + `messages`.
 * Later: medals, sessions, user_games, parties.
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
    avatar_frame: v.union(v.string(), v.null()),
    play_streak_days: v.number(),
    last_active_date: v.union(v.string(), v.null()),
    signature_game_title: v.union(v.string(), v.null()),
    signature_game_cover: v.union(v.string(), v.null()),
  })
    .index("by_userId", ["userId"])
    .index("by_username", ["username"]),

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
});
