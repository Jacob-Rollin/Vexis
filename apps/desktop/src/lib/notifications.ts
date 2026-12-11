/** Desktop notification inbox — local medals + remote social signals. */

export type NotificationKind =
  | "friend_request"
  | "friendship"
  | "chat"
  | "invite"
  | "medal";

export type ShellNotification = {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  createdAt: string;
  /** Appwrite `friendships` doc id — set for `friend_request` Accept/Deny. */
  friendshipId?: string;
  /** Appwrite `session_invites` doc id — set for `invite` Accept/Decline. */
  sessionInviteId?: string;
  /** `game_sessions` id for invite / deep-link join. */
  sessionId?: string;
  /** Chat sender (incoming DM) — show avatar + name in the inbox. */
  fromUserId?: string;
  fromName?: string;
  fromAvatarUrl?: string | null;
  /** Catalog medal id — set for `medal` unlock rows (icon lookup). */
  medalId?: string;
  /** Catalog `icon_name` — survives when medalById misses (RA / bounty). */
  iconName?: string;
  /** RA badge art URL (or BadgeName) for MedalBadge imageSrc. */
  badgeUrl?: string | null;
};

const SEEN_KEY = (userId: string) => `vexis.notifications.seen.${userId}`;
const LOCAL_KEY = (userId: string) => `vexis.notifications.local.${userId}`;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore
  }
}

export function listLocalNotifications(userId: string): ShellNotification[] {
  const list = readJson<ShellNotification[]>(LOCAL_KEY(userId), []);
  return Array.isArray(list) ? list : [];
}

/** Push a local notification (e.g. Medal unlock). Newest first, capped. */
export function pushLocalNotification(
  userId: string,
  item: Omit<ShellNotification, "createdAt"> & { createdAt?: string },
): void {
  const next: ShellNotification = {
    ...item,
    createdAt: item.createdAt ?? new Date().toISOString(),
  };
  const prev = listLocalNotifications(userId).filter((n) => n.id !== next.id);
  writeJson(LOCAL_KEY(userId), [next, ...prev].slice(0, 40));
}

/** Notify the local inbox that two users are now friends (after Accept). */
export function notifyFriendshipAccepted(
  userId: string,
  peerName: string,
  friendshipId: string,
  peerUserId?: string | null,
): void {
  pushLocalNotification(userId, {
    id: `friendship-${friendshipId}`,
    kind: "friendship",
    title: "New friend",
    body: `You and ${peerName} are now friends`,
    friendshipId,
    fromUserId: peerUserId || undefined,
    fromName: peerName,
  });
  window.dispatchEvent(new Event("vexis:notifications"));
}

/**
 * Resolve catalog medal id from a notification — prefers explicit `medalId`,
 * then parses `medal-${id}-${timestamp}` ids written by MedalRuntime.
 */
export function medalIdFromNotification(
  item: Pick<ShellNotification, "kind" | "id" | "medalId">,
): string | null {
  if (item.medalId) return item.medalId;
  if (item.kind !== "medal") return null;
  if (!item.id.startsWith("medal-")) return null;
  const rest = item.id.slice("medal-".length);
  const lastDash = rest.lastIndexOf("-");
  if (lastDash <= 0) return null;
  const maybeTs = rest.slice(lastDash + 1);
  if (!/^\d+$/.test(maybeTs)) return null;
  return rest.slice(0, lastDash);
}

export function getSeenNotificationIds(userId: string): Set<string> {
  const list = readJson<string[]>(SEEN_KEY(userId), []);
  return new Set(Array.isArray(list) ? list : []);
}

export function markNotificationsSeen(
  userId: string,
  ids: string[],
): void {
  const seen = getSeenNotificationIds(userId);
  for (const id of ids) seen.add(id);
  writeJson(SEEN_KEY(userId), [...seen]);
}

export function countUnread(
  items: ShellNotification[],
  userId: string,
): number {
  const seen = getSeenNotificationIds(userId);
  return items.reduce((n, item) => (seen.has(item.id) ? n : n + 1), 0);
}

/** Wipe local (medal / friendship) inbox rows. Remote pending rebuilds on refresh. */
export function clearLocalNotifications(userId: string): void {
  writeJson(LOCAL_KEY(userId), []);
}

const DISMISSED_KEY = (userId: string) =>
  `[REDACTED].notifications.dismissed.${userId}`;

export function getDismissedNotificationIds(userId: string): Set<string> {
  const list = readJson<string[]>(DISMISSED_KEY(userId), []);
  return new Set(Array.isArray(list) ? list : []);
}

/** Hide inbox rows after Clear All (keeps friend_request / invite actionable). */
export function dismissNotifications(userId: string, ids: string[]): void {
  const dismissed = getDismissedNotificationIds(userId);
  for (const id of ids) dismissed.add(id);
  writeJson(DISMISSED_KEY(userId), [...dismissed].slice(0, 200));
}

export function filterDismissedNotifications(
  items: ShellNotification[],
  userId: string,
): ShellNotification[] {
  const dismissed = getDismissedNotificationIds(userId);
  if (dismissed.size === 0) return items;
  return items.filter((item) => {
    if (item.kind === "friend_request" || item.kind === "invite") return true;
    return !dismissed.has(item.id);
  });
}
