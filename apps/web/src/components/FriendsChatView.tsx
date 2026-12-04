"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  VexisAvatar,
  formatSocialError,
  getSession,
  appendDirectMessageCache,
  listDirectMessages,
  listFriends,
  listInboxMessages,
  friendsCacheFresh,
  isRealtimePollFallback,
  messageFromRealtimePayload,
  patchFriendsCacheFromProfileDoc,
  requestMedalAward,
  resolveAvatarSrc,
  resolvePresence,
  sendDirectMessage,
  trackBountySquadChat,
  subscribeMessages,
  subscribeProfiles,
  type AuthSession,
  type FriendRow,
  type Message,
  type ProfileStatus,
} from "@retro-gaming/shared";
import { getAppwrite } from "../lib/appwrite";
import { markWebInboxSeen } from "../lib/webInboxSeen";
import SiteChrome from "./SiteChrome";

const STATUS_LABEL: Record<ProfileStatus, string> = {
  online: "Online",
  in_game: "In Game",
  offline: "Offline",
};

const FIVE_MIN_MS = 5 * 60 * 1000;

type BubbleGroup = {
  key: string;
  senderId: string;
  mine: boolean;
  messages: Message[];
  showDivider: boolean;
  dividerLabel: string | null;
};

/**
 * Web + mobile companions for Appwrite DMs — same `messages` collection as
 * desktop ChatScreen. Realtime on messages + friend presence.
 */
export default function FriendsChatView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const peerFromUrl = searchParams.get("peer");

  const [session, setSession] = useState<AuthSession | null>(null);
  const [loadState, setLoadState] = useState<
    "loading" | "ready" | "unavailable"
  >("loading");
  const [friends, setFriends] = useState<FriendRow[]>([]);
  const [peerId, setPeerId] = useState<string | null>(peerFromUrl);
  const [messages, setMessages] = useState<Message[]>([]);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [threadBusy, setThreadBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Mobile: show thread full-screen when a peer is selected. */
  const [mobileThreadOpen, setMobileThreadOpen] = useState(Boolean(peerFromUrl));
  const bubblesRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    let unsubProfiles: (() => void) | null = null;
    (async () => {
      const clients = getAppwrite();
      if (!clients) {
        if (!cancelled) setLoadState("unavailable");
        return;
      }
      try {
        const auth = await getSession(clients);
        if (cancelled) return;
        setSession(auth);
        if (!auth) {
          setLoadState("ready");
          router.replace("/login");
          return;
        }
        const loadFriends = async (opts?: { force?: boolean }) => {
          const rows = await listFriends(clients, auth.user.$id, opts);
          if (cancelled) return;
          setFriends(rows.filter((r) => r.friendship.status === "accepted"));
        };
        await loadFriends();
        if (cancelled) return;
        setLoadState("ready");
        // Clear Profile-menu unread badge after opening Messages.
        void listInboxMessages(clients, auth.user.$id, 25)
          .then((inbox) => {
            if (cancelled) return;
            markWebInboxSeen(
              auth.user.$id,
              inbox.filter((m) => !m.session_invite_id).map((m) => m.id),
            );
          })
          .catch(() => {
            /* best-effort */
          });
        unsubProfiles = subscribeProfiles(clients, (event) => {
          if (isRealtimePollFallback(event)) {
            if (!friendsCacheFresh(auth.user.$id)) void loadFriends();
            return;
          }
          const patched = patchFriendsCacheFromProfileDoc(event.payload);
          if (patched) {
            if (!cancelled) {
              setFriends(
                patched.filter((r) => r.friendship.status === "accepted"),
              );
            }
            return;
          }
          if (!friendsCacheFresh(auth.user.$id)) void loadFriends();
        });
      } catch (err) {
        if (!cancelled) {
          setError(formatChatError(err));
          setLoadState("ready");
        }
      }
    })();
    return () => {
      cancelled = true;
      unsubProfiles?.();
    };
  }, []);

  useEffect(() => {
    if (peerFromUrl) {
      setPeerId(peerFromUrl);
      setMobileThreadOpen(true);
    }
  }, [peerFromUrl]);

  const peerRow = useMemo(
    () => friends.find((r) => r.peerUserId === peerId) ?? null,
    [friends, peerId],
  );

  const peerLabel = useMemo(() => {
    if (peerRow?.peer) {
      return (
        peerRow.peer.display_name ||
        peerRow.peer.username ||
        peerRow.peerUserId.slice(0, 8)
      );
    }
    if (peerId) return peerId.slice(0, 8);
    return "";
  }, [peerRow, peerId]);

  const peerPresence = useMemo(() => {
    if (!peerRow?.peer) {
      return {
        status: "offline" as ProfileStatus,
        current_game_title: null as string | null,
      };
    }
    const p = resolvePresence(peerRow.peer);
    return {
      status: p.status,
      current_game_title: p.current_game_title,
    };
  }, [peerRow]);

  const userId = session?.user.$id ?? null;

  useEffect(() => {
    if (!peerId || !userId) {
      setMessages([]);
      return;
    }
    let cancelled = false;

    async function loadThread(showBusy: boolean) {
      const clients = getAppwrite();
      if (!clients || !userId || !peerId) return;
      if (showBusy) {
        setThreadBusy(true);
        setError(null);
      }
      try {
        const list = await listDirectMessages(clients, userId, peerId);
        if (!cancelled) setMessages(list);
      } catch (err) {
        if (!cancelled && showBusy) {
          setError(formatChatError(err));
          setMessages([]);
        }
      } finally {
        if (!cancelled && showBusy) setThreadBusy(false);
      }
    }

    let lastFullLoadAt = 0;
    const loadThreadTracked = async (showBusy: boolean) => {
      await loadThread(showBusy);
      lastFullLoadAt = Date.now();
    };
    void loadThreadTracked(true);
    const clients = getAppwrite();
    const unsub = clients
      ? subscribeMessages(clients, (event) => {
          if (isRealtimePollFallback(event)) {
            if (Date.now() - lastFullLoadAt < 120_000) return;
            void loadThreadTracked(false);
            return;
          }
          if (!userId || !peerId) return;
          const msg = messageFromRealtimePayload(event.payload);
          if (!msg) return;
          const involves =
            (msg.sender_id === userId && msg.receiver_id === peerId) ||
            (msg.sender_id === peerId && msg.receiver_id === userId);
          if (!involves) return;
          appendDirectMessageCache(userId, peerId, msg);
          if (!cancelled) {
            setMessages((prev) => {
              if (prev.some((m) => m.id === msg.id)) return prev;
              return [...prev, msg].sort((a, b) => {
                const ta = a.created_at ?? "";
                const tb = b.created_at ?? "";
                return ta.localeCompare(tb);
              });
            });
          }
        })
      : () => undefined;
    return () => {
      cancelled = true;
      unsub();
    };
  }, [peerId, userId]);

  useEffect(() => {
    const el = bubblesRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, peerId]);

  const groups = useMemo(
    () => groupMessages(messages, userId),
    [messages, userId],
  );

  const lastMineId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i]!.sender_id === userId) return messages[i]!.id;
    }
    return null;
  }, [messages, userId]);

  function selectPeer(nextPeerId: string) {
    setPeerId(nextPeerId);
    setMobileThreadOpen(true);
    setError(null);
    const params = new URLSearchParams(searchParams.toString());
    params.set("peer", nextPeerId);
    router.replace(`/messages?${params.toString()}`, { scroll: false });
  }

  function backToPeers() {
    setMobileThreadOpen(false);
    setPeerId(null);
    router.replace("/messages", { scroll: false });
  }

  async function onSend(e: FormEvent) {
    e.preventDefault();
    if (!peerId || !userId) return;
    const clients = getAppwrite();
    if (!clients) return;
    setBusy(true);
    setError(null);
    try {
      const msg = await sendDirectMessage(clients, userId, peerId, body);
      setMessages((prev) => [...prev, msg]);
      setBody("");
      trackBountySquadChat(userId);
      void requestMedalAward(clients, "sys_first_dm").catch(() => undefined);
    } catch (err) {
      setError(formatChatError(err));
    } finally {
      setBusy(false);
    }
  }

  const threadOpen = Boolean(mobileThreadOpen && peerId);

  return (
    <SiteChrome active="messages">
      <main
        className={`hub-page friends-chat-page${
          threadOpen ? " is-thread-open" : ""
        }`}
      >
        <header
          className={`hub-hero friends-chat-hero${
            threadOpen ? " is-thread-hidden" : ""
          }`}
        >
          <p className="hub-eyebrow">Messages</p>
          <h1>Chat with friends</h1>
          <p className="hub-lede">
            Message your Vexis squad from anywhere — synced seamlessly with your
            Windows console.
          </p>
        </header>

        {loadState === "loading" ? (
          <div className="hub-empty">
            <p>Loading conversations…</p>
          </div>
        ) : loadState === "unavailable" ? (
          <div className="hub-empty">
            <p className="hub-empty-title">Chat unavailable</p>
            <p>Appwrite is not configured for this build.</p>
          </div>
        ) : !session ? (
          <div className="hub-empty">
            <p>Redirecting to sign in…</p>
          </div>
        ) : (
          <div
            className={`friends-chat-layout${
              threadOpen ? " is-thread-open" : ""
            }`}
          >
            <aside className="friends-chat-peers" aria-label="Friends">
              {friends.length === 0 ? (
                <div className="friends-chat-empty">
                  <p className="hub-empty-title">No friends yet</p>
                  <p>
                    Add someone from your{" "}
                    <Link href="/profile">profile Friends tab</Link>, then
                    message them here.
                  </p>
                </div>
              ) : (
                <ul className="friends-chat-peer-list">
                  {friends.map((row) => {
                    const label =
                      row.peer?.display_name ||
                      row.peer?.username ||
                      row.peerUserId.slice(0, 8);
                    const active = peerId === row.peerUserId;
                    const presence = row.peer
                      ? resolvePresence(row.peer)
                      : {
                          status: "offline" as ProfileStatus,
                          current_game_title: null,
                          current_console: null,
                          stale: false,
                        };
                    const src = row.peer?.avatar_url
                      ? resolveAvatarSrc(row.peer.avatar_url)
                      : null;
                    return (
                      <li key={row.friendship.id}>
                        <button
                          type="button"
                          className={`friends-chat-peer${active ? " is-active" : ""}`}
                          onClick={() => selectPeer(row.peerUserId)}
                          aria-current={active ? "true" : undefined}
                        >
                          <VexisAvatar
                            src={src}
                            name={label}
                            size="md"
                            status={presence.status}
                            showStatus
                            frameId={row.peer?.avatar_frame}
                          />
                          <span className="friends-chat-peer-meta">
                            <span className="friends-chat-peer-name">
                              {label}
                            </span>
                            <span className="friends-chat-peer-status">
                              <span
                                className={`friends-chat-status-pill status-${presence.status}`}
                              >
                                {STATUS_LABEL[presence.status]}
                              </span>
                              {presence.status === "in_game" &&
                              presence.current_game_title
                                ? ` · ${presence.current_game_title}`
                                : ""}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </aside>

            <section
              className="friends-chat-thread"
              aria-label={peerId ? `Chat with ${peerLabel}` : "Conversation"}
            >
              {!peerId ? (
                <div className="friends-chat-placeholder">
                  <p className="hub-empty-title">Select a conversation</p>
                  <p>
                    Pick a friend on the left (or from a profile Message
                    button). Threads stay in sync with your Windows console.
                  </p>
                </div>
              ) : (
                <>
                  <header className="friends-chat-thread-head">
                    <div className="friends-chat-thread-identity">
                      <VexisAvatar
                        src={
                          peerRow?.peer?.avatar_url
                            ? resolveAvatarSrc(peerRow.peer.avatar_url)
                            : null
                        }
                        name={peerLabel}
                        size="sm"
                        status={peerPresence.status}
                        showStatus
                        frameId={peerRow?.peer?.avatar_frame}
                      />
                      <div className="friends-chat-thread-title">
                        <strong>{peerLabel}</strong>
                        <span className="friends-chat-thread-sub">
                          <span
                            className={`friends-chat-status-pill status-${peerPresence.status}`}
                          >
                            {STATUS_LABEL[peerPresence.status]}
                          </span>
                          {peerRow?.peer?.username
                            ? ` · @${peerRow.peer.username}`
                            : ""}
                        </span>
                      </div>
                    </div>
                    <div className="friends-chat-thread-actions">
                      <button
                        type="button"
                        className="friends-chat-pill friends-chat-back"
                        onClick={backToPeers}
                      >
                        Back
                      </button>
                      {peerRow?.peer?.username ? (
                        <Link
                          href={`/profile/${encodeURIComponent(peerRow.peer.username)}`}
                          className="friends-chat-pill friends-chat-profile-link"
                        >
                          Profile
                        </Link>
                      ) : null}
                    </div>
                  </header>

                  <div className="friends-chat-bubbles" ref={bubblesRef}>
                    {threadBusy && messages.length === 0 ? (
                      <p className="friends-chat-muted">Loading messages…</p>
                    ) : messages.length === 0 ? (
                      <p className="friends-chat-muted">
                        No messages yet — say hello.
                      </p>
                    ) : (
                      groups.map((group) => (
                        <div key={group.key} className="friends-chat-group-wrap">
                          {group.showDivider && group.dividerLabel ? (
                            <div className="friends-chat-time-divider">
                              <span>{group.dividerLabel}</span>
                            </div>
                          ) : null}
                          <div
                            className={`friends-chat-group${
                              group.mine ? " is-mine" : ""
                            }`}
                          >
                            {group.messages.map((m, idx) => {
                              const pos = bubblePosition(
                                idx,
                                group.messages.length,
                              );
                              const isLastMine =
                                group.mine && m.id === lastMineId;
                              return (
                                <div
                                  key={m.id}
                                  className="friends-chat-bubble-stack"
                                >
                                  <div
                                    className={`friends-chat-bubble is-${pos}${
                                      group.mine ? " is-mine" : ""
                                    }`}
                                  >
                                    {m.body}
                                  </div>
                                  {isLastMine ? (
                                    <span className="friends-chat-receipt">
                                      Sent
                                    </span>
                                  ) : null}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  <form className="friends-chat-compose" onSubmit={onSend}>
                    <label className="sr-only" htmlFor="friends-chat-input">
                      Message
                    </label>
                    <input
                      id="friends-chat-input"
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                      placeholder="Write a message…"
                      maxLength={4096}
                      disabled={busy}
                      autoComplete="off"
                    />
                    <button
                      type="submit"
                      className="vx-cta"
                      disabled={busy || !body.trim()}
                    >
                      Send
                    </button>
                  </form>
                </>
              )}
            </section>
          </div>
        )}

        {error ? (
          <p className="friends-chat-error" role="alert">
            {error}
          </p>
        ) : null}
      </main>
    </SiteChrome>
  );
}

function groupMessages(
  messages: Message[],
  userId: string | null,
): BubbleGroup[] {
  const groups: BubbleGroup[] = [];
  for (const msg of messages) {
    const mine = msg.sender_id === userId;
    const ts = messageTime(msg);
    const prev = groups[groups.length - 1];
    const prevLast = prev?.messages[prev.messages.length - 1];
    const prevTs = prevLast ? messageTime(prevLast) : null;
    const gap =
      prevTs != null && ts != null ? Math.abs(ts - prevTs) : Number.POSITIVE_INFINITY;
    const sameSender = prev && prev.senderId === msg.sender_id && gap < FIVE_MIN_MS;

    if (sameSender && prev) {
      prev.messages.push(msg);
      continue;
    }

    groups.push({
      key: msg.id,
      senderId: msg.sender_id,
      mine,
      messages: [msg],
      showDivider: !prev || gap >= FIVE_MIN_MS,
      dividerLabel: formatDividerLabel(ts),
    });
  }
  return groups;
}

function messageTime(m: Message): number | null {
  if (!m.created_at) return null;
  const t = Date.parse(m.created_at);
  return Number.isFinite(t) ? t : null;
}

function formatDividerLabel(ts: number | null): string | null {
  if (ts == null) return null;
  const d = new Date(ts);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    d.getFullYear() === yesterday.getFullYear() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getDate() === yesterday.getDate();
  const time = d.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
  if (sameDay) return `Today · ${time}`;
  if (isYesterday) return `Yesterday · ${time}`;
  const day = d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
  return `${day} · ${time}`;
}

function bubblePosition(
  index: number,
  total: number,
): "solo" | "first" | "middle" | "last" {
  if (total <= 1) return "solo";
  if (index === 0) return "first";
  if (index === total - 1) return "last";
  return "middle";
}

function formatChatError(err: unknown): string {
  return formatSocialError(
    err,
    "Chat unavailable. Check your connection and try again.",
  );
}
