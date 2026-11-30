import { useCallback, useEffect, useState } from "react";
import {
  listFriends,
  listInboxMessages,
  listPendingSessionInvites,
  type AuthSession,
} from "@retro-gaming/shared";
import { getAppwrite } from "../lib/appwrite";
import {
  countUnread,
  listLocalNotifications,
  markNotificationsSeen,
  type ShellNotification,
} from "../lib/notifications";

/** Faster poll while invites/friends are actionable; Realtime is a follow-up. */
const POLL_MS = 8_000;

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

/** Pending friend requests + session invites always count toward the gold bell. */
function countBellUnread(
  items: ShellNotification[],
  userId: string,
): number {
  const actionable = items.filter(
    (i) => i.kind === "friend_request" || i.kind === "invite",
  ).length;
  const others = items.filter(
    (i) => i.kind !== "friend_request" && i.kind !== "invite",
  );
  return actionable + countUnread(others, userId);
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
        const invites = await listPendingSessionInvites(clients, userId, 25);
        for (const invite of invites) {
          remote.push({
            id: `invite-${invite.id}`,
            kind: "invite",
            title: "Party invite",
            body: invite.body?.slice(0, 120) || "You're invited to play",
            createdAt: invite.created_at ?? new Date().toISOString(),
            sessionInviteId: invite.id,
            sessionId: invite.session_id,
          });
        }
      } catch {
        // session_invites may be mid-migrate — fall back to inbox messages.
      }

      try {
        const inbox = await listInboxMessages(clients, userId, 25);
        const seenInviteIds = new Set(
          remote
            .filter((r) => r.kind === "invite" && r.sessionInviteId)
            .map((r) => r.sessionInviteId),
        );
        for (const msg of inbox) {
          if (msg.session_invite_id) {
            if (seenInviteIds.has(msg.session_invite_id)) continue;
            remote.push({
              id: `invite-msg-${msg.id}`,
              kind: "invite",
              title: "Party invite",
              body: msg.body.slice(0, 120) || "You're invited to play",
              createdAt: msg.created_at ?? new Date().toISOString(),
              sessionInviteId: msg.session_invite_id,
              sessionId: msg.session_id ?? undefined,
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
    // Friend requests + party invites stay on the gold bell until acted on.
    const seenIds = items
      .filter((i) => i.kind !== "friend_request" && i.kind !== "invite")
      .map((i) => i.id);
    markNotificationsSeen(userId, seenIds);
    setUnread(countBellUnread(items, userId));
  }, [items, userId]);

  return { items, unread, refresh, markAllSeen };
}
