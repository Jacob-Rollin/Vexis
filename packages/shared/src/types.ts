/** Presence / profile status shown on companion + desktop. */
export type ProfileStatus = "online" | "in_game" | "offline";

/** Friendship lifecycle. */
export type FriendshipStatus = "pending" | "accepted" | "blocked";

/** How a multiplayer session is joined. */
export type JoinMethod = "webrtc_stream" | "parsec" | "retroarch_netplay";

/** RetroArch netplay transport — relay/MITM preferred for living-room NAT. */
export type NetplayMode = "host" | "relay";

/** Party invite lifecycle (`session_invites` collection). */
export type SessionInviteStatus =
  | "pending"
  | "accepted"
  | "declined"
  | "expired"
  | "cancelled";

export interface Profile {
  id: string;
  /** Auth user id (`profiles.user_id`). Often equals `id` when doc id is the user id. */
  user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  status: ProfileStatus;
  current_game_title: string | null;
  current_console: string | null;
  ra_username: string | null;
  /** Never expose to other users — owner-only. */
  ra_api_key?: string | null;
  is_pro: boolean;
  /** Cumulative VX — mutated only by awardMedal Function. */
  vx_score: number;
  /** Math.floor(vx_score / 250) + 1 — Function-maintained. */
  sync_level: number;
  /** Up to 3 featured Medal catalog ids on the public gamer card. */
  pinned_medals: string[];
  /** Public banner theme id (see PROFILE_BANNER_THEMES). */
  banner_theme: string;
  /** Optional favorite console flair under the bio. */
  favorite_system: string | null;
  /** Hardware flair: Vexis Founder badge when true. */
  is_founder: boolean;
  /** Owner-only: can mint invite codes (Convex). */
  is_admin?: boolean;
  /** Optional decorative avatar frame id (see AVATAR_FRAMES). */
  avatar_frame: string | null;
  /** Consecutive calendar-day play streak (owner-synced ≤1 write/day). */
  play_streak_days: number;
  /** Local calendar YYYY-MM-DD of last streak-bumping activity. */
  last_active_date: string | null;
  /** Pinned signature game title for profile header backdrop. */
  signature_game_title: string | null;
  /** Cover URL/path for signature game backdrop. */
  signature_game_cover: string | null;
  created_at?: string;
  updated_at?: string;
}

/** Medal tier — UI chrome colors in medals/tiers. */
export type MedalTier = "standard" | "enhanced" | "elite" | "apex";

export type MedalUnlockType = "system" | "game";

export interface MedalCatalogEntry {
  id: string;
  unlock_type: MedalUnlockType;
  game_id: string | null;
  title: string;
  description: string;
  tier: MedalTier;
  vx_value: number;
  icon_name: string;
  is_secret: boolean;
}

export interface UserMedal {
  id: string;
  user_id: string;
  medal_id: string;
  unlocked_at: string;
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

/**
 * Per-user favorite / last-played row (`user_games`).
 * `game_id` is usually `games_library.$id`; local-only ROMs use `loc_<id>`.
 * Denormalized title/cover/banner let the web shelf show scraped art without a
 * catalog write (clients cannot write `games_library`).
 */
export interface UserGame {
  id: string;
  user_id: string;
  game_id: string;
  ra_game_id: number | null;
  favorite: boolean;
  last_played_at: string | null;
  play_seconds: number | null;
  title: string | null;
  console_system: string | null;
  cover_art_url: string | null;
  banner_art_url: string | null;
  /** Manual Change Cover — clients should not replace with auto-scrape art. */
  custom_cover_override?: boolean | null;
  developer?: string | null;
  publisher?: string | null;
  genre?: string | null;
  year?: string | null;
  description?: string | null;
  screenshot_urls?: string[] | null;
  created_at?: string;
  updated_at?: string;
}

/** Catalog (or denormalized) game joined with the viewer's `user_games` row. */
export interface UserGameShelfItem extends GameLibraryEntry {
  favorite: boolean;
  last_played_at: string | null;
  play_seconds: number | null;
  banner_art_url?: string | null;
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
  /** `host` = direct IP; `relay` = RetroArch MITM (default). */
  netplay_mode: NetplayMode | null;
  netplay_nick: string | null;
  /**
   * Room password. Present on invitee/host reads via `getGameSession`;
   * stripped from public `listActiveGameSessions`.
   */
  netplay_password: string | null;
  netplay_port: number | null;
  host_address: string | null;
  /** MITM preset id (e.g. `nyc`) or hostname. */
  relay_server: string | null;
  /** Libretro core basename without extension when known. */
  core_name: string | null;
  rom_crc: string | null;
  rom_sha1: string | null;
  rom_filename: string | null;
  console_system: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface SessionInvite {
  id: string;
  session_id: string;
  host_id: string;
  invitee_id: string;
  status: SessionInviteStatus;
  message_id: string | null;
  body: string | null;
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
