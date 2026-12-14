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
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import {
  VexisAvatar,
  formatSocialError,
  presenceChromeLabel,
  resolveAvatarSrc,
  resolvePresence,
  type FriendRow,
  type Friendship,
  type Message,
  type ProfileStatus,
} from "@retro-gaming/shared";
import { api } from "../../../../convex/_generated/api";
import { useConvexFriends } from "../hooks/useConvexFriends";
import {
  formatFriendsChatBubbleTime,
  friendsChatBubblePosition,
  groupFriendsChatMessages,
  messageTime,
} from "../lib/friendsChatBubbles";
import { useConvexMyProfile } from "./ConvexMyProfileProvider";
import SiteChrome from "./SiteChrome";

function formatChatError(err: unknown): string {
  try {
    return formatSocialError(err);
  } catch {
    if (err && typeof err === "object" && "message" in err) {
      return String((err as { message: string }).message);
    }
    return "Something went wrong.";
  }
}

/**
 * Convex Phase 2 friends + presence + DMs (reactive; no Appwrite).
 */
export default function ConvexFriendsChatView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const peerFromUrl = searchParams.get("peer");
  const { isAuthenticated, isLoading: authLoading } = useConvexAuth();
  // Layout-owned getMyProfile — no page-level duplicate subscription.
  const { me } = useConvexMyProfile();
  // Friends rail only while Messages is open — not site-wide.
  const friendsApi = useConvexFriends({ enabled: isAuthenticated });
  const sendDm = useMutation(api.messages.send);
  const markRead = useMutation(api.messages.markThreadRead);

  const [peerId, setPeerId] = useState<string | null>(peerFromUrl);
  const [body, setBody] = useState("");
  const [addUsername, setAddUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mobileThreadOpen, setMobileThreadOpen] = useState(Boolean(peerFromUrl));
  const bubblesRef = useRef<HTMLDivElement>(null);

  const userId = me?.user_id ? String(me.user_id) : null;

  // Thread sub only when a peer is selected (narrow).
  const threadMessages = useQuery(
    api.messages.listWithPeer,
    isAuthenticated && peerId
      ? { peerUserId: peerId as never, limit: 50 }
      : "skip",
  );

  // Presence lives in ConvexCompanionPresence (layout) — not page-scoped.

  // Clear unread for the open thread without pulling extra history.
  useEffect(() => {
    if (!isAuthenticated || !peerId) return;
    void markRead({ peerUserId: peerId as never }).catch(() => undefined);
  }, [isAuthenticated, peerId, markRead]);

  useEffect(() => {
    if (peerFromUrl) {
      setPeerId(peerFromUrl);
      setMobileThreadOpen(true);
    }
  }, [peerFromUrl]);

  const accepted: FriendRow[] = useMemo(
    () =>
      friendsApi.friends.filter(
        (r: FriendRow) => r.friendship.status === "accepted",
      ),
    [friendsApi.friends],
  );
  const incoming: FriendRow[] = useMemo(
    () =>
      friendsApi.friends.filter(
        (r: FriendRow) =>
          r.friendship.status === "pending" &&
          userId != null &&
          r.friendship.addressee_id === userId,
      ),
    [friendsApi.friends, userId],
  );

  const peerRow = useMemo(
    () => accepted.find((r) => r.peerUserId === peerId) ?? null,
    [accepted, peerId],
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
        status: "offline" as ProfileStatus | "away",
        current_game_title: null as string | null,
        label: "Offline",
      };
    }
    const p = resolvePresence(peerRow.peer);
    return {
      status: p.status,
      current_game_title: p.current_game_title,
      label: presenceChromeLabel(peerRow.peer, { density: "compact" }),
    };
  }, [peerRow]);

  const messages: Message[] = useMemo(() => {
    if (!threadMessages) return [];
    return threadMessages.map(
      (m: {
        id: string;
        sender_id: string;
        receiver_id: string;
        body: string;
        created_at: string;
      }) => ({
        id: String(m.id),
        sender_id: String(m.sender_id),
        receiver_id: String(m.receiver_id),
        session_id: null,
        session_invite_id: null,
        body: m.body,
        created_at: m.created_at,
      }),
    );
  }, [threadMessages]);

  const groups = useMemo(
    () => groupFriendsChatMessages(messages, userId),
    [messages, userId],
  );

  const lastMineId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i]?.sender_id === userId) return messages[i]!.id;
    }
    return null;
  }, [messages, userId]);

  useEffect(() => {
    const el = bubblesRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, peerId]);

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
    if (!peerId || !body.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await sendDm({ peerUserId: peerId as never, body });
      setBody("");
    } catch (err) {
      setError(formatChatError(err));
    } finally {
      setBusy(false);
    }
  }

  async function onAddFriend(e: FormEvent) {
    e.preventDefault();
    if (!addUsername.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await friendsApi.sendRequest(addUsername.trim());
      setAddUsername("");
    } catch (err) {
      setError(formatChatError(err));
    } finally {
      setBusy(false);
    }
  }

  async function onRespond(
    friendshipId: string,
    status: Extract<Friendship["status"], "accepted" | "blocked">,
  ) {
    setBusy(true);
    setError(null);
    try {
      await friendsApi.respond(friendshipId, status);
    } catch (err) {
      setError(formatChatError(err));
    } finally {
      setBusy(false);
    }
  }

  const threadOpen = Boolean(mobileThreadOpen && peerId);
  const loading =
    authLoading || (isAuthenticated && (friendsApi.loading || me === undefined));

  return (
    <SiteChrome active="messages" hideFooter={threadOpen}>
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
            Live friends and presence on Convex — add by username, accept
            requests, then DM.
          </p>
        </header>

        {loading ? (
          <div className="hub-empty">
            <p>Loading conversations…</p>
          </div>
        ) : !isAuthenticated ? (
          <div className="hub-empty">
            <p className="hub-empty-title">Sign in to message friends</p>
            <p>Create a Convex account first — Appwrite signup is frozen.</p>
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
              threadOpen ? " is-thread-open" : ""
            }`}
          >
            <aside className="friends-chat-peers" aria-label="Friends">
              <form
                className="friends-chat-add"
                onSubmit={onAddFriend}
                style={{ padding: "0.75rem", display: "grid", gap: "0.5rem" }}
              >
                <label className="sr-only" htmlFor="add-friend-username">
                  Add friend by username
                </label>
                <input
                  id="add-friend-username"
                  type="text"
                  autoComplete="username"
                  placeholder="Add friend (@username)"
                  value={addUsername}
                  onChange={(e) => setAddUsername(e.target.value)}
                  disabled={busy}
                />
                <button type="submit" className="vx-cta" disabled={busy}>
                  Send request
                </button>
              </form>

              {incoming.length > 0 ? (
                <ul className="friends-chat-peer-list" aria-label="Incoming">
                  {incoming.map((row) => {
                    const label =
                      row.peer?.display_name ||
                      row.peer?.username ||
                      row.peerUserId.slice(0, 8);
                    return (
                      <li key={row.friendship.id}>
                        <div className="friends-chat-peer">
                          <span className="friends-chat-peer-meta">
                            <span className="friends-chat-peer-name">
                              {label}
                            </span>
                            <span className="friends-chat-peer-status">
                              Incoming request
                            </span>
                          </span>
                          <button
                            type="button"
                            className="vx-cta"
                            disabled={busy}
                            onClick={() =>
                              void onRespond(row.friendship.id, "accepted")
                            }
                          >
                            Accept
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : null}

              {accepted.length === 0 ? (
                <div className="friends-chat-empty">
                  <p className="hub-empty-title">No friends yet</p>
                  <p>Send a request by username above. Presence updates live.</p>
                </div>
              ) : (
                <ul className="friends-chat-peer-list">
                  {accepted.map((row) => {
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
                                {row.peer
                                  ? presenceChromeLabel(row.peer, {
                                      density: "compact",
                                    })
                                  : "Offline"}
                              </span>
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
                    Pick a friend on the left. Threads update live on Convex.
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
                            {peerPresence.label}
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
                    {threadMessages === undefined ? (
                      <p className="friends-chat-muted">Loading messages…</p>
                    ) : messages.length === 0 ? (
                      <p className="friends-chat-muted">
                        No messages yet — say hi.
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
                              const pos = friendsChatBubblePosition(
                                idx,
                                group.messages.length,
                              );
                              const isLastInGroup =
                                idx === group.messages.length - 1;
                              const isLastMine =
                                group.mine && m.id === lastMineId;
                              const stamp = formatFriendsChatBubbleTime(
                                messageTime(m),
                              );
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
                                  {isLastInGroup && stamp ? (
                                    <span
                                      className={`friends-chat-receipt${
                                        group.mine ? " is-mine" : ""
                                      }`}
                                    >
                                      {stamp}
                                      {isLastMine ? " · Sent" : ""}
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
                    <label className="sr-only" htmlFor="dm-body">
                      Message
                    </label>
                    <input
                      id="dm-body"
                      type="text"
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
          <p className="hub-error" role="alert">
            {error}
          </p>
        ) : null}
      </main>
    </SiteChrome>
  );
}
