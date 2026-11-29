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

export { createSupabaseClient } from "./supabase/client";
export type { SupabaseEnv } from "./supabase/client";

export {
  useGamepadNavigation,
  isGamepadConnected,
} from "./hooks/useGamepad";
export type {
  GamepadNavigationState,
  UseGamepadNavigationOptions,
} from "./hooks/useGamepad";
