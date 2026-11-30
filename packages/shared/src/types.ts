/** Presence / profile status shown on companion + desktop. */
export type ProfileStatus = "online" | "in_game" | "offline";

/** Friendship lifecycle. */
export type FriendshipStatus = "pending" | "accepted" | "blocked";

/** How a multiplayer session is joined. */
export type JoinMethod = "webrtc_stream" | "parsec" | "retroarch_netplay";

export interface Profile {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  status: ProfileStatus;
  current_game_title: string | null;
  current_console: string | null;
  ra_username: string | null;
  /** Never expose to other users — owner-only. */
  ra_api_key?: string | null;
  is_pro: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface Friendship {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: FriendshipStatus;
  created_at?: string;
  updated_at?: string;
}

export interface GameLibraryEntry {
  id: string;
  title: string;
  console_system: string;
  cover_art_url: string | null;
  ra_game_id: number | null;
  created_at?: string;
}

export interface UserTrophy {
  id: string;
  user_id: string;
  game_id: string | null;
  ra_achievement_id: number | null;
  title: string;
  description: string | null;
  badge_url: string | null;
  points: number;
  unlocked_at: string | null;
  is_hardcore: boolean;
  created_at?: string;
}

export interface GameSession {
  id: string;
  host_id: string;
  game_id: string | null;
  title: string;
  join_method: JoinMethod;
  is_active: boolean;
  max_players: number;
  created_at?: string;
  updated_at?: string;
}

export interface Message {
  id: string;
  sender_id: string;
  receiver_id: string | null;
  session_id: string | null;
  session_invite_id: string | null;
  body: string;
  created_at?: string;
}

/** Minimal gamepad navigation focus target (Phase 2 fills this in). */
export interface GamepadFocusTarget {
  id: string;
  element?: HTMLElement | null;
}
