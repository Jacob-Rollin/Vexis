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
 */

export type FriendsSnapshot = {
  userId: string;
  rows: FriendRow[];
  loadedAt: number;
};

type Listener = (snap: FriendsSnapshot | null) => void;

/** Soft TTL — friendship edges rarely change; presence patches keep peers fresh. */
export const FRIENDS_CACHE_TTL_MS = 60_000;

let snap: FriendsSnapshot | null = null;
let inflight: Promise<FriendRow[]> | null = null;
let inflightUserId: string | null = null;
const listeners = new Set<Listener>();

function emit(): void {
  for (const fn of listeners) {
    try {
      fn(snap);
    } catch {
      // listener errors must not break the store
    }
  }
}

export function getFriendsSnapshot(): FriendsSnapshot | null {
  return snap;
}

export function getCachedFriends(userId: string): FriendRow[] | null {
  if (!snap || snap.userId !== userId) return null;
  return snap.rows;
}

export function friendsCacheFresh(
  userId: string,
  ttlMs: number = FRIENDS_CACHE_TTL_MS,
): boolean {
  if (!snap || snap.userId !== userId) return false;
  return Date.now() - snap.loadedAt < ttlMs;
}

export function subscribeFriendsCache(listener: Listener): () => void {
  listeners.add(listener);
  listener(snap);
  return () => {
    listeners.delete(listener);
  };
}

export function setFriendsCache(userId: string, rows: FriendRow[]): FriendRow[] {
  snap = { userId, rows, loadedAt: Date.now() };
  emit();
  return rows;
}

export function invalidateFriendsCache(userId?: string): void {
  if (!snap) return;
  if (userId && snap.userId !== userId) return;
  snap = null;
  emit();
}

export function getFriendsInflight(
  userId: string,
): Promise<FriendRow[]> | null {
  if (inflight && inflightUserId === userId) return inflight;
  return null;
}

export function setFriendsInflight(
  userId: string,
  promise: Promise<FriendRow[]> | null,
): void {
  if (!promise) {
    inflight = null;
    inflightUserId = null;
    return;
  }
  inflight = promise;
  inflightUserId = userId;
}

/**
 * Apply a profiles Realtime document to the cached peer rows.
 * Returns the next rows when a peer was patched; null when cache miss /
 * empty payload (caller should soft-refresh).
 */
export function patchFriendsCacheFromProfileDoc(
  doc: Models.Document | null | undefined,
): FriendRow[] | null {
  if (!snap || !doc || !doc.$id) return null;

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

  if (!hit) return null;
  snap = { ...snap, rows, loadedAt: snap.loadedAt };
  emit();
  return rows;
}
