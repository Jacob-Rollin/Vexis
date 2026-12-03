import { useCallback, useEffect, useState } from "react";
import {
  listFriends,
  listInboxMessages,
  listPendingSessionInvites,
  listProfilesByIds,
  subscribeSocialInbox,
  type AuthSession,
  type FriendRow,
  type Profile,
} from "@retro-gaming/shared";
import { getAppwrite } from "../lib/appwrite";
import {
  countUnread,
  listLocalNotifications,
  markNotificationsSeen,
  type ShellNotification,
} from "../lib/notifications";

type Options = {
  session: AuthSession;
  enabled?: boolean;
};

type SenderLite = {
  userId: string;
  name: string;
  avatarUrl: string | null;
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

function peerName(peer: Profile | null | undefined, fallbackId: string): string {
  return (
    peer?.display_name?.trim() ||
    peer?.username?.trim() ||
    fallbackId.slice(0, 8) ||
    "Someone"
  );
}

function senderMapFromFriends(friends: FriendRow[]): Map<string, SenderLite> {
  const map = new Map<string, SenderLite>();
  for (const row of friends) {
    const id = row.peerUserId;
    if (!id || map.has(id)) continue;
    map.set(id, {
      userId: id,
      name: peerName(row.peer, id),
      avatarUrl: row.peer?.avatar_url ?? null,
    });
  }
  return map;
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
    let friends: FriendRow[] = [];

    if (clients) {
      try {
        friends = await listFriends(clients, userId);
        for (const row of friends) {
          if (
            row.friendship.status === "pending" &&
            row.friendship.addressee_id === userId
          ) {
            const name = peerName(row.peer, row.peerUserId);
            remote.push({
              id: `friend-${row.friendship.id}`,
              kind: "friend_request",
              title: "Friend request",
              body: `${name} wants to be friends`,
              createdAt:
                row.friendship.created_at ?? new Date().toISOString(),
              friendshipId: row.friendship.id,
              fromUserId: row.peerUserId,
              fromName: name,
              fromAvatarUrl: row.peer?.avatar_url ?? null,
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
        const senders = senderMapFromFriends(friends);
        const missingSenderIds = [
          ...new Set(
            inbox
              .filter((m) => !m.session_invite_id && m.sender_id)
              .map((m) => m.sender_id)
              .filter((id) => id && !senders.has(id)),
          ),
        ];
        if (missingSenderIds.length > 0) {
          try {
            const profiles = await listProfilesByIds(clients, missingSenderIds);
            // Signup uses Auth user id as profile $id — same key as FriendRow.
            for (const profile of profiles) {
              if (!profile.id || senders.has(profile.id)) continue;
              senders.set(profile.id, {
                userId: profile.id,
                name: peerName(profile, profile.id),
                avatarUrl: profile.avatar_url ?? null,
              });
            }
          } catch {
            // Avatar/name enrichment is best-effort.
          }
        }

        for (const msg of inbox) {
          if (msg.session_invite_id) {
            if (seenInviteIds.has(msg.session_invite_id)) continue;
            const inviteSender = senders.get(msg.sender_id);
            remote.push({
              id: `invite-msg-${msg.id}`,
              kind: "invite",
              title: "Party invite",
              body: msg.body.slice(0, 120) || "You're invited to play",
              createdAt: msg.created_at ?? new Date().toISOString(),
              sessionInviteId: msg.session_invite_id,
              sessionId: msg.session_id ?? undefined,
              fromUserId: msg.sender_id || undefined,
              fromName:
                inviteSender?.name ||
                (msg.sender_id ? msg.sender_id.slice(0, 8) : undefined),
              fromAvatarUrl: inviteSender?.avatarUrl ?? null,
            });
          } else {
            const sender = senders.get(msg.sender_id);
            const name =
              sender?.name ||
              (msg.sender_id ? msg.sender_id.slice(0, 8) : "Someone");
            remote.push({
              id: `chat-${msg.id}`,
              kind: "chat",
              title: name,
              body: msg.body.slice(0, 120),
              createdAt: msg.created_at ?? new Date().toISOString(),
              fromUserId: msg.sender_id || undefined,
              fromName: name,
              fromAvatarUrl: sender?.avatarUrl ?? null,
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
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleRefresh = () => {
      // Burst chat/invite Realtime → one listFriends/inbox pass (cache helps too).
      if (debounceTimer != null) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        debounceTimer = null;
        void refresh();
      }, 1500);
    };
    const clients = getAppwrite();
    const unsub = clients
      ? subscribeSocialInbox(clients, () => {
          scheduleRefresh();
        })
      : () => undefined;
    const onFocus = () => void refresh();
    const onLocal = () => scheduleRefresh();
    window.addEventListener("focus", onFocus);
    window.addEventListener("vexis:notifications", onLocal);
    return () => {
      unsub();
      if (debounceTimer != null) clearTimeout(debounceTimer);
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
