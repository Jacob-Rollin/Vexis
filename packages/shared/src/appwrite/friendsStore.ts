import type { Models } from "appwrite";
import type { Friendship, Profile, ProfileStatus } from "../types";

/** Mirrors social.FriendRow — kept local to avoid a circular import. */
export type FriendRow = {
  friendship: Friendship;
  peer: Profile | null;
  peerUserId: string;
};

/**
 * In-memory friends graph cache shared across rail / chat / notifications /
 * overlay. Presence Realtime patches peer profiles without re-listing
 * friendships (the previous 2× listDocuments + profile batch per event).
 *
 * Multi-key map: peer profile pages must not evict the signed-in user's graph
 * (single-slot thrash previously forced rail/overlay soft re-lists).
 */

export type FriendsSnapshot = {
  userId: string;
  rows: FriendRow[];
  loadedAt: number;
};

type Listener = (snap: FriendsSnapshot | null) => void;

/** Soft TTL — friendship edges rarely change; presence patches keep peers fresh. */
export const FRIENDS_CACHE_TTL_MS = 600_000;

const cacheByUser = new Map<string, FriendsSnapshot>();
const inflightByUser = new Map<string, Promise<FriendRow[]>>();
const listeners = new Set<Listener>();

/** Prefer the most recently written snap for subscribeFriendsCache consumers. */
let lastWritten: FriendsSnapshot | null = null;

function emit(snap: FriendsSnapshot | null = lastWritten): void {
  for (const fn of listeners) {
    try {
      fn(snap);
    } catch {
      // listener errors must not break the store
    }
  }
}

export function getFriendsSnapshot(): FriendsSnapshot | null {
  return lastWritten;
}

export function getCachedFriends(userId: string): FriendRow[] | null {
  const snap = cacheByUser.get(userId);
  return snap ? snap.rows : null;
}

export function friendsCacheFresh(
  userId: string,
  ttlMs: number = FRIENDS_CACHE_TTL_MS,
): boolean {
  const snap = cacheByUser.get(userId);
  if (!snap) return false;
  return Date.now() - snap.loadedAt < ttlMs;
}

export function subscribeFriendsCache(listener: Listener): () => void {
  listeners.add(listener);
  listener(lastWritten);
  return () => {
    listeners.delete(listener);
  };
}

export function setFriendsCache(userId: string, rows: FriendRow[]): FriendRow[] {
  const snap: FriendsSnapshot = { userId, rows, loadedAt: Date.now() };
  cacheByUser.set(userId, snap);
  lastWritten = snap;
  emit(snap);
  return rows;
}

export function invalidateFriendsCache(userId?: string): void {
  if (!userId) {
    if (cacheByUser.size === 0) return;
    cacheByUser.clear();
    lastWritten = null;
    emit(null);
    return;
  }
  if (!cacheByUser.has(userId)) return;
  cacheByUser.delete(userId);
  if (lastWritten?.userId === userId) {
    lastWritten = cacheByUser.values().next().value ?? null;
  }
  emit(lastWritten);
}

export function getFriendsInflight(
  userId: string,
): Promise<FriendRow[]> | null {
  return inflightByUser.get(userId) ?? null;
}

export function setFriendsInflight(
  userId: string,
  promise: Promise<FriendRow[]> | null,
): void {
  if (!promise) {
    inflightByUser.delete(userId);
    return;
  }
  inflightByUser.set(userId, promise);
}

/**
 * Apply a profiles Realtime document to every cached graph that includes the
 * peer. Returns the patched rows for the first matching snap (rail/chat UI);
 * null when no cache held that peer (caller should soft-refresh only if needed).
 */
export function patchFriendsCacheFromProfileDoc(
  doc: Models.Document | null | undefined,
): FriendRow[] | null {
  if (!doc || !doc.$id || cacheByUser.size === 0) return null;

  const d = doc as Models.Document & {
    user_id?: string;
    username?: string;
    display_name?: string | null;
    avatar_url?: string | null;
    status?: ProfileStatus;
    current_game_title?: string | null;
    current_console?: string | null;
    vx_score?: number | null;
    sync_level?: number | null;
    avatar_frame?: string | null;
    $updatedAt?: string;
  };

  const docId = String(d.$id);
  const userId = String(d.user_id ?? d.$id);
  let firstHit: FriendRow[] | null = null;

  for (const [ownerId, snap] of cacheByUser) {
    let hit = false;
    const rows = snap.rows.map((row) => {
      const peer = row.peer;
      const matches =
        row.peerUserId === docId ||
        row.peerUserId === userId ||
        peer?.id === docId ||
        peer?.user_id === userId ||
        peer?.id === userId;
      if (!matches) return row;
      hit = true;

      const nextPeer: Profile = {
        id: peer?.id ?? docId,
        user_id: userId,
        username:
          typeof d.username === "string" ? d.username : (peer?.username ?? ""),
        display_name:
          d.display_name !== undefined
            ? d.display_name
            : (peer?.display_name ?? null),
        avatar_url:
          d.avatar_url !== undefined
            ? d.avatar_url && String(d.avatar_url).trim()
              ? String(d.avatar_url).trim()
              : null
            : (peer?.avatar_url ?? null),
        bio: peer?.bio ?? null,
        status: d.status ?? peer?.status ?? "offline",
        current_game_title:
          d.current_game_title !== undefined
            ? d.current_game_title
            : (peer?.current_game_title ?? null),
        current_console:
          d.current_console !== undefined
            ? d.current_console
            : (peer?.current_console ?? null),
        ra_username: peer?.ra_username ?? null,
        is_pro: peer?.is_pro ?? false,
        vx_score:
          d.vx_score !== undefined && d.vx_score !== null
            ? Number(d.vx_score)
            : (peer?.vx_score ?? 0),
        sync_level:
          d.sync_level !== undefined && d.sync_level !== null
            ? Math.max(1, Number(d.sync_level))
            : (peer?.sync_level ?? 1),
        pinned_medals: peer?.pinned_medals ?? [],
        banner_theme: peer?.banner_theme ?? "indigo-horizon",
        favorite_system: peer?.favorite_system ?? null,
        is_founder: peer?.is_founder ?? false,
        avatar_frame:
          d.avatar_frame !== undefined
            ? d.avatar_frame && String(d.avatar_frame).trim()
              ? String(d.avatar_frame).trim()
              : null
            : (peer?.avatar_frame ?? null),
        play_streak_days: peer?.play_streak_days ?? 0,
        last_active_date: peer?.last_active_date ?? null,
        signature_game_title: peer?.signature_game_title ?? null,
        signature_game_cover: peer?.signature_game_cover ?? null,
        created_at: peer?.created_at,
        updated_at: d.$updatedAt ?? peer?.updated_at,
      };

      return { ...row, peer: nextPeer };
    });

    if (!hit) continue;
    const nextSnap: FriendsSnapshot = {
      ...snap,
      rows,
      loadedAt: snap.loadedAt,
    };
    cacheByUser.set(ownerId, nextSnap);
    if (lastWritten?.userId === ownerId) lastWritten = nextSnap;
    if (!firstHit) firstHit = rows;
  }

  if (!firstHit) return null;
  emit(lastWritten);
  return firstHit;
}
