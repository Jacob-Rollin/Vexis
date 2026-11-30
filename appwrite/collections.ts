/**
 * Canonical Appwrite collection + bucket IDs for Vexis.
 * Keep in sync with SCHEMA.md and console resources Jacob creates.
 */

export const APPWRITE_DATABASE_ID = "vexis" as const;

export const APPWRITE_COLLECTIONS = {
  profiles: "profiles",
  friendships: "friendships",
  games_library: "games_library",
  user_games: "user_games",
  user_trophies: "user_trophies",
  game_sessions: "game_sessions",
  session_invites: "session_invites",
  messages: "messages",
  medals_catalog: "medals_catalog",
  user_medals: "user_medals",
} as const;

/** Appwrite Function id — server-trusted Medal awards. */
export const APPWRITE_FUNCTIONS = {
  awardMedal: "awardMedal",
} as const;

export type AppwriteCollectionId =
  (typeof APPWRITE_COLLECTIONS)[keyof typeof APPWRITE_COLLECTIONS];

export const APPWRITE_BUCKETS = {
  avatars: "avatars",
} as const;

export type AppwriteBucketId =
  (typeof APPWRITE_BUCKETS)[keyof typeof APPWRITE_BUCKETS];
