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

export function mapConvexProfile(doc: ConvexPublicProfile): Profile {
  return {
    id: String(doc.id),
    user_id: String(doc.user_id),
    username: doc.username,
    display_name: doc.display_name,
    avatar_url: doc.avatar_url,
    bio: doc.bio,
    status: doc.status,
    current_game_title: doc.current_game_title,
    current_console: doc.current_console,
    ra_username: doc.ra_username,
    is_pro: doc.is_pro,
    vx_score: doc.vx_score,
    sync_level: doc.sync_level,
    pinned_medals: doc.pinned_medals ?? [],
    banner_theme: doc.banner_theme || "indigo-horizon",
    favorite_system: doc.favorite_system,
    is_founder: Boolean(doc.is_founder),
    is_admin: Boolean(doc.is_admin),
    avatar_frame: doc.avatar_frame,
    play_streak_days: doc.play_streak_days ?? 0,
    last_active_date: doc.last_active_date,
    signature_game_title: doc.signature_game_title,
    signature_game_cover: doc.signature_game_cover,
    created_at: doc.created_at ?? undefined,
    updated_at: doc.updated_at ?? undefined,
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
