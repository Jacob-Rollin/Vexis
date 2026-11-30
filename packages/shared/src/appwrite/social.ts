import { ID, Query, type Models } from "appwrite";
import type { AppwriteClients } from "./client";
import { APPWRITE_COLLECTIONS } from "./constants";
import type {
  Friendship,
  FriendshipStatus,
  GameLibraryEntry,
  GameSession,
  JoinMethod,
  Message,
  Profile,
  ProfileStatus,
} from "../types";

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
};

type GameLibraryDoc = Models.Document & {
  title?: string;
  console_system?: string;
  cover_art_url?: string | null;
  ra_game_id?: number | null;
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
  return {
    id: d.$id,
    username: String(d.username ?? ""),
    display_name: d.display_name ?? null,
    avatar_url: d.avatar_url ?? null,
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

function mapSession(doc: Models.Document): GameSession {
  const d = doc as GameSessionDoc;
  return {
    id: d.$id,
    host_id: String(d.host_id ?? ""),
    game_id: d.game_id ?? null,
    title: String(d.title ?? ""),
    join_method: d.join_method ?? "webrtc_stream",
    is_active: Boolean(d.is_active),
    max_players: typeof d.max_players === "number" ? d.max_players : 2,
    created_at: d.$createdAt,
    updated_at: d.$updatedAt,
  };
}

function mapGame(doc: Models.Document): GameLibraryEntry {
  const d = doc as GameLibraryDoc;
  return {
    id: d.$id,
    title: String(d.title ?? ""),
    console_system: String(d.console_system ?? ""),
    cover_art_url: d.cover_art_url ?? null,
    ra_game_id: typeof d.ra_game_id === "number" ? d.ra_game_id : null,
    created_at: d.$createdAt,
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
};

/** Patch owner profile fields (presence, avatar URL, display name, RA username). */
export async function updateProfile(
  clients: AppwriteClients,
  profileId: string,
  patch: ProfilePatch,
): Promise<Profile> {
  const doc = await clients.databases.updateDocument(
    clients.databaseId,
    APPWRITE_COLLECTIONS.profiles,
    profileId,
    patch,
  );
  return mapProfile(doc);
}

export async function listProfilesByIds(
  clients: AppwriteClients,
  userIds: string[],
): Promise<Profile[]> {
  const unique = [...new Set(userIds.filter(Boolean))];
  if (unique.length === 0) return [];

  const results: Profile[] = [];
  // Appwrite equal() accepts arrays; chunk to stay under query limits.
  for (let i = 0; i < unique.length; i += 25) {
    const chunk = unique.slice(i, i + 25);
    const list = await clients.databases.listDocuments(
      clients.databaseId,
      APPWRITE_COLLECTIONS.profiles,
      [Query.equal("user_id", chunk), Query.limit(100)],
    );
    for (const doc of list.documents) {
      results.push(mapProfile(doc));
    }
  }
  return results;
}

export async function findProfileByUsername(
  clients: AppwriteClients,
  username: string,
): Promise<Profile | null> {
  const list = await clients.databases.listDocuments(
    clients.databaseId,
    APPWRITE_COLLECTIONS.profiles,
    [Query.equal("username", username.trim()), Query.limit(1)],
  );
  if (list.documents.length === 0) return null;
  return mapProfile(list.documents[0]!);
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
      [Query.search("username", q), Query.limit(limit)],
    );
    if (list.documents.length > 0) {
      return list.documents.map(mapProfile);
    }
  } catch {
    // Search index may be missing — try startsWith / scan below.
  }

  try {
    const list = await clients.databases.listDocuments(
      clients.databaseId,
      APPWRITE_COLLECTIONS.profiles,
      [Query.startsWith("username", q), Query.limit(limit)],
    );
    if (list.documents.length > 0) {
      return list.documents.map(mapProfile);
    }
  } catch {
    // Attribute index may be missing.
  }

  try {
    const list = await clients.databases.listDocuments(
      clients.databaseId,
      APPWRITE_COLLECTIONS.profiles,
      [Query.limit(50), Query.orderAsc("username")],
    );
    const lower = q.toLowerCase();
    return list.documents
      .map(mapProfile)
      .filter(
        (p) =>
          p.username.toLowerCase().includes(lower) ||
          (p.display_name ?? "").toLowerCase().includes(lower),
      )
      .slice(0, limit);
  } catch {
    return [];
  }
}

/** Top VX scores for the Medals hub leaderboard. */
export async function listVxLeaderboard(
  clients: AppwriteClients,
  limit = 20,
): Promise<Profile[]> {
  try {
    const list = await clients.databases.listDocuments(
      clients.databaseId,
      APPWRITE_COLLECTIONS.profiles,
      [Query.orderDesc("vx_score"), Query.limit(limit)],
    );
    return list.documents.map(mapProfile);
  } catch {
    return [];
  }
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
      const session = mapSession(doc);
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

/** Accepted + pending friendships for the current Auth user, with peer profiles. */
export async function listFriends(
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

  const friendships = [
    ...asRequester.documents.map(mapFriendship),
    ...asAddressee.documents.map(mapFriendship),
  ].filter((f) => f.status === "accepted" || f.status === "pending");

  const peerIds = friendships.map((f) =>
    f.requester_id === userId ? f.addressee_id : f.requester_id,
  );
  const peers = await listProfilesByIds(clients, peerIds);
  const byUserId = new Map(peers.map((p) => [p.id, p]));
  // profiles use user_id as document id in signup — also index by that.
  for (const p of peers) {
    byUserId.set(p.id, p);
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

  const doc = await clients.databases.createDocument(
    clients.databaseId,
    APPWRITE_COLLECTIONS.friendships,
    ID.unique(),
    {
      requester_id: requesterId,
      addressee_id: peer.id,
      status: "pending",
    },
  );
  return mapFriendship(doc);
}

export async function respondToFriendRequest(
  clients: AppwriteClients,
  friendshipId: string,
  status: Extract<FriendshipStatus, "accepted" | "blocked">,
): Promise<Friendship> {
  const doc = await clients.databases.updateDocument(
    clients.databaseId,
    APPWRITE_COLLECTIONS.friendships,
    friendshipId,
    { status },
  );
  return mapFriendship(doc);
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
  const doc = await clients.databases.createDocument(
    clients.databaseId,
    APPWRITE_COLLECTIONS.messages,
    ID.unique(),
    {
      sender_id: senderId,
      receiver_id: receiverId,
      body: trimmed.slice(0, 4096),
    },
  );
  return mapMessage(doc);
}

export type CreateGameSessionInput = {
  hostId: string;
  title: string;
  gameId?: string | null;
  joinMethod?: JoinMethod;
  maxPlayers?: number;
};

/** Record a local launch as an active lobby (closes any prior lobbies for host). */
export async function createGameSession(
  clients: AppwriteClients,
  input: CreateGameSessionInput,
): Promise<GameSession> {
  await deactivateActiveSessionsForHost(clients, input.hostId);
  const doc = await clients.databases.createDocument(
    clients.databaseId,
    APPWRITE_COLLECTIONS.game_sessions,
    ID.unique(),
    {
      host_id: input.hostId,
      game_id: input.gameId ?? null,
      title: input.title.slice(0, 128),
      join_method: input.joinMethod ?? "webrtc_stream",
      is_active: true,
      max_players: input.maxPlayers ?? 2,
    },
  );
  return mapSession(doc);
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
