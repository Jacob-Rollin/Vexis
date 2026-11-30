export type {
  Profile,
  ProfileStatus,
  Friendship,
  FriendshipStatus,
  GameLibraryEntry,
  UserTrophy,
  GameSession,
  JoinMethod,
  Message,
  GamepadFocusTarget,
} from "./types";

export { consoleTheme } from "./theme/tokens";
export type { ConsoleTheme } from "./theme/tokens";

export { createAppwriteClient } from "./appwrite/client";
export type { AppwriteEnv, AppwriteClients } from "./appwrite/client";

export {
  APPWRITE_ENDPOINT,
  APPWRITE_PROJECT_ID,
  APPWRITE_DATABASE_ID,
  APPWRITE_COLLECTIONS,
  APPWRITE_BUCKETS,
} from "./appwrite/constants";
export type {
  AppwriteCollectionName,
  AppwriteBucketName,
} from "./appwrite/constants";

/** @deprecated Use createAppwriteClient — Supabase backend retired. */
export { createSupabaseClient } from "./supabase/client";
/** @deprecated */
export type { SupabaseEnv } from "./supabase/client";

export {
  useGamepadNavigation,
  isGamepadConnected,
} from "./hooks/useGamepad";
export type {
  GamepadNavigationState,
  UseGamepadNavigationOptions,
} from "./hooks/useGamepad";
