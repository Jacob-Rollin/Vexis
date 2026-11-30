/**
 * Canonical Appwrite collection + bucket IDs for Vexis.
 * Keep in sync with SCHEMA.md and console resources Jacob creates.
 */

export const APPWRITE_DATABASE_ID = "vexis" as const;

export const APPWRITE_COLLECTIONS = {
  profiles: "profiles",
  friendships: "friendships",
  games_library: "games_library",
  user_trophies: "user_trophies",
  game_sessions: "game_sessions",
  messages: "messages",
} as const;

export type AppwriteCollectionId =
  (typeof APPWRITE_COLLECTIONS)[keyof typeof APPWRITE_COLLECTIONS];

export const APPWRITE_BUCKETS = {
  avatars: "avatars",
} as const;

export type AppwriteBucketId =
  (typeof APPWRITE_BUCKETS)[keyof typeof APPWRITE_BUCKETS];
