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
  listDirectMessages,
  listFriends,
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
import SiteChrome from "./SiteChrome";

const STATUS_LABEL: Record<ProfileStatus, string> = {
  online: "Online",
  in_game: "In Game",
  offline: "Offline",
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
          return;
        }
        const loadFriends = async () => {
          const rows = await listFriends(clients, auth.user.$id);
          if (cancelled) return;
          setFriends(rows.filter((r) => r.friendship.status === "accepted"));
        };
        await loadFriends();
        if (cancelled) return;
        setLoadState("ready");
        unsubProfiles = subscribeProfiles(clients, () => {
          void loadFriends();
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

    void loadThread(true);
    const clients = getAppwrite();
    const unsub = clients
      ? subscribeMessages(clients, () => {
          void loadThread(false);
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

  return (
    <SiteChrome active="messages">
      <main className="hub-page friends-chat-page">
        <header className="hub-hero friends-chat-hero">
          <p className="hub-eyebrow">Messages</p>
          <h1>Chat with friends</h1>
          <p className="hub-lede">
            Same Appwrite DMs as the Windows console — read and send from phone
            or browser. Threads update live over Realtime.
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
            <p className="hub-empty-title">Sign in to message friends</p>
            <p>Use the same Vexis account as desktop so threads stay in sync.</p>
            <div className="hub-cta-row">
              <Link href="/login" className="vx-cta">
                Sign in
              </Link>
              <Link href="/signup" className="vx-ghost">
                Create account
              </Link>
            </div>
          </div>
        ) : (
          <div
            className={`friends-chat-layout${
              mobileThreadOpen && peerId ? " is-thread-open" : ""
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
                    button). Messages sync through Appwrite when you are signed
                    in.
                  </p>
                </div>
              ) : (
                <>
                  <header className="friends-chat-thread-head">
                    <button
                      type="button"
                      className="friends-chat-back vx-ghost"
                      onClick={backToPeers}
                    >
                      Back
                    </button>
                    <div className="friends-chat-thread-title">
                      <strong>{peerLabel}</strong>
                      {peerRow?.peer?.username ? (
                        <span>@{peerRow.peer.username}</span>
                      ) : null}
                    </div>
                    {peerRow?.peer?.username ? (
                      <Link
                        href={`/profile/${encodeURIComponent(peerRow.peer.username)}`}
                        className="vx-ghost friends-chat-profile-link"
                      >
                        Profile
                      </Link>
                    ) : (
                      <span className="friends-chat-profile-link" />
                    )}
                  </header>

                  <div className="friends-chat-bubbles" ref={bubblesRef}>
                    {threadBusy && messages.length === 0 ? (
                      <p className="friends-chat-muted">Loading messages…</p>
                    ) : messages.length === 0 ? (
                      <p className="friends-chat-muted">
                        No messages yet — say hello.
                      </p>
                    ) : (
                      messages.map((m) => {
                        const mine = m.sender_id === userId;
                        return (
                          <div
                            key={m.id}
                            className={`friends-chat-bubble${mine ? " is-mine" : ""}`}
                          >
                            {m.body}
                          </div>
                        );
                      })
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

function formatChatError(err: unknown): string {
  return formatSocialError(
    err,
    "Chat unavailable. Check your connection and try again.",
  );
}
