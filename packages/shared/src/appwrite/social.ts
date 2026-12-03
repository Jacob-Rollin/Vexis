import { ID, Query, type Models } from "appwrite";
import type { AppwriteClients } from "./client";
import { APPWRITE_COLLECTIONS } from "./constants";
import {
  dualPartyPermissions,
  formatSocialError,
} from "./socialError";
import {
  friendsCacheFresh,
  getCachedFriends,
  getFriendsInflight,
  invalidateFriendsCache,
  setFriendsCache,
  setFriendsInflight,
} from "./friendsStore";
import type {
  Friendship,
  FriendshipStatus,
  GameLibraryEntry,
  GameSession,
  JoinMethod,
  Message,
  NetplayMode,
  Profile,
  ProfileStatus,
  SessionInvite,
  SessionInviteStatus,
  UserGame,
  UserGameShelfItem,
} from "../types";
import { resolveAvatarSrc } from "../avatars/resolveAvatarSrc";
import {
  httpsArtUrl,
  normalizeMediaUrls,
} from "../roms/gameMetadata";
import { fetchVxLeaderboardSnapshot } from "./leaderboardSnapshot";
import {
  DEFAULT_NETPLAY_PORT,
  DEFAULT_NETPLAY_RELAY,
  defaultNetplayMode,
  generateNetplayPassword,
  sanitizeNetplayNick,
} from "../netplay";

export { dualPartyPermissions, formatSocialError } from "./socialError";
export {
  FRIENDS_CACHE_TTL_MS,
  getCachedFriends,
  getFriendsSnapshot,
  invalidateFriendsCache,
  patchFriendsCacheFromProfileDoc,
  subscribeFriendsCache,
  friendsCacheFresh,
} from "./friendsStore";
export type { FriendsSnapshot } from "./friendsStore";

function socialThrow(err: unknown, fallback: string): never {
  throw new Error(formatSocialError(err, fallback));
}

/** Best-effort: grant requester + addressee read/update/delete on a friendship. */
async function ensureFriendshipPermissions(
  clients: AppwriteClients,
  friendship: Friendship,
): Promise<void> {
  const perms = dualPartyPermissions(
    friendship.requester_id,
    friendship.addressee_id,
  );
  if (perms.length === 0) return;
  try {
    await clients.databases.updateDocument(
      clients.databaseId,
      APPWRITE_COLLECTIONS.friendships,
      friendship.id,
      {},
      perms,
    );
  } catch {
    // Only a party with update can heal; ignore when offline / unauthorized.
  }
}

type ProfileDoc = Models.Document & {
  user_id?: string;
  username?: string;
  display_name?: string | null;
  avatar_url?: string | null;
  bio?: string | null;
  status?: ProfileStatus;
  current_game_title?: string | null;
  current_console?: string | null;
  ra_username?: string | null;
  is_pro?: boolean;
  vx_score?: number | null;
  sync_level?: number | null;
  pinned_medals?: string[] | null;
  banner_theme?: string | null;
  favorite_system?: string | null;
  is_founder?: boolean | null;
  avatar_frame?: string | null;
  play_streak_days?: number | null;
  last_active_date?: string | null;
  signature_game_title?: string | null;
  signature_game_cover?: string | null;
};

type FriendshipDoc = Models.Document & {
  requester_id?: string;
  addressee_id?: string;
  status?: FriendshipStatus;
};

type MessageDoc = Models.Document & {
  sender_id?: string;
  receiver_id?: string | null;
  session_id?: string | null;
  session_invite_id?: string | null;
  body?: string;
};

type GameSessionDoc = Models.Document & {
  host_id?: string;
  game_id?: string | null;
  title?: string;
  join_method?: JoinMethod;
  is_active?: boolean;
  max_players?: number;
  netplay_mode?: NetplayMode | null;
  netplay_nick?: string | null;
  netplay_password?: string | null;
  netplay_port?: number | null;
  host_address?: string | null;
  relay_server?: string | null;
  core_name?: string | null;
  rom_crc?: string | null;
  rom_sha1?: string | null;
  rom_filename?: string | null;
  console_system?: string | null;
};

type SessionInviteDoc = Models.Document & {
  session_id?: string;
  host_id?: string;
  invitee_id?: string;
  status?: SessionInviteStatus;
  message_id?: string | null;
  body?: string | null;
};

type GameLibraryDoc = Models.Document & {
  title?: string;
  console_system?: string;
  cover_art_url?: string | null;
  ra_game_id?: number | null;
};

type UserGameDoc = Models.Document & {
  user_id?: string;
  game_id?: string;
  ra_game_id?: number | null;
  favorite?: boolean;
  last_played_at?: string | null;
  play_seconds?: number | null;
  title?: string | null;
  console_system?: string | null;
  cover_art_url?: string | null;
  banner_art_url?: string | null;
  custom_cover_override?: boolean | null;
  developer?: string | null;
  publisher?: string | null;
  genre?: string | null;
  year?: string | null;
  description?: string | null;
  screenshot_urls?: string[] | null;
};

function mapPinnedMedals(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((id) => (typeof id === "string" ? id.trim() : ""))
    .filter(Boolean)
    .slice(0, 3);
}

function mapProfile(doc: Models.Document): Profile {
  const d = doc as ProfileDoc;
  const banner =
    typeof d.banner_theme === "string" && d.banner_theme.trim()
      ? d.banner_theme.trim()
      : "indigo-horizon";
  const rawAvatar =
    typeof d.avatar_url === "string" && d.avatar_url.trim()
      ? d.avatar_url.trim()
      : null;
  return {
    id: d.$id,
    user_id: String(d.user_id ?? d.$id),
    username: String(d.username ?? ""),
    display_name: d.display_name ?? null,
    // Canonical pool paths / Storage ?project= so friends see the saved avatar.
    avatar_url: rawAvatar ? resolveAvatarSrc(rawAvatar) : null,
    bio: d.bio ?? null,
    status: d.status ?? "offline",
    current_game_title: d.current_game_title ?? null,
    current_console: d.current_console ?? null,
    ra_username: d.ra_username ?? null,
    is_pro: Boolean(d.is_pro),
    vx_score: Number(d.vx_score ?? 0),
    sync_level: Math.max(1, Number(d.sync_level ?? 1)),
    pinned_medals: mapPinnedMedals(d.pinned_medals),
    banner_theme: banner,
    favorite_system:
      typeof d.favorite_system === "string" && d.favorite_system.trim()
        ? d.favorite_system.trim()
        : null,
    is_founder: Boolean(d.is_founder),
    avatar_frame:
      typeof d.avatar_frame === "string" && d.avatar_frame.trim()
        ? d.avatar_frame.trim()
        : null,
    play_streak_days: Math.max(0, Math.floor(Number(d.play_streak_days ?? 0))),
    last_active_date:
      typeof d.last_active_date === "string" && d.last_active_date.trim()
        ? d.last_active_date.trim()
        : null,
    signature_game_title:
      typeof d.signature_game_title === "string" && d.signature_game_title.trim()
        ? d.signature_game_title.trim()
        : null,
    signature_game_cover:
      typeof d.signature_game_cover === "string" && d.signature_game_cover.trim()
        ? d.signature_game_cover.trim()
        : null,
    created_at: d.$createdAt,
    updated_at: d.$updatedAt,
  };
}

function mapFriendship(doc: Models.Document): Friendship {
  const d = doc as FriendshipDoc;
  return {
    id: d.$id,
    requester_id: String(d.requester_id ?? ""),
    addressee_id: String(d.addressee_id ?? ""),
    status: d.status ?? "pending",
    created_at: d.$createdAt,
    updated_at: d.$updatedAt,
  };
}

function mapMessage(doc: Models.Document): Message {
  const d = doc as MessageDoc;
  return {
    id: d.$id,
    sender_id: String(d.sender_id ?? ""),
    receiver_id: d.receiver_id ?? null,
    session_id: d.session_id ?? null,
    session_invite_id: d.session_invite_id ?? null,
    body: String(d.body ?? ""),
    created_at: d.$createdAt,
  };
}

function mapSession(
  doc: Models.Document,
  opts?: { includePassword?: boolean },
): GameSession {
  const d = doc as GameSessionDoc;
  const includePassword = opts?.includePassword !== false;
  return {
    id: d.$id,
    host_id: String(d.host_id ?? ""),
    game_id: d.game_id ?? null,
    title: String(d.title ?? ""),
    join_method: d.join_method ?? "webrtc_stream",
    is_active: Boolean(d.is_active),
    max_players: typeof d.max_players === "number" ? d.max_players : 2,
    netplay_mode: d.netplay_mode ?? null,
    netplay_nick:
      typeof d.netplay_nick === "string" && d.netplay_nick.trim()
        ? d.netplay_nick.trim()
        : null,
    netplay_password:
      includePassword &&
      typeof d.netplay_password === "string" &&
      d.netplay_password.trim()
        ? d.netplay_password.trim()
        : null,
    netplay_port:
      typeof d.netplay_port === "number" && Number.isFinite(d.netplay_port)
        ? d.netplay_port
        : null,
    host_address:
      typeof d.host_address === "string" && d.host_address.trim()
        ? d.host_address.trim()
        : null,
    relay_server:
      typeof d.relay_server === "string" && d.relay_server.trim()
        ? d.relay_server.trim()
        : null,
    core_name:
      typeof d.core_name === "string" && d.core_name.trim()
        ? d.core_name.trim()
        : null,
    rom_crc:
      typeof d.rom_crc === "string" && d.rom_crc.trim()
        ? d.rom_crc.trim().toLowerCase()
        : null,
    rom_sha1:
      typeof d.rom_sha1 === "string" && d.rom_sha1.trim()
        ? d.rom_sha1.trim().toLowerCase()
        : null,
    rom_filename:
      typeof d.rom_filename === "string" && d.rom_filename.trim()
        ? d.rom_filename.trim()
        : null,
    console_system:
      typeof d.console_system === "string" && d.console_system.trim()
        ? d.console_system.trim()
        : null,
    created_at: d.$createdAt,
    updated_at: d.$updatedAt,
  };
}

function mapSessionInvite(doc: Models.Document): SessionInvite {
  const d = doc as SessionInviteDoc;
  return {
    id: d.$id,
    session_id: String(d.session_id ?? ""),
    host_id: String(d.host_id ?? ""),
    invitee_id: String(d.invitee_id ?? ""),
    status: d.status ?? "pending",
    message_id: d.message_id ?? null,
    body:
      typeof d.body === "string" && d.body.trim() ? d.body.trim() : null,
    created_at: d.$createdAt,
    updated_at: d.$updatedAt,
  };
}

/** Public Multiplayer list — never expose room passwords. */
function mapSessionPublic(doc: Models.Document): GameSession {
  return mapSession(doc, { includePassword: false });
}

function mapGame(doc: Models.Document): GameLibraryEntry {
  const d = doc as GameLibraryDoc;
  return {
    id: d.$id,
    title: String(d.title ?? ""),
    console_system: String(d.console_system ?? ""),
    cover_art_url: httpsArtUrl(d.cover_art_url),
    ra_game_id: typeof d.ra_game_id === "number" ? d.ra_game_id : null,
    created_at: d.$createdAt,
  };
}

function mapUserGame(doc: Models.Document): UserGame {
  const d = doc as UserGameDoc;
  return {
    id: d.$id,
    user_id: String(d.user_id ?? ""),
    game_id: String(d.game_id ?? ""),
    ra_game_id: typeof d.ra_game_id === "number" ? d.ra_game_id : null,
    favorite: Boolean(d.favorite),
    last_played_at:
      typeof d.last_played_at === "string" && d.last_played_at
        ? d.last_played_at
        : null,
    title:
      typeof d.title === "string" && d.title.trim() ? d.title.trim() : null,
    console_system:
      typeof d.console_system === "string" && d.console_system.trim()
        ? d.console_system.trim()
        : null,
    cover_art_url: httpsArtUrl(d.cover_art_url),
    banner_art_url: httpsArtUrl(d.banner_art_url),
    custom_cover_override: Boolean(d.custom_cover_override),
    developer:
      typeof d.developer === "string" && d.developer.trim()
        ? d.developer.trim()
        : null,
    publisher:
      typeof d.publisher === "string" && d.publisher.trim()
        ? d.publisher.trim()
        : null,
    genre:
      typeof d.genre === "string" && d.genre.trim() ? d.genre.trim() : null,
    year: typeof d.year === "string" && d.year.trim() ? d.year.trim() : null,
    description:
      typeof d.description === "string" && d.description.trim()
        ? d.description.trim()
        : null,
    screenshot_urls: Array.isArray(d.screenshot_urls)
      ? normalizeMediaUrls(d.screenshot_urls, 8)
      : null,
    play_seconds:
      typeof d.play_seconds === "number" && Number.isFinite(d.play_seconds)
        ? Math.max(0, Math.floor(d.play_seconds))
        : null,
    created_at: d.$createdAt,
    updated_at: d.$updatedAt,
  };
}

export type ProfilePatch = {
  display_name?: string | null;
  bio?: string | null;
  avatar_url?: string | null;
  status?: ProfileStatus;
  current_game_title?: string | null;
  current_console?: string | null;
  ra_username?: string | null;
  /** Up to 3 Medal catalog ids for the public showcase. */
  pinned_medals?: string[];
  banner_theme?: string | null;
  favorite_system?: string | null;
  is_founder?: boolean;
  avatar_frame?: string | null;
  play_streak_days?: number;
  last_active_date?: string | null;
  signature_game_title?: string | null;
  signature_game_cover?: string | null;
};

/** Patch owner profile fields (presence, avatar URL, display name, RA username). */
export async function updateProfile(
  clients: AppwriteClients,
  profileId: string,
  patch: ProfilePatch,
  opts?: { current?: Profile | null },
): Promise<Profile> {
  const current = opts?.current;
  if (current && current.id === profileId) {
    const nextStatus = patch.status ?? current.status;
    const nextTitle =
      patch.current_game_title !== undefined
        ? patch.current_game_title
        : current.current_game_title;
    const nextConsole =
      patch.current_console !== undefined
        ? patch.current_console
        : current.current_console;
    const presenceOnly =
      Object.keys(patch).every((k) =>
        k === "status" ||
        k === "current_game_title" ||
        k === "current_console",
      );
    if (
      presenceOnly &&
      nextStatus === current.status &&
      nextTitle === current.current_game_title &&
      nextConsole === current.current_console
    ) {
      return current;
    }
  }
  const doc = await clients.databases.updateDocument(
    clients.databaseId,
    APPWRITE_COLLECTIONS.profiles,
    profileId,
    patch,
  );
  return mapProfile(doc);
}

/** Navbar / friends-list fields — keep Query.select tight for free-tier reads. */
const PROFILE_SEARCH_SELECT = [
  "user_id",
  "username",
  "display_name",
  "avatar_url",
  "status",
  "current_game_title",
  "vx_score",
] as const;

/** Friends rail / chat presence — lean select (no bio / pins / RA). */
const PROFILE_FRIENDS_SELECT = [
  "user_id",
  "username",
  "display_name",
  "avatar_url",
  "status",
  "current_game_title",
  "current_console",
  "vx_score",
  "sync_level",
  "avatar_frame",
] as const;

/**
 * Full public gamer card — Friend Profile hub needs pinned medals, bio,
 * signature cover, streak, RA handle. Still omits encrypted ra_api_key.
 */
const PROFILE_CARD_SELECT = [
  ...PROFILE_FRIENDS_SELECT,
  "bio",
  "pinned_medals",
  "ra_username",
  "banner_theme",
  "favorite_system",
  "is_founder",
  "play_streak_days",
  "last_active_date",
  "signature_game_title",
  "signature_game_cover",
] as const;

/** `friends` = rail/presence lean select; `card` = public profile showcase. */
export type ProfileListSelect = "friends" | "card";

function profileSelectFields(
  select: ProfileListSelect | undefined,
): readonly string[] {
  return select === "card" ? PROFILE_CARD_SELECT : PROFILE_FRIENDS_SELECT;
}

export async function listProfilesByIds(
  clients: AppwriteClients,
  userIds: string[],
  opts?: { select?: ProfileListSelect },
): Promise<Profile[]> {
  const unique = [...new Set(userIds.filter(Boolean))];
  if (unique.length === 0) return [];
  const selectFields = [...profileSelectFields(opts?.select)];

  const results: Profile[] = [];
  const seen = new Set<string>();
  // Signup uses Auth user id as profile $id — batch by $id (limit 50).
  for (let i = 0; i < unique.length; i += 50) {
    const chunk = unique.slice(i, i + 50);
    try {
      const list = await clients.databases.listDocuments(
        clients.databaseId,
        APPWRITE_COLLECTIONS.profiles,
        [
          Query.equal("$id", chunk),
          Query.select(selectFields),
          Query.limit(50),
        ],
      );
      for (const doc of list.documents) {
        const mapped = mapProfile(doc);
        results.push(mapped);
        seen.add(mapped.id);
        if (mapped.user_id) seen.add(mapped.user_id);
      }
    } catch {
      // Select / index may be missing — full docs for this chunk.
      try {
        const list = await clients.databases.listDocuments(
          clients.databaseId,
          APPWRITE_COLLECTIONS.profiles,
          [Query.equal("$id", chunk), Query.limit(50)],
        );
        for (const doc of list.documents) {
          const mapped = mapProfile(doc);
          results.push(mapped);
          seen.add(mapped.id);
          if (mapped.user_id) seen.add(mapped.user_id);
        }
      } catch {
        // Fall through to user_id for this chunk.
      }
    }
    const missing = chunk.filter((id) => !seen.has(id));
    if (missing.length === 0) continue;
    try {
      const list = await clients.databases.listDocuments(
        clients.databaseId,
        APPWRITE_COLLECTIONS.profiles,
        [
          Query.equal("user_id", missing),
          Query.select(selectFields),
          Query.limit(50),
        ],
      );
      for (const doc of list.documents) {
        const mapped = mapProfile(doc);
        if (seen.has(mapped.id)) continue;
        results.push(mapped);
        seen.add(mapped.id);
        if (mapped.user_id) seen.add(mapped.user_id);
      }
    } catch {
      try {
        const list = await clients.databases.listDocuments(
          clients.databaseId,
          APPWRITE_COLLECTIONS.profiles,
          [Query.equal("user_id", missing), Query.limit(50)],
        );
        for (const doc of list.documents) {
          const mapped = mapProfile(doc);
          if (seen.has(mapped.id)) continue;
          results.push(mapped);
          seen.add(mapped.id);
          if (mapped.user_id) seen.add(mapped.user_id);
        }
      } catch {
        // Missing collection / perms — skip chunk.
      }
    }
  }
  return results;
}

export async function findProfileByUsername(
  clients: AppwriteClients,
  username: string,
): Promise<Profile | null> {
  const handle = username.trim();
  if (!handle) return null;

  // Exact match first (works for guests when profiles have public read).
  try {
    const list = await clients.databases.listDocuments(
      clients.databaseId,
      APPWRITE_COLLECTIONS.profiles,
      [Query.equal("username", handle), Query.limit(1)],
    );
    if (list.documents.length > 0) {
      return mapProfile(list.documents[0]!);
    }
  } catch {
    // Fall through to case-insensitive scan for public / guest reads.
  }

  // Case-insensitive fallback — public username lookup when logged out.
  try {
    const lower = handle.toLowerCase();
    const list = await clients.databases.listDocuments(
      clients.databaseId,
      APPWRITE_COLLECTIONS.profiles,
      [Query.limit(100), Query.orderAsc("username")],
    );
    const hit = list.documents
      .map(mapProfile)
      .find((p) => p.username.toLowerCase() === lower);
    return hit ?? null;
  } catch {
    return null;
  }
}

/**
 * Profile search for the web navbar. Prefers `Query.search` on username;
 * falls back to prefix / contains client filter when the search index is missing.
 */
export async function searchProfiles(
  clients: AppwriteClients,
  query: string,
  limit = 8,
): Promise<Profile[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  try {
    const list = await clients.databases.listDocuments(
      clients.databaseId,
      APPWRITE_COLLECTIONS.profiles,
      [
        Query.search("username", q),
        Query.select([...PROFILE_SEARCH_SELECT]),
        Query.limit(limit),
      ],
    );
    if (list.documents.length > 0) {
      return list.documents.map(mapProfile);
    }
  } catch {
    // Search index / select may be missing — try startsWith / scan below.
  }

  try {
    const list = await clients.databases.listDocuments(
      clients.databaseId,
      APPWRITE_COLLECTIONS.profiles,
      [
        Query.startsWith("username", q),
        Query.select([...PROFILE_SEARCH_SELECT]),
        Query.limit(limit),
      ],
    );
    if (list.documents.length > 0) {
      return list.documents.map(mapProfile);
    }
  } catch {
    // Attribute index may be missing.
  }

  const filterLocal = (docs: Models.Document[]) => {
    const lower = q.toLowerCase();
    return docs
      .map(mapProfile)
      .filter(
        (p) =>
          p.username.toLowerCase().includes(lower) ||
          (p.display_name ?? "").toLowerCase().includes(lower),
      )
      .slice(0, limit);
  };

  try {
    const list = await clients.databases.listDocuments(
      clients.databaseId,
      APPWRITE_COLLECTIONS.profiles,
      [
        Query.select([...PROFILE_SEARCH_SELECT]),
        Query.limit(50),
        Query.orderAsc("username"),
      ],
    );
    return filterLocal(list.documents);
  } catch {
    try {
      const list = await clients.databases.listDocuments(
        clients.databaseId,
        APPWRITE_COLLECTIONS.profiles,
        [Query.limit(50), Query.orderAsc("username")],
      );
      return filterLocal(list.documents);
    } catch {
      return [];
    }
  }
}

/**
 * Top VX scores for the Medals hub leaderboard.
 * D1 Worker snapshot is the only client read path — Appwrite profiles remain
 * the write source (awardMedal / presence); cron owns Appwrite→D1 sync.
 * Never dual-read the board from Appwrite listDocuments.
 */
export async function listVxLeaderboard(
  _clients: AppwriteClients | null,
  limit = 20,
): Promise<Profile[]> {
  const fromWorker = await fetchVxLeaderboardSnapshot(limit).catch(() => null);
  if (fromWorker && fromWorker.length > 0) {
    return fromWorker;
  }
  return [];
}

const STALE_SESSION_MS = 4 * 60 * 60 * 1000;

/** Active lobbies from `game_sessions` — newest per host, drop stale (>4h). */
export async function listActiveGameSessions(
  clients: AppwriteClients,
  limit = 24,
): Promise<GameSession[]> {
  try {
    const list = await clients.databases.listDocuments(
      clients.databaseId,
      APPWRITE_COLLECTIONS.game_sessions,
      [
        Query.equal("is_active", true),
        Query.orderDesc("$createdAt"),
        // Over-fetch so host dedupe still fills `limit`.
        Query.limit(Math.min(100, Math.max(limit * 4, limit))),
      ],
    );
    const cutoff = Date.now() - STALE_SESSION_MS;
    const seenHosts = new Set<string>();
    const fresh: GameSession[] = [];
    for (const doc of list.documents) {
      // Strip netplay_password from public lobby cards.
      const session = mapSessionPublic(doc);
      const created = session.created_at
        ? Date.parse(session.created_at)
        : NaN;
      if (Number.isFinite(created) && created < cutoff) continue;
      if (!session.host_id || seenHosts.has(session.host_id)) continue;
      seenHosts.add(session.host_id);
      fresh.push(session);
      if (fresh.length >= limit) break;
    }
    return fresh;
  } catch {
    return [];
  }
}

/** Mark every active session for a host inactive (avoids duplicate lobbies). */
export async function deactivateActiveSessionsForHost(
  clients: AppwriteClients,
  hostId: string,
): Promise<void> {
  try {
    const list = await clients.databases.listDocuments(
      clients.databaseId,
      APPWRITE_COLLECTIONS.game_sessions,
      [
        Query.equal("host_id", hostId),
        Query.equal("is_active", true),
        Query.limit(50),
      ],
    );
    await Promise.all(
      list.documents.map((doc) =>
        clients.databases
          .updateDocument(
            clients.databaseId,
            APPWRITE_COLLECTIONS.game_sessions,
            doc.$id,
            { is_active: false },
          )
          .catch(() => null),
      ),
    );
  } catch {
    // Best-effort — create still proceeds.
  }
}

export type FriendRow = {
  friendship: Friendship;
  peer: Profile | null;
  peerUserId: string;
};

export type ListFriendsOptions = {
  /** Bypass TTL / in-flight cache (after send / accept / cancel). */
  force?: boolean;
};

async function fetchFriendsUncached(
  clients: AppwriteClients,
  userId: string,
): Promise<FriendRow[]> {
  const [asRequester, asAddressee] = await Promise.all([
    clients.databases.listDocuments(
      clients.databaseId,
      APPWRITE_COLLECTIONS.friendships,
      [Query.equal("requester_id", userId), Query.limit(100)],
    ),
    clients.databases.listDocuments(
      clients.databaseId,
      APPWRITE_COLLECTIONS.friendships,
      [Query.equal("addressee_id", userId), Query.limit(100)],
    ),
  ]);

  // Deduplicate if a doc matched both queries (should not happen).
  const byId = new Map<string, Friendship>();
  for (const doc of [
    ...asRequester.documents,
    ...asAddressee.documents,
  ]) {
    const f = mapFriendship(doc);
    if (!byId.has(f.id)) byId.set(f.id, f);
  }
  const friendships = [...byId.values()].filter(
    (f) => f.status === "accepted" || f.status === "pending",
  );

  // Heal creator-only ACLs on outgoing pending so the addressee can Accept.
  await Promise.all(
    friendships
      .filter(
        (f) => f.status === "pending" && f.requester_id === userId,
      )
      .map((f) => ensureFriendshipPermissions(clients, f)),
  );

  const peerIds = friendships.map((f) =>
    f.requester_id === userId ? f.addressee_id : f.requester_id,
  );
  const peers = await listProfilesByIds(clients, peerIds);
  // Friendships store Auth user ids — index by profiles.user_id and by $id
  // (signup sets document id = user id; older/healed docs may diverge).
  const byUserId = new Map<string, Profile>();
  for (const p of peers) {
    byUserId.set(p.id, p);
    if (p.user_id) byUserId.set(p.user_id, p);
  }

  return friendships.map((friendship) => {
    const peerUserId =
      friendship.requester_id === userId
        ? friendship.addressee_id
        : friendship.requester_id;
    return {
      friendship,
      peerUserId,
      peer: byUserId.get(peerUserId) ?? null,
    };
  });
}

/**
 * Accepted + pending friendships for a user, with peer profiles.
 * Shares a 60s in-memory TTL + in-flight promise **per userId** across rail /
 * chat / bell / overlay / profile pages so remounts and peer profile views do
 * not thrash each other (multi-key cache).
 */
export async function listFriends(
  clients: AppwriteClients,
  userId: string,
  opts?: ListFriendsOptions,
): Promise<FriendRow[]> {
  if (!opts?.force) {
    if (friendsCacheFresh(userId)) {
      return getCachedFriends(userId) ?? [];
    }
    const pending = getFriendsInflight(userId);
    if (pending) return pending;
  }

  const request = fetchFriendsUncached(clients, userId)
    .then((rows) => setFriendsCache(userId, rows))
    .finally(() => {
      setFriendsInflight(userId, null);
    });
  setFriendsInflight(userId, request);
  return request;
}

/**
 * Peer / public profile friends list — same fetch as listFriends but never
 * force-refreshes; use when viewing another player's graph so soft TTL applies.
 */
export async function listFriendsForProfile(
  clients: AppwriteClients,
  profileUserId: string,
): Promise<FriendRow[]> {
  return listFriends(clients, profileUserId, { force: false });
}

/** Existing friendship between two users (either direction), if any. */
async function findFriendshipBetween(
  clients: AppwriteClients,
  userA: string,
  userB: string,
): Promise<Friendship | null> {
  const [aAsRequester, bAsRequester] = await Promise.all([
    clients.databases.listDocuments(
      clients.databaseId,
      APPWRITE_COLLECTIONS.friendships,
      [
        Query.equal("requester_id", userA),
        Query.equal("addressee_id", userB),
        Query.limit(1),
      ],
    ),
    clients.databases.listDocuments(
      clients.databaseId,
      APPWRITE_COLLECTIONS.friendships,
      [
        Query.equal("requester_id", userB),
        Query.equal("addressee_id", userA),
        Query.limit(1),
      ],
    ),
  ]);
  const doc = aAsRequester.documents[0] ?? bAsRequester.documents[0];
  return doc ? mapFriendship(doc) : null;
}

export async function sendFriendRequest(
  clients: AppwriteClients,
  requesterId: string,
  addresseeUsername: string,
): Promise<Friendship> {
  const peer = await findProfileByUsername(clients, addresseeUsername);
  if (!peer) throw new Error("No player found with that username.");
  if (peer.id === requesterId) {
    throw new Error("You cannot friend yourself.");
  }

  // Guard duplicates — reuse existing pending instead of a second row.
  const existing = await findFriendshipBetween(clients, requesterId, peer.id);
  if (existing) {
    if (existing.status === "accepted") {
      throw new Error("You are already friends with this player.");
    }
    if (existing.status === "blocked") {
      throw new Error("Unable to send a friend request to this player.");
    }
    // pending — heal dual-party ACL (legacy creator-only docs) then reuse.
    await ensureFriendshipPermissions(clients, existing);
    invalidateFriendsCache(requesterId);
    return existing;
  }

  try {
    const doc = await clients.databases.createDocument(
      clients.databaseId,
      APPWRITE_COLLECTIONS.friendships,
      ID.unique(),
      {
        requester_id: requesterId,
        addressee_id: peer.id,
        status: "pending",
      },
      dualPartyPermissions(requesterId, peer.id),
    );
    invalidateFriendsCache(requesterId);
    return mapFriendship(doc);
  } catch (err) {
    socialThrow(err, "Could not send friend request.");
  }
}

export async function respondToFriendRequest(
  clients: AppwriteClients,
  friendshipId: string,
  status: Extract<FriendshipStatus, "accepted" | "blocked">,
): Promise<Friendship> {
  const existing = await clients.databases.getDocument(
    clients.databaseId,
    APPWRITE_COLLECTIONS.friendships,
    friendshipId,
  );
  const friendship = mapFriendship(existing);
  if (friendship.status !== "pending") {
    throw new Error("Only pending friend requests can be updated.");
  }
  // Addressee Accept / Deny only — sender uses cancelFriendRequest.
  const me = await clients.account.get();
  if (friendship.addressee_id !== me.$id) {
    throw new Error("Only the recipient can accept or deny this request.");
  }

  try {
    const doc = await clients.databases.updateDocument(
      clients.databaseId,
      APPWRITE_COLLECTIONS.friendships,
      friendshipId,
      { status },
    );
    invalidateFriendsCache(friendship.addressee_id);
    invalidateFriendsCache(friendship.requester_id);
    return mapFriendship(doc);
  } catch (err) {
    socialThrow(
      err,
      status === "accepted"
        ? "Could not accept friend request."
        : "Could not deny friend request.",
    );
  }
}

/**
 * Cancel an outgoing pending friend request (sender only).
 * Deletes the friendship doc so a later invite can create a fresh pending row.
 */
export async function cancelFriendRequest(
  clients: AppwriteClients,
  friendshipId: string,
  requesterId: string,
): Promise<void> {
  const doc = await clients.databases.getDocument(
    clients.databaseId,
    APPWRITE_COLLECTIONS.friendships,
    friendshipId,
  );
  const friendship = mapFriendship(doc);
  if (friendship.requester_id !== requesterId) {
    throw new Error("Only the sender can cancel this request.");
  }
  if (friendship.status !== "pending") {
    throw new Error("Only pending requests can be cancelled.");
  }
  try {
    await clients.databases.deleteDocument(
      clients.databaseId,
      APPWRITE_COLLECTIONS.friendships,
      friendshipId,
    );
    invalidateFriendsCache(requesterId);
    invalidateFriendsCache(friendship.addressee_id);
  } catch (err) {
    socialThrow(err, "Could not cancel friend request.");
  }
}

/**
 * Remove an accepted friendship (either party). Deletes the doc so either
 * user can send a fresh request later.
 */
export async function removeFriendship(
  clients: AppwriteClients,
  friendshipId: string,
  userId: string,
): Promise<void> {
  const doc = await clients.databases.getDocument(
    clients.databaseId,
    APPWRITE_COLLECTIONS.friendships,
    friendshipId,
  );
  const friendship = mapFriendship(doc);
  if (
    friendship.requester_id !== userId &&
    friendship.addressee_id !== userId
  ) {
    throw new Error("Only a party to this friendship can remove it.");
  }
  if (friendship.status !== "accepted") {
    throw new Error("Only accepted friendships can be removed.");
  }
  try {
    await clients.databases.deleteDocument(
      clients.databaseId,
      APPWRITE_COLLECTIONS.friendships,
      friendshipId,
    );
    invalidateFriendsCache(friendship.requester_id);
    invalidateFriendsCache(friendship.addressee_id);
  } catch (err) {
    socialThrow(err, "Could not remove friend.");
  }
}

export async function listDirectMessages(
  clients: AppwriteClients,
  userId: string,
  peerUserId: string,
): Promise<Message[]> {
  const [sent, received] = await Promise.all([
    clients.databases.listDocuments(
      clients.databaseId,
      APPWRITE_COLLECTIONS.messages,
      [
        Query.equal("sender_id", userId),
        Query.equal("receiver_id", peerUserId),
        Query.orderDesc("$createdAt"),
        Query.limit(50),
      ],
    ),
    clients.databases.listDocuments(
      clients.databaseId,
      APPWRITE_COLLECTIONS.messages,
      [
        Query.equal("sender_id", peerUserId),
        Query.equal("receiver_id", userId),
        Query.orderDesc("$createdAt"),
        Query.limit(50),
      ],
    ),
  ]);

  const all = [
    ...sent.documents.map(mapMessage),
    ...received.documents.map(mapMessage),
  ].sort((a, b) => {
    const ta = a.created_at ?? "";
    const tb = b.created_at ?? "";
    return ta.localeCompare(tb);
  });
  return all;
}

/** Recent DMs / invites addressed to the current user (newest first). */
export async function listInboxMessages(
  clients: AppwriteClients,
  userId: string,
  limit = 25,
): Promise<Message[]> {
  const list = await clients.databases.listDocuments(
    clients.databaseId,
    APPWRITE_COLLECTIONS.messages,
    [
      Query.equal("receiver_id", userId),
      Query.orderDesc("$createdAt"),
      Query.limit(Math.min(100, Math.max(1, limit))),
    ],
  );
  return list.documents.map(mapMessage);
}

export async function sendDirectMessage(
  clients: AppwriteClients,
  senderId: string,
  receiverId: string,
  body: string,
): Promise<Message> {
  const trimmed = body.trim();
  if (!trimmed) throw new Error("Message cannot be empty.");
  try {
    const doc = await clients.databases.createDocument(
      clients.databaseId,
      APPWRITE_COLLECTIONS.messages,
      ID.unique(),
      {
        sender_id: senderId,
        receiver_id: receiverId,
        body: trimmed.slice(0, 4096),
      },
      dualPartyPermissions(senderId, receiverId),
    );
    return mapMessage(doc);
  } catch (err) {
    socialThrow(err, "Could not send message.");
  }
}

export type CreateGameSessionInput = {
  hostId: string;
  title: string;
  gameId?: string | null;
  joinMethod?: JoinMethod;
  maxPlayers?: number;
  netplayMode?: NetplayMode | null;
  netplayNick?: string | null;
  netplayPassword?: string | null;
  netplayPort?: number | null;
  hostAddress?: string | null;
  relayServer?: string | null;
  coreName?: string | null;
  romCrc?: string | null;
  romSha1?: string | null;
  romFilename?: string | null;
  consoleSystem?: string | null;
};

/** Record a local launch as an active lobby (closes any prior lobbies for host). */
export async function createGameSession(
  clients: AppwriteClients,
  input: CreateGameSessionInput,
): Promise<GameSession> {
  await deactivateActiveSessionsForHost(clients, input.hostId);
  const joinMethod = input.joinMethod ?? "webrtc_stream";
  const isNetplay = joinMethod === "retroarch_netplay";
  const payload: Record<string, unknown> = {
    host_id: input.hostId,
    game_id: input.gameId ?? null,
    title: input.title.slice(0, 128),
    join_method: joinMethod,
    is_active: true,
    max_players: input.maxPlayers ?? 2,
  };

  if (isNetplay) {
    payload.netplay_mode = input.netplayMode ?? defaultNetplayMode();
    payload.netplay_nick = sanitizeNetplayNick(input.netplayNick);
    payload.netplay_password =
      input.netplayPassword?.trim() || generateNetplayPassword();
    payload.netplay_port = input.netplayPort ?? DEFAULT_NETPLAY_PORT;
    payload.host_address = input.hostAddress ?? null;
    payload.relay_server =
      input.relayServer?.trim() || DEFAULT_NETPLAY_RELAY;
    payload.core_name = input.coreName?.trim() || null;
    payload.rom_crc = input.romCrc?.trim()?.toLowerCase() || null;
    payload.rom_sha1 = input.romSha1?.trim()?.toLowerCase() || null;
    payload.rom_filename = input.romFilename?.trim()?.slice(0, 256) || null;
    payload.console_system = input.consoleSystem?.trim() || null;
  }

  const doc = await clients.databases.createDocument(
    clients.databaseId,
    APPWRITE_COLLECTIONS.game_sessions,
    ID.unique(),
    payload,
  );
  return mapSession(doc);
}

export type UpdateGameSessionPatch = {
  netplayMode?: NetplayMode | null;
  netplayNick?: string | null;
  netplayPassword?: string | null;
  netplayPort?: number | null;
  hostAddress?: string | null;
  relayServer?: string | null;
  coreName?: string | null;
  romCrc?: string | null;
  romSha1?: string | null;
  romFilename?: string | null;
  consoleSystem?: string | null;
  maxPlayers?: number;
  isActive?: boolean;
};

/** Patch join payload after spawn (core basename, relay, etc.). */
export async function updateGameSession(
  clients: AppwriteClients,
  sessionId: string,
  patch: UpdateGameSessionPatch,
): Promise<GameSession> {
  const data: Record<string, unknown> = {};
  if (patch.netplayMode !== undefined) data.netplay_mode = patch.netplayMode;
  if (patch.netplayNick !== undefined) {
    data.netplay_nick = patch.netplayNick
      ? sanitizeNetplayNick(patch.netplayNick)
      : null;
  }
  if (patch.netplayPassword !== undefined) {
    data.netplay_password = patch.netplayPassword?.trim() || null;
  }
  if (patch.netplayPort !== undefined) data.netplay_port = patch.netplayPort;
  if (patch.hostAddress !== undefined) {
    data.host_address = patch.hostAddress?.trim() || null;
  }
  if (patch.relayServer !== undefined) {
    data.relay_server = patch.relayServer?.trim() || null;
  }
  if (patch.coreName !== undefined) {
    data.core_name = patch.coreName?.trim() || null;
  }
  if (patch.romCrc !== undefined) {
    data.rom_crc = patch.romCrc?.trim()?.toLowerCase() || null;
  }
  if (patch.romSha1 !== undefined) {
    data.rom_sha1 = patch.romSha1?.trim()?.toLowerCase() || null;
  }
  if (patch.romFilename !== undefined) {
    data.rom_filename = patch.romFilename?.trim()?.slice(0, 256) || null;
  }
  if (patch.consoleSystem !== undefined) {
    data.console_system = patch.consoleSystem?.trim() || null;
  }
  if (patch.maxPlayers !== undefined) data.max_players = patch.maxPlayers;
  if (patch.isActive !== undefined) data.is_active = patch.isActive;

  const doc = await clients.databases.updateDocument(
    clients.databaseId,
    APPWRITE_COLLECTIONS.game_sessions,
    sessionId,
    data,
  );
  return mapSession(doc);
}

/** Full session read (includes netplay_password for invitee/host join). */
export async function getGameSession(
  clients: AppwriteClients,
  sessionId: string,
): Promise<GameSession | null> {
  try {
    const doc = await clients.databases.getDocument(
      clients.databaseId,
      APPWRITE_COLLECTIONS.game_sessions,
      sessionId,
    );
    return mapSession(doc);
  } catch {
    return null;
  }
}

export async function endGameSession(
  clients: AppwriteClients,
  sessionId: string,
): Promise<GameSession> {
  const doc = await clients.databases.updateDocument(
    clients.databaseId,
    APPWRITE_COLLECTIONS.game_sessions,
    sessionId,
    { is_active: false },
  );
  return mapSession(doc);
}

export type SendSessionInviteInput = {
  hostId: string;
  inviteeId: string;
  sessionId: string;
  body?: string;
};

/**
 * Create a `session_invites` row + companion inbox `messages` row so the
 * guest sees Accept/Decline in the desktop bell / Friends notifications.
 */
export async function sendSessionInvite(
  clients: AppwriteClients,
  input: SendSessionInviteInput,
): Promise<{ invite: SessionInvite; message: Message }> {
  if (input.hostId === input.inviteeId) {
    throw new Error("You cannot invite yourself.");
  }
  const session = await getGameSession(clients, input.sessionId);
  if (!session || !session.is_active) {
    throw new Error("That session is no longer active.");
  }
  if (session.host_id !== input.hostId) {
    throw new Error("Only the host can invite friends to this session.");
  }

  const body =
    (input.body?.trim() ||
      `Join me in ${session.title || "a co-op session"}!`).slice(0, 512);

  // Cancel prior pending invites from this host→invitee for the same session.
  try {
    const prior = await clients.databases.listDocuments(
      clients.databaseId,
      APPWRITE_COLLECTIONS.session_invites,
      [
        Query.equal("session_id", input.sessionId),
        Query.equal("invitee_id", input.inviteeId),
        Query.equal("status", "pending"),
        Query.limit(10),
      ],
    );
    await Promise.all(
      prior.documents.map((doc) =>
        clients.databases
          .updateDocument(
            clients.databaseId,
            APPWRITE_COLLECTIONS.session_invites,
            doc.$id,
            { status: "cancelled" },
          )
          .catch(() => null),
      ),
    );
  } catch {
    // Collection may be mid-migrate — continue with create.
  }

  const partyPerms = dualPartyPermissions(input.hostId, input.inviteeId);

  let invite: SessionInvite;
  let message: Message;
  try {
    const inviteDoc = await clients.databases.createDocument(
      clients.databaseId,
      APPWRITE_COLLECTIONS.session_invites,
      ID.unique(),
      {
        session_id: input.sessionId,
        host_id: input.hostId,
        invitee_id: input.inviteeId,
        status: "pending",
        body,
      },
      partyPerms,
    );
    invite = mapSessionInvite(inviteDoc);

    const messageDoc = await clients.databases.createDocument(
      clients.databaseId,
      APPWRITE_COLLECTIONS.messages,
      ID.unique(),
      {
        sender_id: input.hostId,
        receiver_id: input.inviteeId,
        session_id: input.sessionId,
        session_invite_id: invite.id,
        body,
      },
      partyPerms,
    );
    message = mapMessage(messageDoc);
  } catch (err) {
    socialThrow(err, "Could not send session invite.");
  }

  try {
    await clients.databases.updateDocument(
      clients.databaseId,
      APPWRITE_COLLECTIONS.session_invites,
      invite.id,
      { message_id: message.id },
    );
    invite.message_id = message.id;
  } catch {
    // Non-fatal — inbox still has session_invite_id.
  }

  return { invite, message };
}

export async function listPendingSessionInvites(
  clients: AppwriteClients,
  inviteeId: string,
  limit = 25,
): Promise<SessionInvite[]> {
  try {
    const list = await clients.databases.listDocuments(
      clients.databaseId,
      APPWRITE_COLLECTIONS.session_invites,
      [
        Query.equal("invitee_id", inviteeId),
        Query.equal("status", "pending"),
        Query.orderDesc("$createdAt"),
        Query.limit(limit),
      ],
    );
    return list.documents.map(mapSessionInvite);
  } catch {
    return [];
  }
}

export async function getSessionInvite(
  clients: AppwriteClients,
  inviteId: string,
): Promise<SessionInvite | null> {
  try {
    const doc = await clients.databases.getDocument(
      clients.databaseId,
      APPWRITE_COLLECTIONS.session_invites,
      inviteId,
    );
    return mapSessionInvite(doc);
  } catch {
    return null;
  }
}

export type AcceptSessionInviteResult = {
  invite: SessionInvite;
  session: GameSession;
};

/**
 * Invitee Accept — marks invite accepted and returns full join payload
 * (including password). Does not spawn RetroArch; desktop owns that.
 */
export async function acceptSessionInvite(
  clients: AppwriteClients,
  inviteId: string,
  inviteeId: string,
): Promise<AcceptSessionInviteResult> {
  const invite = await getSessionInvite(clients, inviteId);
  if (!invite) throw new Error("Invite not found.");
  if (invite.invitee_id !== inviteeId) {
    throw new Error("This invite is not for your account.");
  }
  if (invite.status !== "pending") {
    throw new Error(`Invite is already ${invite.status}.`);
  }

  const session = await getGameSession(clients, invite.session_id);
  if (!session || !session.is_active) {
    await clients.databases
      .updateDocument(
        clients.databaseId,
        APPWRITE_COLLECTIONS.session_invites,
        inviteId,
        { status: "expired" },
      )
      .catch(() => null);
    throw new Error("That session has ended. Ask your friend to host again.");
  }

  // Soft capacity check — host is always seat 1.
  if (session.max_players < 2) {
    throw new Error("This session has no open seats.");
  }

  try {
    const doc = await clients.databases.updateDocument(
      clients.databaseId,
      APPWRITE_COLLECTIONS.session_invites,
      inviteId,
      { status: "accepted" },
    );
    return { invite: mapSessionInvite(doc), session };
  } catch (err) {
    socialThrow(err, "Could not accept session invite.");
  }
}

/** Invitee Decline — does not block friendship. */
export async function declineSessionInvite(
  clients: AppwriteClients,
  inviteId: string,
  inviteeId: string,
): Promise<SessionInvite> {
  const invite = await getSessionInvite(clients, inviteId);
  if (!invite) throw new Error("Invite not found.");
  if (invite.invitee_id !== inviteeId) {
    throw new Error("This invite is not for your account.");
  }
  if (invite.status !== "pending") {
    throw new Error(`Invite is already ${invite.status}.`);
  }
  try {
    const doc = await clients.databases.updateDocument(
      clients.databaseId,
      APPWRITE_COLLECTIONS.session_invites,
      inviteId,
      { status: "declined" },
    );
    return mapSessionInvite(doc);
  } catch (err) {
    socialThrow(err, "Could not decline session invite.");
  }
}

/**
 * Read-only catalog lookup. Client users cannot write `games_library`
 * (API key only) — local ROM library stays on disk.
 */
export async function searchGamesLibrary(
  clients: AppwriteClients,
  title: string,
): Promise<GameLibraryEntry[]> {
  const q = title.trim();
  if (!q) return [];
  try {
    const list = await clients.databases.listDocuments(
      clients.databaseId,
      APPWRITE_COLLECTIONS.games_library,
      [Query.search("title", q), Query.limit(10)],
    );
    return list.documents.map(mapGame);
  } catch {
    // Search index may be missing — fall back to empty.
    return [];
  }
}

export async function listGamesLibrary(
  clients: AppwriteClients,
  limit = 50,
): Promise<GameLibraryEntry[]> {
  try {
    const list = await clients.databases.listDocuments(
      clients.databaseId,
      APPWRITE_COLLECTIONS.games_library,
      [Query.limit(limit), Query.orderAsc("title")],
    );
    return list.documents.map(mapGame);
  } catch {
    return [];
  }
}

/** Fetch catalog rows by document id (chunked `Query.equal`). */
export async function listGamesLibraryByIds(
  clients: AppwriteClients,
  ids: string[],
): Promise<GameLibraryEntry[]> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return [];
  const out: GameLibraryEntry[] = [];
  for (let i = 0; i < unique.length; i += 25) {
    const chunk = unique.slice(i, i + 25);
    try {
      const list = await clients.databases.listDocuments(
        clients.databaseId,
        APPWRITE_COLLECTIONS.games_library,
        [Query.equal("$id", chunk), Query.limit(chunk.length)],
      );
      out.push(...list.documents.map(mapGame));
    } catch {
      // Missing collection / perms — skip chunk.
    }
  }
  return out;
}

export type UpsertUserGameInput = {
  userId: string;
  /** `games_library` document id, or `loc_<localId>` for BYO ROMs. */
  gameId: string;
  raGameId?: number | null;
  favorite?: boolean;
  lastPlayedAt?: string | null;
  /** Seconds to add to cumulative `play_seconds`. */
  playSecondsAdd?: number;
  /** Denormalized display fields for web shelf when catalog is missing. */
  title?: string | null;
  consoleSystem?: string | null;
  coverArtUrl?: string | null;
  bannerArtUrl?: string | null;
  customCoverOverride?: boolean | null;
  developer?: string | null;
  publisher?: string | null;
  genre?: string | null;
  year?: string | null;
  description?: string | null;
  screenshotUrls?: string[] | null;
};

async function findUserGameDoc(
  clients: AppwriteClients,
  userId: string,
  gameId: string,
): Promise<Models.Document | null> {
  try {
    const list = await clients.databases.listDocuments(
      clients.databaseId,
      APPWRITE_COLLECTIONS.user_games,
      [
        Query.equal("user_id", userId),
        Query.equal("game_id", gameId),
        Query.limit(1),
      ],
    );
    return list.documents[0] ?? null;
  } catch {
    return null;
  }
}

/**
 * Create or patch a `user_games` row. Desktop syncs favorites + last played here.
 * Best-effort: callers should catch / ignore when Cloud is down.
 */
export async function upsertUserGame(
  clients: AppwriteClients,
  input: UpsertUserGameInput,
): Promise<UserGame> {
  const userId = input.userId.trim();
  const gameId = input.gameId.trim();
  if (!userId || !gameId) {
    throw new Error("userId and gameId are required.");
  }

  const existing = await findUserGameDoc(clients, userId, gameId);
  const patch: Record<string, unknown> = {};
  if (input.favorite !== undefined) patch.favorite = Boolean(input.favorite);
  if (input.lastPlayedAt !== undefined) {
    patch.last_played_at = input.lastPlayedAt;
  }
  if (input.raGameId !== undefined && input.raGameId !== null) {
    patch.ra_game_id = input.raGameId;
  }
  if (input.title !== undefined && input.title !== null) {
    patch.title = String(input.title).slice(0, 256);
  }
  if (input.consoleSystem !== undefined && input.consoleSystem !== null) {
    patch.console_system = String(input.consoleSystem).slice(0, 64);
  }
  if (input.coverArtUrl !== undefined && input.coverArtUrl !== null) {
    const cover = httpsArtUrl(input.coverArtUrl);
    if (cover) patch.cover_art_url = cover;
  }
  if (input.bannerArtUrl !== undefined && input.bannerArtUrl !== null) {
    const banner = httpsArtUrl(input.bannerArtUrl);
    if (banner) patch.banner_art_url = banner;
  }
  if (input.customCoverOverride !== undefined) {
    patch.custom_cover_override = Boolean(input.customCoverOverride);
  }
  if (input.developer !== undefined && input.developer !== null) {
    patch.developer = String(input.developer).slice(0, 128);
  }
  if (input.publisher !== undefined && input.publisher !== null) {
    patch.publisher = String(input.publisher).slice(0, 128);
  }
  if (input.genre !== undefined && input.genre !== null) {
    patch.genre = String(input.genre).slice(0, 128);
  }
  if (input.year !== undefined && input.year !== null) {
    patch.year = String(input.year).slice(0, 16);
  }
  if (input.description !== undefined && input.description !== null) {
    patch.description = String(input.description).slice(0, 4096);
  }
  if (input.screenshotUrls !== undefined && input.screenshotUrls !== null) {
    patch.screenshot_urls = normalizeMediaUrls(input.screenshotUrls, 8);
  }
  if (
    typeof input.playSecondsAdd === "number" &&
    Number.isFinite(input.playSecondsAdd) &&
    input.playSecondsAdd > 0
  ) {
    const prev =
      existing && typeof (existing as UserGameDoc).play_seconds === "number"
        ? Math.max(0, Math.floor((existing as UserGameDoc).play_seconds!))
        : 0;
    patch.play_seconds = prev + Math.floor(input.playSecondsAdd);
  }

  if (existing) {
    if (Object.keys(patch).length === 0) return mapUserGame(existing);
    try {
      const doc = await clients.databases.updateDocument(
        clients.databaseId,
        APPWRITE_COLLECTIONS.user_games,
        existing.$id,
        patch,
      );
      return mapUserGame(doc);
    } catch {
      // Cloud may lack denormalized attrs yet — retry without them.
      const slim = { ...patch };
      delete slim.title;
      delete slim.console_system;
      delete slim.cover_art_url;
      delete slim.banner_art_url;
      delete slim.custom_cover_override;
      delete slim.developer;
      delete slim.publisher;
      delete slim.genre;
      delete slim.year;
      delete slim.description;
      delete slim.screenshot_urls;
      if (Object.keys(slim).length === 0) return mapUserGame(existing);
      const doc = await clients.databases.updateDocument(
        clients.databaseId,
        APPWRITE_COLLECTIONS.user_games,
        existing.$id,
        slim,
      );
      return mapUserGame(doc);
    }
  }

  const createPayload: Record<string, unknown> = {
    user_id: userId,
    game_id: gameId,
    favorite: Boolean(input.favorite ?? false),
    play_seconds:
      typeof input.playSecondsAdd === "number" &&
      Number.isFinite(input.playSecondsAdd) &&
      input.playSecondsAdd > 0
        ? Math.floor(input.playSecondsAdd)
        : 0,
  };
  if (input.lastPlayedAt) {
    createPayload.last_played_at = input.lastPlayedAt;
  }
  if (typeof input.raGameId === "number") {
    createPayload.ra_game_id = input.raGameId;
  }
  if (input.title) createPayload.title = String(input.title).slice(0, 256);
  if (input.consoleSystem) {
    createPayload.console_system = String(input.consoleSystem).slice(0, 64);
  }
  if (input.coverArtUrl) {
    const cover = httpsArtUrl(input.coverArtUrl);
    if (cover) createPayload.cover_art_url = cover;
  }
  if (input.bannerArtUrl) {
    const banner = httpsArtUrl(input.bannerArtUrl);
    if (banner) createPayload.banner_art_url = banner;
  }
  if (input.customCoverOverride !== undefined) {
    createPayload.custom_cover_override = Boolean(input.customCoverOverride);
  }
  if (input.developer) {
    createPayload.developer = String(input.developer).slice(0, 128);
  }
  if (input.publisher) {
    createPayload.publisher = String(input.publisher).slice(0, 128);
  }
  if (input.genre) createPayload.genre = String(input.genre).slice(0, 128);
  if (input.year) createPayload.year = String(input.year).slice(0, 16);
  if (input.description) {
    createPayload.description = String(input.description).slice(0, 4096);
  }
  if (input.screenshotUrls?.length) {
    createPayload.screenshot_urls = normalizeMediaUrls(
      input.screenshotUrls,
      8,
    );
  }

  try {
    const doc = await clients.databases.createDocument(
      clients.databaseId,
      APPWRITE_COLLECTIONS.user_games,
      ID.unique(),
      createPayload,
    );
    return mapUserGame(doc);
  } catch {
    const slim = { ...createPayload };
    delete slim.title;
    delete slim.console_system;
    delete slim.cover_art_url;
    delete slim.banner_art_url;
    delete slim.custom_cover_override;
    delete slim.developer;
    delete slim.publisher;
    delete slim.genre;
    delete slim.year;
    delete slim.description;
    delete slim.screenshot_urls;
    const doc = await clients.databases.createDocument(
      clients.databaseId,
      APPWRITE_COLLECTIONS.user_games,
      ID.unique(),
      slim,
    );
    return mapUserGame(doc);
  }
}

/** All `user_games` rows for a player (favorites + recents). */
export async function listUserGames(
  clients: AppwriteClients,
  userId: string,
  limit = 100,
): Promise<UserGame[]> {
  const id = userId.trim();
  if (!id) return [];
  try {
    const list = await clients.databases.listDocuments(
      clients.databaseId,
      APPWRITE_COLLECTIONS.user_games,
      [Query.equal("user_id", id), Query.limit(Math.min(100, Math.max(1, limit)))],
    );
    return list.documents.map(mapUserGame);
  } catch {
    return [];
  }
}

const SHELF_TTL_MS = 90_000;
const shelfMem = new Map<
  string,
  { at: number; limit: number; data: UserGameShelfItem[]; inflight?: Promise<UserGameShelfItem[]> }
>();

/**
 * Favorites first (most recently updated), then recent plays by `last_played_at`.
 * Joins `games_library` when present; otherwise uses denormalized title/cover
 * scraped on desktop (local-only ROMs). 90s memory TTL per user+limit cuts
 * remount / peer-profile spam against user_games + games_library.
 */
export async function listUserGameShelf(
  clients: AppwriteClients,
  userId: string,
  limit = 24,
): Promise<UserGameShelfItem[]> {
  const key = `${userId}:${limit}`;
  const hit = shelfMem.get(key);
  if (hit && !hit.inflight && Date.now() - hit.at < SHELF_TTL_MS) {
    return hit.data;
  }
  if (hit?.inflight) return hit.inflight;

  const request = (async (): Promise<UserGameShelfItem[]> => {
  // Cap underlying user_games list to shelf need (was always 100).
  const rows = await listUserGames(clients, userId, Math.min(100, Math.max(limit * 3, limit)));
  if (rows.length === 0) return [];

  const favorites = rows
    .filter((r) => r.favorite && r.game_id)
    .sort((a, b) => (b.updated_at ?? "").localeCompare(a.updated_at ?? ""));
  const recent = rows
    .filter((r) => r.last_played_at && r.game_id)
    .sort((a, b) =>
      (b.last_played_at ?? "").localeCompare(a.last_played_at ?? ""),
    );

  const ordered: UserGame[] = [];
  const seen = new Set<string>();
  for (const row of [...favorites, ...recent]) {
    if (seen.has(row.game_id)) continue;
    seen.add(row.game_id);
    ordered.push(row);
    if (ordered.length >= limit) break;
  }
  if (ordered.length === 0) return [];

  const catalogIds = ordered
    .map((r) => r.game_id)
    .filter((id) => !id.startsWith("loc_"));
  const catalog = await listGamesLibraryByIds(clients, catalogIds);
  const byId = new Map(catalog.map((g) => [g.id, g]));
  const shelf: UserGameShelfItem[] = [];
  for (const row of ordered) {
    const game = byId.get(row.game_id);
    const title = game?.title || row.title;
    if (!title) continue;
    shelf.push({
      id: row.game_id,
      title,
      console_system: game?.console_system || row.console_system || "",
      cover_art_url: httpsArtUrl(
        game?.cover_art_url || row.cover_art_url || null,
      ),
      ra_game_id: game?.ra_game_id ?? row.ra_game_id ?? null,
      banner_art_url: httpsArtUrl(row.banner_art_url),
      favorite: row.favorite,
      last_played_at: row.last_played_at,
      play_seconds: row.play_seconds,
    });
  }
  return shelf;
  })();

  shelfMem.set(key, {
    at: hit?.at ?? 0,
    limit,
    data: hit?.data ?? [],
    inflight: request,
  });
  try {
    const data = await request;
    shelfMem.set(key, { at: Date.now(), limit, data });
    return data;
  } catch (err) {
    const cur = shelfMem.get(key);
    if (cur?.inflight === request) {
      if (cur.data.length) {
        shelfMem.set(key, { at: cur.at, limit, data: cur.data });
      } else {
        shelfMem.delete(key);
      }
    }
    throw err;
  }
}
