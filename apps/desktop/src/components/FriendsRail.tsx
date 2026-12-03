import { useEffect, useState, type FormEvent } from "react";
import {
  AVATAR_SILHOUETTE_SRC,
  VxProfileHeader,
  cancelFriendRequest,
  formatSocialError,
  isRealtimePollFallback,
  friendsCacheFresh,
  listFriends,
  patchFriendsCacheFromProfileDoc,
  respondToFriendRequest,
  sendFriendRequest,
  subscribeProfiles,
  trackBountyFriendInvite,
  type AuthSession,
  type FriendRow,
} from "@retro-gaming/shared";
import { getAppwrite } from "../lib/appwrite";
import { friendAvatarSrc } from "../lib/avatars";
import { copyText, formatGamertag } from "../lib/identity";
import { notifyFriendshipAccepted } from "../lib/notifications";

type Props = {
  session: AuthSession;
  onOpenChat: (peerUserId: string, label: string) => void;
  onFriendsCount?: (count: number) => void;
  onMedalUnlock?: (medalId: string) => void;
  /** When true, render as Guide overlay body (no permanent left rail chrome). */
  overlay?: boolean;
};

export default function FriendsRail({
  session,
  onOpenChat,
  onFriendsCount,
  onMedalUnlock,
  overlay = false,
}: Props) {
  const [rows, setRows] = useState<FriendRow[]>([]);
  const [username, setUsername] = useState("");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const userId = session.user.$id;
  const myTag = formatGamertag(
    session.profile?.username || session.profile?.display_name,
    userId,
  );

  async function refresh(opts?: { force?: boolean }) {
    const clients = getAppwrite();
    if (!clients) {
      setError("Appwrite offline");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const list = await listFriends(clients, userId, opts);
      setRows(list);
      const accepted = list.filter((r) => r.friendship.status === "accepted");
      onFriendsCount?.(accepted.length);
    } catch (err) {
      setError(formatErr(err));
      setRows([]);
      onFriendsCount?.(0);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void refresh();
    const clients = getAppwrite();
    if (!clients) return;
    // Presence patches peer rows in-memory — do not re-list friendships.
    const unsub = subscribeProfiles(clients, (event) => {
      if (isRealtimePollFallback(event)) {
        // Poll only when TTL expired — never force a graph re-list.
        if (!friendsCacheFresh(userId)) void refresh();
        return;
      }
      const patched = patchFriendsCacheFromProfileDoc(event.payload);
      if (patched) {
        setRows(patched);
        onFriendsCount?.(
          patched.filter((r) => r.friendship.status === "accepted").length,
        );
        return;
      }
      // Non-peer profile events: ignore while cache is warm.
      if (!friendsCacheFresh(userId)) void refresh();
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  async function onAdd(e: FormEvent) {
    e.preventDefault();
    const clients = getAppwrite();
    if (!clients) return;
    setBusy(true);
    setError(null);
    try {
      await sendFriendRequest(clients, userId, username);
      trackBountyFriendInvite(userId);
      setUsername("");
      await refresh({ force: true });
      onMedalUnlock?.("sys_first_friend");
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
    const clients = getAppwrite();
    if (!clients) return;
    const peerRow = rows.find((r) => r.friendship.id === friendshipId);
    const peerName =
      peerRow?.peer?.display_name ||
      peerRow?.peer?.username ||
      "your friend";
    setBusy(true);
    try {
      await respondToFriendRequest(clients, friendshipId, status);
      if (status === "accepted") {
        notifyFriendshipAccepted(
          userId,
          peerName,
          friendshipId,
          peerRow?.peerUserId,
        );
        onMedalUnlock?.("sys_first_friend");
      }
      await refresh({ force: true });
    } finally {
      setBusy(false);
    }
  }

  async function onCancel(friendshipId: string) {
    const clients = getAppwrite();
    if (!clients) return;
    setBusy(true);
    setError(null);
    try {
      await cancelFriendRequest(clients, friendshipId, userId);
      await refresh({ force: true });
    } catch (err) {
      setError(formatErr(err));
    } finally {
      setBusy(false);
    }
  }

  async function copyId() {
    try {
      await copyText(myTag);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setError("Could not copy");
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
  const q = query.trim().toLowerCase();
  const filtered = accepted.filter((row) => {
    if (!q) return true;
    const name =
      row.peer?.display_name || row.peer?.username || row.peerUserId;
    return name.toLowerCase().includes(q);
  });
  const online = filtered.filter(
    (r) => r.peer?.status === "online" || r.peer?.status === "in_game",
  );
  const offline = filtered.filter(
    (r) => !r.peer || r.peer.status === "offline",
  );

  return (
    <aside
      className={`friends-rail ${overlay ? "is-overlay" : ""}`}
      aria-label="Friends"
    >
      <div className="friends-rail-head">
        {!overlay && <h2>Friends</h2>}
        <button
          type="button"
          className="friends-rail-id console-focusable"
          data-console-focus="friends-copy-id"
          tabIndex={0}
          onClick={() => void copyId()}
          title="Copy Vexis ID"
        >
          {copied ? "Copied" : myTag}
        </button>
      </div>

      <form className="friends-rail-add" onSubmit={onAdd}>
        <input
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="Add by username"
          minLength={3}
          required
          disabled={busy}
          aria-label="Add friend by username"
          className="console-focusable"
          data-console-focus="friends-add-input"
          data-osk="friends-add"
          tabIndex={0}
        />
        <button
          type="submit"
          className="console-cta friends-rail-add-btn console-focusable"
          data-console-focus="friends-add-submit"
          tabIndex={0}
          disabled={busy}
        >
          +
        </button>
      </form>

      <label className="friends-rail-search">
        <span className="sr-only">Search friends</span>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search friends"
          aria-label="Search friends"
          className="console-focusable"
          data-console-focus="friends-search"
          data-osk="friends-search"
          tabIndex={0}
        />
      </label>

      {error && <p className="friends-rail-error">{error}</p>}

      <div className="friends-rail-list">
        {pending.length > 0 && (
          <div className="friends-rail-group">
            <p className="friends-rail-label">Requests</p>
            {pending.map((row) => {
              const name =
                row.peer?.display_name ||
                row.peer?.username ||
                row.peerUserId.slice(0, 8);
              return (
                <div key={row.friendship.id} className="friends-rail-row">
                  <FriendAvatar row={row} name={name} />
                  <div className="friends-rail-meta">
                    <span className="friends-rail-name">{name}</span>
                    <div className="friends-rail-actions">
                      <button
                        type="button"
                        className="console-focusable"
                        data-console-focus={`friends-accept-${row.friendship.id}`}
                        tabIndex={0}
                        onClick={() => onRespond(row.friendship.id, "accepted")}
                        disabled={busy}
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        className="console-focusable"
                        data-console-focus={`friends-block-${row.friendship.id}`}
                        tabIndex={0}
                        onClick={() => onRespond(row.friendship.id, "blocked")}
                        disabled={busy}
                      >
                        Deny
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {outgoing.length > 0 && (
          <div className="friends-rail-group">
            <p className="friends-rail-label">Outgoing</p>
            {outgoing.map((row) => {
              const name =
                row.peer?.display_name ||
                row.peer?.username ||
                row.peerUserId.slice(0, 8);
              return (
                <div key={row.friendship.id} className="friends-rail-row">
                  <FriendAvatar row={row} name={name} />
                  <div className="friends-rail-meta">
                    <span className="friends-rail-name">{name}</span>
                    <div className="friends-rail-actions">
                      <span className="friends-rail-status">Pending</span>
                      <button
                        type="button"
                        className="console-focusable"
                        data-console-focus={`friends-cancel-${row.friendship.id}`}
                        tabIndex={0}
                        onClick={() => void onCancel(row.friendship.id)}
                        disabled={busy}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="friends-rail-group">
          <p className="friends-rail-label">
            Online · {online.length}
          </p>
          {online.length === 0 ? (
            <p className="friends-rail-empty">No friends online</p>
          ) : (
            online.map((row) => (
              <FriendRowButton
                key={row.friendship.id}
                row={row}
                onOpenChat={onOpenChat}
              />
            ))
          )}
        </div>

        <div className="friends-rail-group">
          <p className="friends-rail-label">Offline · {offline.length}</p>
          {offline.map((row) => (
            <FriendRowButton
              key={row.friendship.id}
              row={row}
              onOpenChat={onOpenChat}
            />
          ))}
          {accepted.length === 0 && (
            <p className="friends-rail-empty">
              Add friends by username. Your Vexis ID is copyable above.
            </p>
          )}
        </div>
      </div>
    </aside>
  );
}

function FriendAvatar({ row }: { row: FriendRow; name: string }) {
  const status = row.peer?.status ?? "offline";
  const src = friendAvatarSrc(row.peer?.avatar_url);
  return (
    <div className="friends-rail-avatar">
      <img
        src={src}
        alt=""
        onError={(e) => {
          // Never swap in avatar-01 — that looks like the wrong friend pick.
          const el = e.currentTarget;
          if (el.dataset.avatarFallback === "1") return;
          el.dataset.avatarFallback = "1";
          el.src = AVATAR_SILHOUETTE_SRC;
        }}
      />
      <span className={`friends-rail-dot status-${status}`} />
    </div>
  );
}

function FriendRowButton({
  row,
  onOpenChat,
}: {
  row: FriendRow;
  onOpenChat: (peerUserId: string, label: string) => void;
}) {
  const name =
    row.peer?.display_name || row.peer?.username || row.peerUserId.slice(0, 8);
  const status = row.peer?.status ?? "offline";
  const detail =
    row.peer?.current_game_title ||
    status.replace("_", " ");

  return (
    <button
      type="button"
      className="friends-rail-row is-button console-focusable"
      data-console-focus={`friends-row-${row.friendship.id}`}
      tabIndex={0}
      onClick={() => onOpenChat(row.peerUserId, name)}
    >
      <FriendAvatar row={row} name={name} />
      <span className="friends-rail-meta">
        <span className="friends-rail-name">{name}</span>
        <span className="friends-rail-status">{detail}</span>
        <VxProfileHeader
          compact
          displayName={name}
          vxScore={row.peer?.vx_score ?? 0}
          syncLevel={row.peer?.sync_level ?? 1}
          className="friends-rail-vx"
        />
      </span>
    </button>
  );
}

function formatErr(err: unknown): string {
  return formatSocialError(err, "Friends unavailable");
}
