import { useCallback, useEffect, useState } from "react";
import {
  listFriends,
  listInboxMessages,
  type AuthSession,
} from "@retro-gaming/shared";
import { getAppwrite } from "../lib/appwrite";
import {
  countUnread,
  listLocalNotifications,
  markNotificationsSeen,
  type ShellNotification,
} from "../lib/notifications";

const POLL_MS = 30_000;

type Options = {
  session: AuthSession;
  enabled?: boolean;
};

function mergeUnique(items: ShellNotification[]): ShellNotification[] {
  const map = new Map<string, ShellNotification>();
  for (const item of items) {
    if (!map.has(item.id)) map.set(item.id, item);
  }
  return [...map.values()].sort((a, b) =>
    (b.createdAt || "").localeCompare(a.createdAt || ""),
  );
}

/** Pending friend requests always count toward the gold bell. */
function countBellUnread(
  items: ShellNotification[],
  userId: string,
): number {
  const pendingFriends = items.filter((i) => i.kind === "friend_request").length;
  const others = items.filter((i) => i.kind !== "friend_request");
  return pendingFriends + countUnread(others, userId);
}

/**
 * Aggregate unread shell notifications: pending friend requests, chats,
 * session invites, and local Medal unlocks.
 */
export function useNotifications({ session, enabled = true }: Options) {
  const userId = session.user.$id;
  const [items, setItems] = useState<ShellNotification[]>([]);
  const [unread, setUnread] = useState(0);

  const refresh = useCallback(async () => {
    const local = listLocalNotifications(userId);
    const clients = getAppwrite();
    const remote: ShellNotification[] = [];

    if (clients) {
      try {
        const friends = await listFriends(clients, userId);
        for (const row of friends) {
          if (
            row.friendship.status === "pending" &&
            row.friendship.addressee_id === userId
          ) {
            const name =
              row.peer?.display_name ||
              row.peer?.username ||
              "Someone";
            remote.push({
              id: `friend-${row.friendship.id}`,
              kind: "friend_request",
              title: "Friend request",
              body: `${name} wants to be friends`,
              createdAt:
                row.friendship.created_at ?? new Date().toISOString(),
              friendshipId: row.friendship.id,
            });
          }
        }
      } catch {
        // Social is best-effort offline.
      }

      try {
        const inbox = await listInboxMessages(clients, userId, 25);
        for (const msg of inbox) {
          if (msg.session_invite_id) {
            remote.push({
              id: `invite-${msg.id}`,
              kind: "invite",
              title: "Session invite",
              body: msg.body.slice(0, 120) || "You're invited to play",
              createdAt: msg.created_at ?? new Date().toISOString(),
            });
          } else {
            remote.push({
              id: `chat-${msg.id}`,
              kind: "chat",
              title: "Chat message",
              body: msg.body.slice(0, 120),
              createdAt: msg.created_at ?? new Date().toISOString(),
            });
          }
        }
      } catch {
        // Messages collection may be unavailable.
      }
    }

    const next = mergeUnique([...local, ...remote]);
    setItems(next);
    setUnread(countBellUnread(next, userId));
  }, [userId]);

  useEffect(() => {
    if (!enabled) return;
    void refresh();
    const id = window.setInterval(() => void refresh(), POLL_MS);
    const onFocus = () => void refresh();
    const onLocal = () => void refresh();
    window.addEventListener("focus", onFocus);
    window.addEventListener("vexis:notifications", onLocal);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("vexis:notifications", onLocal);
    };
  }, [enabled, refresh]);

  const markAllSeen = useCallback(() => {
    // Friend requests stay on the gold bell until Accept / Deny.
    const seenIds = items
      .filter((i) => i.kind !== "friend_request")
      .map((i) => i.id);
    markNotificationsSeen(userId, seenIds);
    setUnread(countBellUnread(items, userId));
  }, [items, userId]);

  return { items, unread, refresh, markAllSeen };
}
