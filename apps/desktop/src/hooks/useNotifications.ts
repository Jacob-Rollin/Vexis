import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "convex/react";
import {
  listInboxMessages,
  listProfilesByIds,
  subscribeSocialInbox,
  type AuthSession,
  type CollectionEvent,
  type Profile,
} from "@retro-gaming/shared";
import { api } from "../../../../convex/_generated/api";
import { getAppwrite } from "../lib/appwrite";
import {
  countUnread,
  listLocalNotifications,
  markNotificationsSeen,
  clearLocalNotifications,
  dismissNotifications,
  filterDismissedNotifications,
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

export type ChatToastPayload = {
  id: string;
  fromUserId?: string;
  fromName: string;
  fromAvatarUrl?: string | null;
  body: string;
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

/**
 * Aggregate unread shell notifications: pending friend requests, chats,
 * session invites, and local Medal unlocks.
 *
 * Free-tier: shell chrome uses `listPendingIncoming` + `listInbox` only —
 * never a shell-wide `friendships.listMine` (that stays mount-scoped on
 * Friends / Chat). Live DM toasts keep `listInbox`; friend-request badge
 * stays live via the narrow pending query.
 */
export function useNotifications({ session, enabled = true }: Options) {
  const userId = session.user.$id;
  const [items, setItems] = useState<ShellNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [chatToast, setChatToast] = useState<ChatToastPayload | null>(null);

  const knownIdsRef = useRef<Set<string> | null>(null);
  const toastQueueRef = useRef<ChatToastPayload[]>([]);
  const chatToastRef = useRef<ChatToastPayload | null>(null);
  chatToastRef.current = chatToast;

  // Inbound friend requests only — no accepted-friends presence cascade.
  const pendingIncoming = useQuery(
    api.friendships.listPendingIncoming,
    enabled ? {} : "skip",
  );
  const pendingRef = useRef(pendingIncoming);
  pendingRef.current = pendingIncoming;
  const pendingSig = useMemo(() => {
    if (!pendingIncoming) return pendingIncoming === null ? "null" : "undef";
    return pendingIncoming
      .map(
        (r) =>
          `${r.friendship.id}:${r.peerUserId}:${r.peer?.display_name ?? ""}:${r.peer?.avatar_url ?? ""}`,
      )
      .join("|");
  }, [pendingIncoming]);

  // Live DM previews + toasts (keeps console feel). Derives chat badge too —
  // do not also subscribe unreadBadge while this is hot (duplicate work).
  const convexInbox = useQuery(
    api.messages.listInbox,
    enabled ? { limit: 25 } : "skip",
  );
  const convexInboxRef = useRef(convexInbox);
  convexInboxRef.current = convexInbox;
  const inboxSig = useMemo(() => {
    if (!convexInbox) return convexInbox === null ? "null" : "undef";
    return convexInbox
      .map(
        (m) =>
          `${m.peer_user_id}:${m.last_message_id}:${m.unread ? 1 : 0}:${m.last_message_at}:${m.peer_display_name ?? ""}`,
      )
      .join("|");
  }, [convexInbox]);

  // Party invites — Convex reactive query (no Appwrite poll).
  const pendingInvites = useQuery(
    api.sessions.listMyInvites,
    enabled ? {} : "skip",
  );
  const pendingInvitesRef = useRef(pendingInvites);
  pendingInvitesRef.current = pendingInvites;
  const invitesSig = useMemo(() => {
    if (!pendingInvites) return pendingInvites === null ? "null" : "undef";
    return pendingInvites
      .map(
        (i) =>
          `${i.id}:${i.session_id}:${i.host_id}:${i.status}:${i.body ?? ""}:${i.session?.title ?? ""}`,
      )
      .join("|");
  }, [pendingInvites]);

  const enqueueChatToasts = useCallback((next: ShellNotification[]) => {
    const known = knownIdsRef.current;
    if (!known) {
      // First successful hydrate — seed without toasting historical inbox.
      knownIdsRef.current = new Set(next.map((n) => n.id));
      return;
    }
    const freshChats: ChatToastPayload[] = [];
    for (const item of next) {
      if (known.has(item.id)) continue;
      known.add(item.id);
      if (item.kind !== "chat") continue;
      freshChats.push({
        id: item.id,
        fromUserId: item.fromUserId,
        fromName: item.fromName || item.title || "Someone",
        fromAvatarUrl: item.fromAvatarUrl,
        body: item.body,
      });
    }
    if (freshChats.length === 0) return;
    // Newest last in queue so we show oldest-first; prefer the latest if idle.
    toastQueueRef.current.push(...freshChats);
    if (!chatToastRef.current) {
      const first = toastQueueRef.current.shift() ?? null;
      setChatToast(first);
    }
  }, []);

  const dismissChatToast = useCallback(() => {
    const next = toastQueueRef.current.shift() ?? null;
    setChatToast(next);
  }, []);

  const refresh = useCallback(async () => {
    const local = listLocalNotifications(userId);
    const clients = getAppwrite();
    const remote: ShellNotification[] = [];
    const pending = pendingRef.current ?? [];

    for (const row of pending) {
      if (row.friendship.status !== "pending") continue;
      if (String(row.friendship.addressee_id) !== userId) continue;
      const peerId = String(row.peerUserId);
      const name = peerName(
        row.peer
          ? ({
              display_name: row.peer.display_name,
              username: row.peer.username,
              avatar_url: row.peer.avatar_url,
            } as Profile)
          : null,
        peerId,
      );
      remote.push({
        id: `friend-${String(row.friendship.id)}`,
        kind: "friend_request",
        title: "Friend request",
        body: `${name} wants to be friends`,
        createdAt: new Date().toISOString(),
        friendshipId: String(row.friendship.id),
        fromUserId: peerId,
        fromName: name,
        fromAvatarUrl: row.peer?.avatar_url ?? null,
      });
    }

    // Convex DM inbox (preferred) — falls back to Appwrite when unavailable.
    const convexRows = convexInboxRef.current;
    if (convexRows) {
      for (const row of convexRows) {
        const peerId = String(row.peer_user_id);
        const senderId = String(row.last_sender_id);
        if (senderId === userId) continue;
        const name =
          row.peer_display_name?.trim() ||
          peerId.slice(0, 8) ||
          senderId.slice(0, 8);
        remote.push({
          id: `chat-${String(row.last_message_id)}`,
          kind: "chat",
          title: name,
          body: row.last_body_preview.slice(0, 120),
          createdAt: row.last_message_at,
          fromUserId: senderId,
          fromName: name,
          fromAvatarUrl: row.peer_avatar_url ?? null,
        });
      }
    }

    const convexInvites = pendingInvitesRef.current;
    if (convexInvites) {
      for (const invite of convexInvites) {
        if (invite.status !== "pending") continue;
        const title = invite.session?.title?.trim();
        remote.push({
          id: `invite-${String(invite.id)}`,
          kind: "invite",
          title: title ? `Party · ${title}` : "Party invite",
          body:
            invite.body?.slice(0, 120) ||
            (title
              ? `You're invited to ${title}`
              : "You're invited to play"),
          createdAt: new Date().toISOString(),
          sessionInviteId: String(invite.id),
          sessionId: String(invite.session_id),
          fromUserId: String(invite.host_id),
        });
      }
    }

    if (clients) {
      // Legacy Appwrite inbox only when Convex inbox has not loaded yet.
      if (!convexRows) {
        try {
          const inbox = await listInboxMessages(clients, userId, 25);
          const seenInviteIds = new Set(
            remote
              .filter((r) => r.kind === "invite" && r.sessionInviteId)
              .map((r) => r.sessionInviteId),
          );
          const senders = new Map<string, SenderLite>();
          for (const row of pending) {
            const id = String(row.peerUserId);
            if (!id || senders.has(id)) continue;
            senders.set(id, {
              userId: id,
              name: peerName(
                row.peer
                  ? ({
                      display_name: row.peer.display_name,
                      username: row.peer.username,
                      avatar_url: row.peer.avatar_url,
                    } as Profile)
                  : null,
                id,
              ),
              avatarUrl: row.peer?.avatar_url ?? null,
            });
          }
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
              const profiles = await listProfilesByIds(
                clients,
                missingSenderIds,
              );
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
    }

    const next = filterDismissedNotifications(
      mergeUnique([...local, ...remote]),
      userId,
    );
    enqueueChatToasts(next);
    setItems(next);
    // Always recompute from the seen-id set so new chat rows bump the badge
    // after a prior markAllSeen — no need to re-open the bell.
    setUnread(countBellUnread(next, userId));
  }, [enqueueChatToasts, userId]);

  const lastFocusRefreshAt = useRef(0);

  // Convex pending / inbox / invite updates — rebuild bell without Appwrite Realtime.
  useEffect(() => {
    if (!enabled) return;
    void refresh();
  }, [enabled, refresh, pendingSig, inboxSig, invitesSig]);

  useEffect(() => {
    if (!enabled) return;
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    // Default 2.5s coalesce — Free-tier DatabasesReads emergency cut.
    const scheduleRefresh = (delayMs = 2500) => {
      if (debounceTimer != null) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        debounceTimer = null;
        void refresh();
      }, delayMs);
    };
    const clients = getAppwrite();
    const unsub = clients
      ? subscribeSocialInbox(clients, (event: CollectionEvent) => {
          const payload = event.payload as {
            $id?: string;
            receiver_id?: string | null;
            sender_id?: string | null;
            body?: string | null;
            session_invite_id?: string | null;
            $createdAt?: string;
          } | null;
          // Snappy inbound DM toast/badge without a full friends+inbox rebuild.
          if (
            payload &&
            payload.receiver_id === userId &&
            payload.sender_id &&
            payload.sender_id !== userId &&
            !payload.session_invite_id &&
            typeof payload.body === "string" &&
            payload.$id
          ) {
            const id = `chat-${payload.$id}`;
            const known = knownIdsRef.current;
            if (known && !known.has(id)) {
              known.add(id);
              const name = payload.sender_id.slice(0, 8);
              const toast: ChatToastPayload = {
                id,
                fromUserId: payload.sender_id,
                fromName: name,
                fromAvatarUrl: null,
                body: payload.body.slice(0, 120),
              };
              toastQueueRef.current.push(toast);
              if (!chatToastRef.current) {
                const first = toastQueueRef.current.shift() ?? null;
                setChatToast(first);
              }
              setUnread((prev) => prev + 1);
            }
          }
          // Pure DM traffic: Friends chat owns the thread — skip full rebuild.
          const events = event.events ?? [];
          const onlyMessages =
            events.length > 0 &&
            events.every(
              (e) => e.includes("messages") || e === "[REDACTED].poll",
            ) &&
            !events.some(
              (e) =>
                e.includes("friendships") || e.includes("session_invites"),
            );
          if (onlyMessages && !events.includes("[REDACTED].poll")) return;
          scheduleRefresh();
        })
      : () => undefined;
    const onFocus = () => {
      // Focus spam was undebounced inbox+invites every alt-tab.
      if (Date.now() - lastFocusRefreshAt.current < 600_000) return;
      lastFocusRefreshAt.current = Date.now();
      void refresh();
    };
    const onLocal = () => scheduleRefresh();
    window.addEventListener("focus", onFocus);
    window.addEventListener("[REDACTED]:notifications", onLocal);
    return () => {
      unsub();
      if (debounceTimer != null) clearTimeout(debounceTimer);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("[REDACTED]:notifications", onLocal);
    };
  }, [enabled, refresh, userId]);

  // Reset hydrate tracking on account swap.
  useEffect(() => {
    knownIdsRef.current = null;
    toastQueueRef.current = [];
    setChatToast(null);
  }, [userId]);

  const markAllSeen = useCallback(() => {
    // Friend requests + party invites stay on the gold bell until acted on.
    // Chat / medal / friendship rows clear once — further DMs still count as
    // unread on the next refresh because they get fresh ids.
    const seenIds = items
      .filter((i) => i.kind !== "friend_request" && i.kind !== "invite")
      .map((i) => i.id);
    markNotificationsSeen(userId, seenIds);
    setUnread(countBellUnread(items, userId));
  }, [items, userId]);

  /** Clear All — drop local noise + hide non-actionable rows; keep Accept/Join. */
  const clearAll = useCallback(() => {
    const dismissIds = items
      .filter((i) => i.kind !== "friend_request" && i.kind !== "invite")
      .map((i) => i.id);
    clearLocalNotifications(userId);
    dismissNotifications(userId, dismissIds);
    markNotificationsSeen(userId, dismissIds);
    const next = filterDismissedNotifications(
      items.filter((i) => i.kind === "friend_request" || i.kind === "invite"),
      userId,
    );
    setItems(next);
    setUnread(countBellUnread(next, userId));
  }, [items, userId]);

  return {
    items,
    unread,
    refresh,
    markAllSeen,
    clearAll,
    chatToast,
    dismissChatToast,
  };
}
