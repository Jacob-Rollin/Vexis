/**
 * Map Convex profile/social/shelf rows into the Appwrite-era ProfileView shapes
 * so chrome/JSX stays unchanged.
 */
import {
  healRaBadgeArtUrl,
  httpsArtUrl,
  mapConvexProfile,
  peekRaGameIdForAchievement,
  type ConvexPublicProfile,
  type FriendRow,
  type Friendship,
  type Profile,
  type UserGameShelfItem,
  type UserMedal,
  type UserTrophy,
} from "@retro-gaming/shared";

export function profileFromConvex(raw: ConvexPublicProfile | null | undefined): Profile | null {
  return raw ? mapConvexProfile(raw) : null;
}

export function mapConvexFriendRow(row: {
  friendship: {
    id: string;
    requester_id: string;
    addressee_id: string;
    status: Friendship["status"];
  };
  peerUserId: string;
  peer: ConvexPublicProfile | null;
}): FriendRow {
  return {
    friendship: {
      id: String(row.friendship.id),
      requester_id: String(row.friendship.requester_id),
      addressee_id: String(row.friendship.addressee_id),
      status: row.friendship.status,
    },
    peerUserId: String(row.peerUserId),
    peer: row.peer ? mapConvexProfile(row.peer) : null,
  };
}

export function mapConvexShelfRow(row: {
  id: string;
  user_id: string;
  game_id: string;
  title: string;
  console_system: string | null;
  cover_art_url: string | null;
  is_favorite: boolean;
  last_played_at: string | null;
  play_count: number;
  play_seconds?: number | null;
}): UserGameShelfItem {
  const gameId = String(row.game_id || row.id);
  // Desktop often upserts remote/library ids; when game_id is a raw RA numeric
  // id, expose it so medal game badges can join trophy.game_id → shelf cover.
  const raNumeric =
    /^\d+$/.test(gameId) && Number(gameId) > 0 ? Number(gameId) : null;
  const consoleSystem =
    typeof row.console_system === "string" && row.console_system.trim()
      ? row.console_system.trim()
      : "ARCHIVE";
  const playSeconds =
    typeof row.play_seconds === "number" &&
    Number.isFinite(row.play_seconds) &&
    row.play_seconds > 0
      ? Math.floor(row.play_seconds)
      : null;
  return {
    id: gameId,
    title: row.title || "Untitled",
    // Always a non-empty string — Overview `shortConsoleBadge` must never see null.
    console_system: consoleSystem,
    // Heal mangled media…/001906.png → /Images/001906.png at the map boundary.
    // Never pass through an unhealable raw URL (broken-image glyph source).
    cover_art_url: httpsArtUrl(row.cover_art_url),
    ra_game_id: raNumeric,
    favorite: Boolean(row.is_favorite),
    last_played_at: row.last_played_at,
    // Real Convex play_seconds only — never invent hours from play_count.
    play_seconds: playSeconds,
    banner_art_url: null,
  };
}

export function mapConvexUserMedal(row: {
  id: string;
  user_id: string;
  medal_id: string;
  unlocked_at: string;
  award_key?: string | null;
}): UserMedal {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    medal_id: row.medal_id,
    unlocked_at: row.unlocked_at,
  };
}

export function mapConvexTrophy(row: {
  id: string;
  user_id: string;
  game_id: string | null;
  ra_achievement_id: number;
  title: string;
  description: string | null;
  badge_url: string | null;
  points: number;
  unlocked_at: string;
  is_hardcore: boolean;
}): UserTrophy {
  // Peer/own rows often omit game_id or store loc_* — heal from last-good
  // RA progress so medal game badges can soft-fill / join shelf covers.
  let gameId = row.game_id?.trim() || null;
  if (!gameId || !/^\d+$/.test(gameId)) {
    const peeked = peekRaGameIdForAchievement(row.ra_achievement_id);
    if (peeked != null) gameId = String(peeked);
  }
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    game_id: gameId,
    ra_achievement_id: row.ra_achievement_id,
    title: row.title,
    description: row.description,
    // Heal bare BadgeName / mangled media…/85541 so Profile paints CDN
    // `/Badge/<id>.png` without depending on device last-good RA progress.
    badge_url: healRaBadgeArtUrl(row.badge_url) ?? row.badge_url,
    points: row.points,
    unlocked_at: row.unlocked_at,
    is_hardcore: row.is_hardcore,
  };
}
