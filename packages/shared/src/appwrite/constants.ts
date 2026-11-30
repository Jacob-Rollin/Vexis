/**
 * Public Appwrite Cloud coordinates for Vexis.
 * Project ID and endpoint are safe to embed; API keys are not.
 */

export const APPWRITE_ENDPOINT = "https://nyc.cloud.appwrite.io/v1" as const;
export const APPWRITE_PROJECT_ID = "6b0cc6c7002339fafca8" as const;

/** Recommended database ID — create with this ID in the Appwrite console. */
export const APPWRITE_DATABASE_ID = "vexis" as const;

export const APPWRITE_COLLECTIONS = {
  profiles: "profiles",
  friendships: "friendships",
  games_library: "games_library",
  user_trophies: "user_trophies",
  game_sessions: "game_sessions",
  messages: "messages",
} as const;

export type AppwriteCollectionName =
  (typeof APPWRITE_COLLECTIONS)[keyof typeof APPWRITE_COLLECTIONS];

export const APPWRITE_BUCKETS = {
  avatars: "avatars",
} as const;

export type AppwriteBucketName =
  (typeof APPWRITE_BUCKETS)[keyof typeof APPWRITE_BUCKETS];
