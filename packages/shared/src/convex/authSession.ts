import type { AuthSession, AuthSessionUser } from "../appwrite/auth";
import type { Profile } from "../types";

/** Convex public profile shape from `profiles.getMyProfile`. */
export type ConvexPublicProfile = {
  id: string;
  user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  status: Profile["status"];
  current_game_title: string | null;
  current_console: string | null;
  ra_username: string | null;
  is_pro: boolean;
  vx_score: number;
  sync_level: number;
  pinned_medals: string[];
  banner_theme: string;
  favorite_system: string | null;
  is_founder: boolean;
  /** Owner-only; present on getMyProfile for admin mint UI. */
  is_admin?: boolean;
  avatar_frame: string | null;
  play_streak_days: number;
  last_active_date: string | null;
  signature_game_title: string | null;
  signature_game_cover: string | null;
  /** ISO join date from Convex profile `_creationTime`. */
  created_at?: string | null;
  updated_at?: string | null;
};

/**
 * Defensive map — stale clients / partial Convex payloads must not throw on
 * first interact (missing optional fields, null username, etc.).
 */
export function mapConvexProfile(doc: ConvexPublicProfile): Profile {
  const status =
    doc.status === "online" ||
    doc.status === "in_game" ||
    doc.status === "offline"
      ? doc.status
      : "offline";
  return {
    id: String(doc?.id ?? ""),
    user_id: String(doc?.user_id ?? ""),
    username: typeof doc?.username === "string" && doc.username.trim()
      ? doc.username
      : "player",
    display_name: doc?.display_name ?? null,
    avatar_url: doc?.avatar_url ?? null,
    bio: doc?.bio ?? null,
    status,
    current_game_title: doc?.current_game_title ?? null,
    current_console: doc?.current_console ?? null,
    ra_username: doc?.ra_username ?? null,
    is_pro: Boolean(doc?.is_pro),
    vx_score: typeof doc?.vx_score === "number" ? doc.vx_score : 0,
    sync_level: typeof doc?.sync_level === "number" ? doc.sync_level : 1,
    pinned_medals: Array.isArray(doc?.pinned_medals) ? doc.pinned_medals : [],
    banner_theme: doc?.banner_theme || "indigo-horizon",
    favorite_system: doc?.favorite_system ?? null,
    is_founder: Boolean(doc?.is_founder),
    is_admin: Boolean(doc?.is_admin),
    avatar_frame: doc?.avatar_frame ?? null,
    play_streak_days:
      typeof doc?.play_streak_days === "number" ? doc.play_streak_days : 0,
    last_active_date: doc?.last_active_date ?? null,
    signature_game_title: doc?.signature_game_title ?? null,
    signature_game_cover: doc?.signature_game_cover ?? null,
    created_at: doc?.created_at ?? undefined,
    updated_at: doc?.updated_at ?? undefined,
  };
}

export function convexAuthUser(profile: Profile): AuthSessionUser {
  return {
    $id: profile.user_id,
    email: null,
    name: profile.display_name ?? profile.username,
  };
}

export function authSessionFromConvexProfile(profile: Profile): AuthSession {
  return {
    user: convexAuthUser(profile),
    profile,
  };
}
