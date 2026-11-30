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

export {
  signUp,
  signIn,
  signOut,
  getSession,
  getProfileForCurrentUser,
  ensureProfile,
  updateProfileStatus,
  uploadAvatar,
  validateUsername,
} from "./appwrite/auth";
export type {
  SignUpInput,
  SignInInput,
  AuthSession,
} from "./appwrite/auth";

export {
  updateProfile,
  listProfilesByIds,
  findProfileByUsername,
  listFriends,
  sendFriendRequest,
  respondToFriendRequest,
  listDirectMessages,
  sendDirectMessage,
  createGameSession,
  endGameSession,
  searchGamesLibrary,
  listGamesLibrary,
} from "./appwrite/social";
export type {
  ProfilePatch,
  FriendRow,
  CreateGameSessionInput,
} from "./appwrite/social";

/** @deprecated Use createAppwriteClient — Supabase backend retired. */
export { createSupabaseClient } from "./supabase/client";
/** @deprecated */
export type { SupabaseEnv } from "./supabase/client";

export {
  useGamepadNavigation,
  isGamepadConnected,
  detectPadFamily,
  padHintLabels,
} from "./hooks/useGamepad";
export type {
  GamepadNavigationState,
  GamepadAction,
  UseGamepadNavigationOptions,
  PadFamily,
} from "./hooks/useGamepad";

export {
  playUiSfx,
  playUiSfxForMove,
  setUiSfxMuted,
  getUiSfxMuted,
  setUiSfxRespectReducedMotion,
} from "./audio/uiSfx";
export type { UiSfxKind } from "./audio/uiSfx";
