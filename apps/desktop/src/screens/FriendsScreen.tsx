import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  AVATAR_SILHOUETTE_SRC,
  formatSocialError,
  presenceStatusLabel,
  resolvePresence,
  trackBountyFriendInvite,
  type AuthSession,
  type FriendRow,
} from "@retro-gaming/shared";
import { useConvexFriends } from "../hooks/useConvexFriends";
import { friendAvatarSrc } from "../lib/avatars";
import { notifyFriendshipAccepted } from "../lib/notifications";

type Props = {
  session: AuthSession;
  onOpenChat: (peerUserId: string, label: string) => void;
  onFriendsCount?: (count: number) => void;
};

/**
 * Legacy friends page — kept for parity; shell uses FriendsChatPanel.
 * Convex-backed (same graph as web Messages / desktop Friends & Chat).
 */
export default function FriendsScreen({
  session,
  onOpenChat,
  onFriendsCount,
}: Props) {
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const userId = session.user.$id;
  const friendsApi = useConvexFriends({ enabled: true });
  const rows = friendsApi.friends;

  useEffect(() => {
    const accepted = rows.filter((r) => r.friendship.status === "accepted");
    onFriendsCount?.(accepted.length);
  }, [rows, onFriendsCount]);

  async function onAdd(e: FormEvent) {
    e.preventDefault();
    if (!username.trim()) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await friendsApi.sendRequest(username.trim());
      trackBountyFriendInvite(userId);
      setUsername("");
      setNotice("Friend request sent.");
    } catch (err) {
      setError(formatErr(err));
    } finally {
      setBusy(false);
    }
  }

  async function onRespond(
    friendshipId: string,
    status: "accepted" | "blocked",
  ) {
    const peerRow = rows.find((r) => r.friendship.id === friendshipId);
    const peerName =
      peerRow?.peer?.display_name ||
      peerRow?.peer?.username ||
      "your friend";
    setBusy(true);
    try {
      await friendsApi.respond(friendshipId, status);
      if (status === "accepted") {
        notifyFriendshipAccepted(
          userId,
          peerName,
          friendshipId,
          peerRow?.peerUserId,
        );
      }
    } catch (err) {
      setError(formatErr(err));
    } finally {
      setBusy(false);
    }
  }

  async function onCancel(friendshipId: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await friendsApi.cancel(friendshipId);
      setNotice("Friend request cancelled.");
    } catch (err) {
      setError(formatErr(err));
    } finally {
      setBusy(false);
    }
  }

  const pending = rows.filter(
    (r) =>
      r.friendship.status === "pending" &&
      r.friendship.addressee_id === userId,
  );
  const outgoing = rows.filter(
    (r) =>
      r.friendship.status === "pending" &&
      r.friendship.requester_id === userId,
  );
  const accepted = rows.filter((r) => r.friendship.status === "accepted");

  return (
    <div className="screen-pad animate-fade-up">
      <div className="mb-6">
        <p className="font-mono text-xs uppercase tracking-[0.28em] text-console-muted">
          Social
        </p>
        <h1 className="mt-1 font-display text-3xl font-semibold">
          Friends &amp; Chat
        </h1>
        <p className="mt-2 max-w-xl text-sm text-console-muted">
          Invite friends by username, accept requests, and open chat — invite
          lives here, not under System.
        </p>
      </div>

      <form className="mb-8 flex flex-wrap items-end gap-3" onSubmit={onAdd}>
        <label className="console-field min-w-[12rem] flex-1">
          <span>Invite by username</span>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="player_two"
            minLength={3}
            required
            aria-label="Invite friend by username"
            className="console-focusable"
            data-console-focus="friends-screen-add"
            data-osk="friends-screen-add"
            tabIndex={0}
          />
        </label>
        <button
          type="submit"
          className="console-cta console-focusable"
          disabled={busy}
          data-console-focus="friends-screen-send"
          tabIndex={0}
        >
          Invite friends
        </button>
        <button
          type="button"
          className="console-ghost-btn console-focusable"
          onClick={() => {
            setError(null);
            setNotice(
              friendsApi.loading ? "Loading friends…" : "Friends list is live.",
            );
          }}
          disabled={busy}
          data-console-focus="friends-screen-refresh"
          tabIndex={0}
        >
          Refresh
        </button>
      </form>

      {error && <p className="mb-4 text-sm text-console-danger">{error}</p>}
      {notice && <p className="mb-4 text-sm text-console-brand-bright">{notice}</p>}

      {pending.length > 0 && (
        <Section title="Incoming">
          {pending.map((row) => (
            <FriendCard
              key={row.friendship.id}
              row={row}
              trailing={
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="console-cta console-focusable"
                    disabled={busy}
                    data-console-focus={`friends-accept-${row.friendship.id}`}
                    tabIndex={0}
                    onClick={() => onRespond(row.friendship.id, "accepted")}
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    className="console-ghost-btn console-focusable"
                    disabled={busy}
                    data-console-focus={`friends-block-${row.friendship.id}`}
                    tabIndex={0}
                    onClick={() => onRespond(row.friendship.id, "blocked")}
                  >
                    Deny
                  </button>
                </div>
              }
            />
          ))}
        </Section>
      )}

      {outgoing.length > 0 && (
        <Section title="Outgoing" className="mt-6">
          {outgoing.map((row) => (
            <FriendCard
              key={row.friendship.id}
              row={row}
              trailing={
                <div className="flex items-center gap-2">
                  <span className="text-xs text-console-dim">Pending</span>
                  <button
                    type="button"
                    className="console-ghost-btn console-focusable"
                    disabled={busy}
                    data-console-focus={`friends-cancel-${row.friendship.id}`}
                    tabIndex={0}
                    onClick={() => void onCancel(row.friendship.id)}
                  >
                    Cancel
                  </button>
                </div>
              }
            />
          ))}
        </Section>
      )}

      <Section title="Online & friends" className="mt-6">
        {accepted.length === 0 ? (
          <div className="console-empty py-10">
            <p className="font-display text-lg">No friends yet</p>
            <p className="mt-2 text-sm text-console-muted">
              Add someone by username once they have signed up.
            </p>
          </div>
        ) : (
          accepted.map((row) => {
            const label =
              row.peer?.display_name ||
              row.peer?.username ||
              row.peerUserId.slice(0, 8);
            return (
              <FriendCard
                key={row.friendship.id}
                row={row}
                trailing={
                  <button
                    type="button"
                    className="console-ghost-btn console-focusable"
                    data-console-focus={`friends-chat-${row.friendship.id}`}
                    tabIndex={0}
                    onClick={() => onOpenChat(row.peerUserId, label)}
                  >
                    Message
                  </button>
                }
              />
            );
          })
        )}
      </Section>
    </div>
  );
}

function Section({
  title,
  children,
  className = "",
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={className}>
      <h2 className="mb-3 font-mono text-xs uppercase tracking-[0.28em] text-console-muted">
        {title}
      </h2>
      <div className="flex flex-col gap-2">{children}</div>
    </section>
  );
}

function FriendCard({
  row,
  trailing,
}: {
  row: FriendRow;
  trailing?: ReactNode;
}) {
  const name =
    row.peer?.display_name || row.peer?.username || row.peerUserId.slice(0, 8);
  const presence = row.peer
    ? resolvePresence(row.peer)
    : {
        status: "offline" as const,
        current_game_title: null,
        current_console: null,
        stale: false,
      };
  const status = presence.status;
  const statusLabel =
    status === "in_game" && presence.current_game_title
      ? `In Game · ${presence.current_game_title}`
      : presenceStatusLabel(status);
  const src = friendAvatarSrc(row.peer?.avatar_url);
  return (
    <div className="friend-row">
      <div
        className={`console-avatar is-circle friend-avatar-ring status-${status}`}
        data-status={status}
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
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-display font-semibold">{name}</p>
        <p className="mt-0.5 flex items-center gap-2 text-xs text-console-muted">
          <span className={`friend-status-pill status-${status}`}>
            {statusLabel}
          </span>
          {presence.status === "in_game" && presence.current_game_title
            ? ` · ${presence.current_game_title}`
            : ""}
        </p>
      </div>
      {trailing}
    </div>
  );
}

function formatErr(err: unknown): string {
  return formatSocialError(err, "Could not reach friends. Check your connection.");
}
