const SEEN_INBOX_KEY = (userId: string) => `vexis.web.inbox.seen.${userId}`;

export function readSeenInboxIds(userId: string): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(SEEN_INBOX_KEY(userId));
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return new Set(
      Array.isArray(list) ? list.filter((id) => typeof id === "string") : [],
    );
  } catch {
    return new Set();
  }
}

export function writeSeenInboxIds(
  userId: string,
  ids: Iterable<string>,
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      SEEN_INBOX_KEY(userId),
      JSON.stringify([...ids]),
    );
  } catch {
    /* ignore quota */
  }
}

/** Mark current inbox DMs as seen (call when opening /messages). */
export function markWebInboxSeen(userId: string, messageIds: string[]): void {
  const seen = readSeenInboxIds(userId);
  for (const id of messageIds) seen.add(id);
  writeSeenInboxIds(userId, seen);
}
