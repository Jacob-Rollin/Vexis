import { useEffect, useState, type FormEvent } from "react";
import {
  AVATAR_SILHOUETTE_SRC,
  appendDirectMessageCache,
  formatSocialError,
  isRealtimePollFallback,
  listDirectMessages,
  listFriends,
  messageFromRealtimePayload,
  sendDirectMessage,
  subscribeMessages,
  trackBountySquadChat,
  type AuthSession,
  type FriendRow,
  type Message,
} from "@retro-gaming/shared";
import { getAppwrite } from "../lib/appwrite";
import { friendAvatarSrc } from "../lib/avatars";

type Props = {
  session: AuthSession;
  initialPeerId?: string | null;
  initialPeerLabel?: string | null;
  onMedalUnlock?: (medalId: string) => void;
};

export default function ChatScreen({
  session,
  initialPeerId = null,
  initialPeerLabel = null,
  onMedalUnlock,
}: Props) {
  const userId = session.user.$id;
  const [friends, setFriends] = useState<FriendRow[]>([]);
  const [peerId, setPeerId] = useState<string | null>(initialPeerId);
  const [peerLabel, setPeerLabel] = useState<string>(initialPeerLabel ?? "");
  const [messages, setMessages] = useState<Message[]>([]);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialPeerId) {
      setPeerId(initialPeerId);
      setPeerLabel(initialPeerLabel ?? initialPeerId.slice(0, 8));
    }
  }, [initialPeerId, initialPeerLabel]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const clients = getAppwrite();
      if (!clients) {
        setError("Appwrite is not configured.");
        return;
      }
      try {
        const rows = await listFriends(clients, userId);
        if (!cancelled) {
          setFriends(rows.filter((r) => r.friendship.status === "accepted"));
        }
      } catch (err) {
        if (!cancelled) setError(formatErr(err));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    if (!peerId) {
      setMessages([]);
      return;
    }
    let cancelled = false;

    async function loadThread(showBusy: boolean) {
      const clients = getAppwrite();
      if (!clients) return;
      if (showBusy) {
        setBusy(true);
        setError(null);
      }
      try {
        const list = await listDirectMessages(clients, userId, peerId!);
        if (!cancelled) setMessages(list);
      } catch (err) {
        if (!cancelled && showBusy) {
          setError(formatErr(err));
          setMessages([]);
        }
      } finally {
        if (!cancelled && showBusy) setBusy(false);
      }
    }

    let lastFullLoadAt = 0;
    const loadTracked = async (showBusy: boolean) => {
      await loadThread(showBusy);
      lastFullLoadAt = Date.now();
    };
    void loadTracked(true);
    const clients = getAppwrite();
    const unsub = clients
      ? subscribeMessages(clients, (event) => {
          if (isRealtimePollFallback(event)) {
            if (Date.now() - lastFullLoadAt < 120_000) return;
            void loadTracked(false);
            return;
          }
          const msg = messageFromRealtimePayload(event.payload);
          if (!msg || !peerId) return;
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

  async function onSend(e: FormEvent) {
    e.preventDefault();
    if (!peerId) return;
    const text = body.trim();
    if (!text) {
      setError("Type a message before sending.");
      return;
    }
    const clients = getAppwrite();
    if (!clients) return;
    setBusy(true);
    setError(null);
    try {
      const msg = await sendDirectMessage(clients, userId, peerId, text);
      setMessages((prev) => [...prev, msg]);
      setBody("");
      trackBountySquadChat(userId);
      onMedalUnlock?.("sys_first_dm");
    } catch (err) {
      setError(formatErr(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="screen-pad animate-fade-up flex h-full min-h-0 flex-col">
      <div className="mb-4 shrink-0">
        <p className="font-mono text-xs uppercase tracking-[0.28em] text-console-muted">
          Messages
        </p>
        <h1 className="mt-1 font-display text-3xl font-semibold">Chat</h1>
      </div>

      <div className="chat-layout min-h-0 flex-1">
        <aside className="chat-peers">
          {friends.length === 0 ? (
            <p className="p-4 text-sm text-console-muted">
              No accepted friends yet. Add someone from Friends, then message
              them here.
            </p>
          ) : (
            friends.map((row) => {
              const label =
                row.peer?.display_name ||
                row.peer?.username ||
                row.peerUserId.slice(0, 8);
              const active = peerId === row.peerUserId;
              const src = friendAvatarSrc(row.peer?.avatar_url);
              return (
                <button
                  key={row.friendship.id}
                  type="button"
                  className={`chat-peer console-focusable ${active ? "is-active" : ""}`}
                  data-console-focus={`chat-peer-${row.peerUserId}`}
                  tabIndex={0}
                  onClick={() => {
                    setPeerId(row.peerUserId);
                    setPeerLabel(label);
                  }}
                >
                  <span className="console-avatar !h-9 !w-9 !text-sm">
                    <img
                      src={src}
                      alt=""
                      onError={(e) => {
                        const el = e.currentTarget;
                        if (el.dataset.avatarFallback === "1") return;
                        el.dataset.avatarFallback = "1";
                        el.src = AVATAR_SILHOUETTE_SRC;
                      }}
                    />
                  </span>
                  <span className="truncate text-sm font-medium">{label}</span>
                </button>
              );
            })
          )}
        </aside>

        <section className="chat-thread">
          {!peerId ? (
            <div className="console-empty flex-1">
              <p className="font-display text-lg">Select a conversation</p>
              <p className="mt-2 text-sm text-console-muted">
                DMs sync through Appwrite `messages` when you are signed in.
              </p>
            </div>
          ) : (
            <>
              <header className="border-b border-white/5 px-4 py-3 font-display font-semibold">
                {peerLabel}
              </header>
              <div className="chat-bubbles">
                {messages.length === 0 && !busy ? (
                  <p className="text-sm text-console-muted">
                    No messages yet — say hello.
                  </p>
                ) : (
                  messages.map((m) => {
                    const mine = m.sender_id === userId;
                    return (
                      <div
                        key={m.id}
                        className={`chat-bubble ${mine ? "is-mine" : ""}`}
                      >
                        {m.body}
                      </div>
                    );
                  })
                )}
              </div>
              <form className="chat-compose" onSubmit={onSend}>
                <input
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Write a message…"
                  maxLength={4096}
                  disabled={busy}
                  className="console-focusable"
                  data-console-focus="chat-compose"
                  data-osk="chat-compose"
                  tabIndex={0}
                />
                {/*
                  Keep Send in the spatial graph even when the draft is empty.
                  `disabled={!body.trim()}` used to drop it from pad harvest so
                  D-pad could never reach it (mouse-only). Validate in onSend.
                */}
                <button
                  type="submit"
                  className="console-cta console-focusable"
                  disabled={busy}
                  data-console-focus="chat-send"
                  tabIndex={0}
                >
                  Send
                </button>
              </form>
            </>
          )}
        </section>
      </div>

      {error && (
        <p className="mt-3 shrink-0 text-sm text-console-danger">{error}</p>
      )}
    </div>
  );
}

function formatErr(err: unknown): string {
  return formatSocialError(
    err,
    "Chat unavailable. Check your connection and try again.",
  );
}
