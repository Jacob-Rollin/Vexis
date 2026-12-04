import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery } from "convex/react";
import {
  AVATAR_SILHOUETTE_SRC,
  formatSocialError,
  trackBountySquadChat,
  type AuthSession,
  type Message,
} from "@retro-gaming/shared";
import { api } from "../../../../convex/_generated/api";
import { useConvexFriends } from "../hooks/useConvexFriends";
import { friendAvatarSrc } from "../lib/avatars";

type Props = {
  session: AuthSession;
  initialPeerId?: string | null;
  initialPeerLabel?: string | null;
  onMedalUnlock?: (medalId: string) => void;
};

/**
 * Legacy Chat nav fallback — same Convex friends + DMs as FriendsChatPanel.
 */
export default function ChatScreen({
  session,
  initialPeerId = null,
  initialPeerLabel = null,
  onMedalUnlock,
}: Props) {
  const userId = session.user.$id;
  const friendsApi = useConvexFriends({ enabled: true });
  const friends = friendsApi.friends.filter(
    (r) => r.friendship.status === "accepted",
  );
  const [peerId, setPeerId] = useState<string | null>(initialPeerId);
  const [peerLabel, setPeerLabel] = useState<string>(initialPeerLabel ?? "");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendDm = useMutation(api.messages.send);
  const markRead = useMutation(api.messages.markThreadRead);
  const threadMessages = useQuery(
    api.messages.listWithPeer,
    peerId ? { peerUserId: peerId as never, limit: 50 } : "skip",
  );

  const messages: Message[] = useMemo(() => {
    if (!peerId || !threadMessages) return [];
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
  }, [threadMessages, peerId]);

  useEffect(() => {
    if (initialPeerId) {
      setPeerId(initialPeerId);
      setPeerLabel(initialPeerLabel ?? initialPeerId.slice(0, 8));
    }
  }, [initialPeerId, initialPeerLabel]);

  useEffect(() => {
    if (!peerId) return;
    void markRead({ peerUserId: peerId as never }).catch(() => undefined);
  }, [peerId, markRead]);

  async function onSend(e: FormEvent) {
    e.preventDefault();
    if (!peerId) return;
    const text = body.trim();
    if (!text) {
      setError("Type a message before sending.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await sendDm({ peerUserId: peerId as never, body: text });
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
          {friendsApi.loading ? (
            <p className="p-4 text-sm text-console-muted">Loading friends…</p>
          ) : friends.length === 0 ? (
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
                  className={`chat-peer console-focusable${active ? " is-active" : ""}`}
                  data-console-focus={`chat-peer-${row.friendship.id}`}
                  tabIndex={0}
                  onClick={() => {
                    setPeerId(row.peerUserId);
                    setPeerLabel(label);
                    setError(null);
                  }}
                >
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
                  <span>{label}</span>
                </button>
              );
            })
          )}
        </aside>

        <section className="chat-thread">
          {!peerId ? (
            <div className="console-empty py-16">
              <p className="font-display text-lg">Pick a friend</p>
              <p className="mt-2 text-sm text-console-muted">
                Select someone from the list to open the thread.
              </p>
            </div>
          ) : (
            <>
              <header className="chat-thread-head">
                <h2 className="font-display text-xl font-semibold">
                  {peerLabel}
                </h2>
              </header>
              <div className="chat-bubbles">
                {messages.length === 0 ? (
                  <p className="p-4 text-sm text-console-muted">
                    No messages yet — say hi.
                  </p>
                ) : (
                  messages.map((m) => {
                    const mine = m.sender_id === userId;
                    return (
                      <div
                        key={m.id}
                        className={`chat-bubble${mine ? " is-mine" : ""}`}
                      >
                        <p>{m.body}</p>
                      </div>
                    );
                  })
                )}
              </div>
              <form className="chat-compose" onSubmit={onSend}>
                <input
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Message…"
                  disabled={busy}
                  className="console-focusable"
                  data-console-focus="chat-compose"
                  data-osk="chat-compose"
                  tabIndex={0}
                  aria-label="Message"
                />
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
          {error && (
            <p className="mt-2 px-4 text-sm text-console-danger">{error}</p>
          )}
        </section>
      </div>
    </div>
  );
}

function formatErr(err: unknown): string {
  return formatSocialError(err, "Could not send message.");
}
