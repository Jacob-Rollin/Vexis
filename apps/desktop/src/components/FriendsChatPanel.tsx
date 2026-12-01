import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  cancelFriendRequest,
  formatSocialError,
  listFriends,
  respondToFriendRequest,
  sendFriendRequest,
  type AuthSession,
  type FriendRow,
} from "@retro-gaming/shared";
import { getAppwrite } from "../lib/appwrite";
import { displayAvatarSrc } from "../lib/avatars";
import { listFavorites } from "../lib/favorites";
import type { ShellNotification } from "../lib/notifications";

export type FriendsPanelTab =
  | "notifications"
  | "favorites"
  | "friends"
  | "groups"
  | "recent";

type LocalGameLite = {
  id: string;
  title: string;
  coverArtUrl?: string | null;
  lastPlayedAt?: string | null;
};

type Props = {
  open: boolean;
  session: AuthSession;
  tab: FriendsPanelTab;
  onTabChange: (tab: FriendsPanelTab) => void;
  onClose: () => void;
  onOpenChat: (peerUserId: string, label: string) => void;
  onFriendsCount?: (count: number) => void;
  notifications: ShellNotification[];
  onNotificationsOpened?: () => void;
  /** Refresh shell notification inbox after Accept / Deny. */
  onNotificationsRefresh?: () => void;
  /**
   * Optional shell-owned Accept / Deny (medals, SFX, hints).
   * When set, replaces the panel’s local respondToFriendRequest path.
   */
  onRespondFriendRequest?: (
    friendshipId: string,
    status: "accepted" | "blocked",
  ) => Promise<void>;
  /** Accept / Decline a party session invite → join pipeline. */
  onRespondSessionInvite?: (
    inviteId: string,
    action: "accepted" | "declined",
    sessionId?: string | null,
  ) => Promise<void>;
  /**
   * When the host has an active netplay session, invite accepted friends
   * into the current lobby (not a friend-request).
   */
  activeSessionId?: string | null;
  activeGameTitle?: string | null;
  onInviteToSession?: (peerUserId: string, label: string) => Promise<void>;
  games?: LocalGameLite[];
  onOpenGame?: (gameId: string) => void;
};

const TABS: { id: FriendsPanelTab; label: string }[] = [
  { id: "notifications", label: "Notifications" },
  { id: "favorites", label: "Favorites" },
  { id: "friends", label: "Friends" },
  { id: "groups", label: "Groups" },
  { id: "recent", label: "Recent" },
];

/**
 * Xbox-style right Friends & Chat panel — blurs the shell underneath.
 * Invite lives on the Friends tab (not System).
 */
export default function FriendsChatPanel({
  open,
  session,
  tab,
  onTabChange,
  onClose,
  onOpenChat,
  onFriendsCount,
  notifications,
  onNotificationsOpened,
  onNotificationsRefresh,
  onRespondFriendRequest,
  onRespondSessionInvite,
  activeSessionId = null,
  activeGameTitle = null,
  onInviteToSession,
  games = [],
  onOpenGame,
}: Props) {
  const panelRef = useRef<HTMLDivElement>(null);
  const openedRef = useRef(false);
  const lastFocusTabRef = useRef<FriendsPanelTab | null>(null);
  const onCloseRef = useRef(onClose);
  const onNotificationsOpenedRef = useRef(onNotificationsOpened);
  const onFriendsCountRef = useRef(onFriendsCount);
  const onNotificationsRefreshRef = useRef(onNotificationsRefresh);
  const onRespondFriendRequestRef = useRef(onRespondFriendRequest);
  onCloseRef.current = onClose;
  onNotificationsOpenedRef.current = onNotificationsOpened;
  onFriendsCountRef.current = onFriendsCount;
  onNotificationsRefreshRef.current = onNotificationsRefresh;
  onRespondFriendRequestRef.current = onRespondFriendRequest;

  const [rows, setRows] = useState<FriendRow[]>([]);
  const [username, setUsername] = useState("");
  /** True only while a user-initiated mutation runs — never for quiet list refresh. */
  const [actionBusy, setActionBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const userId = session.user.$id;

  async function refresh() {
    const clients = getAppwrite();
    if (!clients) {
      setError("Appwrite is not configured.");
      return;
    }
    // Do NOT toggle actionBusy here — disabling Invite/Accept on every pad
    // re-render (or tab refresh) flashes focus and drops them from the graph.
    setError(null);
    try {
      const list = await listFriends(clients, userId);
      setRows(list);
      const accepted = list.filter((r) => r.friendship.status === "accepted");
      onFriendsCountRef.current?.(accepted.length);
    } catch (err) {
      setError(formatErr(err));
      setRows([]);
      onFriendsCountRef.current?.(0);
    }
  }

  // Load friends when the panel opens or the Friends tab is selected.
  // Deliberately ignore parent callback identity — shell re-renders on every
  // pad move, and unstable props used to re-fire refresh + steal focus.
  useEffect(() => {
    if (!open) {
      openedRef.current = false;
      lastFocusTabRef.current = null;
      return;
    }
    const firstOpen = !openedRef.current;
    if (firstOpen) {
      openedRef.current = true;
      if (tab === "notifications") onNotificationsOpenedRef.current?.();
    }
    void refresh();
  }, [open, tab, userId]); // eslint-disable-line react-hooks/exhaustive-deps -- refresh uses refs

  // Initial focus only on open / tab change — never on parent re-render.
  useEffect(() => {
    if (!open) return;
    if (lastFocusTabRef.current === tab) return;
    lastFocusTabRef.current = tab;
    const id = window.requestAnimationFrame(() => {
      panelRef.current
        ?.querySelector<HTMLElement>("[data-console-focus]")
        ?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, [open, tab]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onCloseRef.current();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    if (open && tab === "notifications") onNotificationsOpenedRef.current?.();
  }, [open, tab]);

  async function onAdd(e: FormEvent) {
    e.preventDefault();
    const clients = getAppwrite();
    if (!clients) return;
    setActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      await sendFriendRequest(clients, userId, username);
      setUsername("");
      setNotice("Friend request sent.");
      await refresh();
    } catch (err) {
      setError(formatErr(err));
    } finally {
      setActionBusy(false);
    }
  }

  async function onRespond(
    friendshipId: string,
    status: "accepted" | "blocked",
  ) {
    setActionBusy(true);
    setError(null);
    try {
      if (onRespondFriendRequestRef.current) {
        await onRespondFriendRequestRef.current(friendshipId, status);
      } else {
        const clients = getAppwrite();
        if (!clients) return;
        await respondToFriendRequest(clients, friendshipId, status);
        onNotificationsRefreshRef.current?.();
      }
      await refresh();
      setNotice(
        status === "accepted" ? "Friend request accepted." : "Request denied.",
      );
    } catch (err) {
      setError(formatErr(err));
    } finally {
      setActionBusy(false);
    }
  }

  async function onCancel(friendshipId: string) {
    const clients = getAppwrite();
    if (!clients) return;
    setActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      await cancelFriendRequest(clients, friendshipId, userId);
      setNotice("Friend request cancelled.");
      await refresh();
    } catch (err) {
      setError(formatErr(err));
    } finally {
      setActionBusy(false);
    }
  }

  if (!open) return null;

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
  const favoriteIds = listFavorites(userId);
  const favoriteGames = games.filter((g) => favoriteIds.includes(g.id));
  const recentGames = [...games]
    .filter((g) => g.lastPlayedAt)
    .sort((a, b) =>
      String(b.lastPlayedAt).localeCompare(String(a.lastPlayedAt)),
    )
    .slice(0, 12);

  return (
    <div
      className="friends-chat-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Friends & Chat"
      data-friends-chat-panel="true"
    >
      <button
        type="button"
        className="friends-chat-backdrop"
        aria-label="Close Friends & Chat"
        onClick={onClose}
      />
      <div className="friends-chat-panel" ref={panelRef}>
        <header className="friends-chat-head">
          <div>
            <p className="friends-chat-kicker">Social</p>
            <h2 className="friends-chat-title">Friends &amp; Chat</h2>
          </div>
          <button
            type="button"
            className="friends-chat-close"
            data-console-focus="friends-panel-close"
            onClick={onClose}
          >
            Close
          </button>
        </header>

        <nav className="friends-chat-tabs" aria-label="Friends sections">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`friends-chat-tab ${tab === t.id ? "is-active" : ""}`}
              data-console-focus={`friends-tab-${t.id}`}
              aria-current={tab === t.id ? "page" : undefined}
              onClick={() => onTabChange(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>

        <div className="friends-chat-body">
          {tab === "notifications" ? (
            <NotificationsBody
              items={notifications}
              busy={actionBusy}
              onRespond={onRespond}
              onRespondInvite={onRespondSessionInvite}
            />
          ) : null}

          {tab === "favorites" ? (
            <GamesListBody
              emptyTitle="No favorites yet"
              emptyHint="Star games from Library or Game Detail to pin them here."
              games={favoriteGames}
              onOpenGame={onOpenGame}
              focusPrefix="friends-fav"
            />
          ) : null}

          {tab === "friends" ? (
            <div className="friends-chat-friends">
              <form className="friends-invite-row" onSubmit={onAdd}>
                <label className="friends-invite-field">
                  <span>Invite by username</span>
                  <input
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="player_two"
                    minLength={3}
                    required
                    aria-label="Invite friend by username"
                    data-console-focus="friends-panel-add"
                    data-osk="friends-panel-add"
                  />
                </label>
                <button
                  type="submit"
                  className="console-cta friends-invite-send console-focusable"
                  disabled={actionBusy}
                  data-console-focus="friends-panel-send"
                  tabIndex={0}
                >
                  Invite friends
                </button>
                <button
                  type="button"
                  className="console-ghost-btn friends-invite-refresh console-focusable"
                  onClick={() => void refresh()}
                  disabled={actionBusy}
                  data-console-focus="friends-panel-refresh"
                  tabIndex={0}
                >
                  Refresh
                </button>
              </form>

              {error ? (
                <p className="friends-chat-msg is-error">{error}</p>
              ) : null}
              {notice ? (
                <p className="friends-chat-msg is-notice">{notice}</p>
              ) : null}

              {pending.length > 0 ? (
                <Section title="Incoming">
                  {pending.map((row) => (
                    <FriendCard
                      key={row.friendship.id}
                      row={row}
                      trailing={
                        <div className="friends-chat-actions">
                          <button
                            type="button"
                            className="console-cta console-focusable"
                            disabled={actionBusy}
                            data-console-focus={`friends-panel-accept-${row.friendship.id}`}
                            tabIndex={0}
                            onClick={() =>
                              onRespond(row.friendship.id, "accepted")
                            }
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            className="console-ghost-btn console-focusable"
                            disabled={actionBusy}
                            data-console-focus={`friends-panel-block-${row.friendship.id}`}
                            tabIndex={0}
                            onClick={() =>
                              onRespond(row.friendship.id, "blocked")
                            }
                          >
                            Deny
                          </button>
                        </div>
                      }
                    />
                  ))}
                </Section>
              ) : null}

              {outgoing.length > 0 ? (
                <Section title="Outgoing">
                  {outgoing.map((row) => (
                    <FriendCard
                      key={row.friendship.id}
                      row={row}
                      trailing={
                        <div className="friends-chat-actions">
                          <span className="friends-chat-pending">Pending</span>
                          <button
                            type="button"
                            className="console-ghost-btn console-focusable"
                            disabled={actionBusy}
                            data-console-focus={`friends-panel-cancel-${row.friendship.id}`}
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
              ) : null}

              {activeSessionId && onInviteToSession ? (
                <p className="friends-chat-msg is-notice" role="status">
                  Playing{activeGameTitle ? ` ${activeGameTitle}` : ""} — invite
                  a friend to join your netplay lobby. A/Confirm · B/Back.
                  N64 delay netplay can desync more than NES/SNES/Genesis/GB
                  family; PSP/PS1 stay off the allowlist.
                </p>
              ) : null}

              <Section title="Online & friends">
                {accepted.length === 0 ? (
                  <div className="console-empty friends-chat-empty">
                    <p className="font-display text-lg">No friends yet</p>
                    <p className="mt-2 text-sm text-console-muted">
                      Add someone by username once they have a Vexis profile.
                      Invite lives here, not under System.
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
                          <div className="friends-chat-actions">
                            {activeSessionId && onInviteToSession ? (
                              <button
                                type="button"
                                className="console-cta console-focusable"
                                disabled={actionBusy}
                                data-console-focus={`friends-panel-invite-game-${row.friendship.id}`}
                                tabIndex={0}
                                onClick={() => {
                                  setActionBusy(true);
                                  setError(null);
                                  void onInviteToSession(row.peerUserId, label)
                                    .then(() => {
                                      setNotice(`Invited ${label} to play`);
                                    })
                                    .catch((err) => {
                                      setError(formatErr(err));
                                    })
                                    .finally(() => setActionBusy(false));
                                }}
                              >
                                Invite to game
                              </button>
                            ) : null}
                            <button
                              type="button"
                              className="console-ghost-btn console-focusable"
                              data-console-focus={`friends-panel-chat-${row.friendship.id}`}
                              tabIndex={0}
                              onClick={() => onOpenChat(row.peerUserId, label)}
                            >
                              Message
                            </button>
                          </div>
                        }
                      />
                    );
                  })
                )}
              </Section>
            </div>
          ) : null}

          {tab === "groups" ? (
            <div className="console-empty friends-chat-empty">
              <p className="font-display text-lg">No groups yet</p>
              <p className="mt-2 text-sm text-console-muted">
                Party and club groups will show up here when available.
              </p>
            </div>
          ) : null}

          {tab === "recent" ? (
            <GamesListBody
              emptyTitle="No recent activity"
              emptyHint="Games you jump back into will appear here."
              games={recentGames}
              onOpenGame={onOpenGame}
              focusPrefix="friends-recent"
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}

const KIND_LABEL: Record<ShellNotification["kind"], string> = {
  friend_request: "Friends",
  chat: "Chat",
  invite: "Invite",
  medal: "Medal",
};

function NotificationsBody({
  items,
  busy,
  onRespond,
  onRespondInvite,
}: {
  items: ShellNotification[];
  busy: boolean;
  onRespond: (
    friendshipId: string,
    status: "accepted" | "blocked",
  ) => void | Promise<void>;
  onRespondInvite?: (
    inviteId: string,
    action: "accepted" | "declined",
    sessionId?: string | null,
  ) => Promise<void>;
}) {
  if (items.length === 0) {
    return (
      <div className="console-empty friends-chat-empty">
        <p className="font-display text-lg">You're all caught up</p>
        <p className="mt-2 text-sm text-console-muted">
          Friend requests, chats, and party invites will land here.
        </p>
      </div>
    );
  }
  return (
    <ul className="friends-chat-notify-list">
      {items.map((item) => {
        const friendshipId =
          item.friendshipId ||
          (item.kind === "friend_request" && item.id.startsWith("friend-")
            ? item.id.slice("friend-".length)
            : null);
        const canRespondFriend =
          item.kind === "friend_request" && Boolean(friendshipId);
        const inviteId = item.sessionInviteId;
        const canRespondInvite =
          item.kind === "invite" &&
          Boolean(inviteId) &&
          Boolean(onRespondInvite);

        const showSender =
          Boolean(item.fromName) ||
          item.kind === "chat" ||
          item.kind === "friend_request";
        const senderSrc = displayAvatarSrc(item.fromAvatarUrl);
        const senderInitial = (item.fromName || item.title || "?").slice(0, 1);

        return (
          <li key={item.id} className="friends-chat-notify-item">
            <div
              className="friends-chat-notify-row"
              data-console-focus={
                canRespondFriend || canRespondInvite
                  ? undefined
                  : `friends-notify-${item.id}`
              }
              tabIndex={canRespondFriend || canRespondInvite ? undefined : 0}
            >
              <div className="friends-chat-notify-main">
                {showSender ? (
                  <div className="friends-chat-notify-avatar console-avatar" aria-hidden>
                    {senderSrc ? (
                      <img src={senderSrc} alt="" />
                    ) : (
                      <span>{senderInitial.toUpperCase()}</span>
                    )}
                  </div>
                ) : null}
                <div className="friends-chat-notify-copy">
                  <span className="friends-chat-notify-kind">
                    {KIND_LABEL[item.kind]}
                  </span>
                  <span className="friends-chat-notify-title">{item.title}</span>
                  {item.body ? (
                    <span className="friends-chat-notify-body">{item.body}</span>
                  ) : null}
                </div>
              </div>
              {canRespondFriend && friendshipId ? (
                <div className="friends-chat-notify-actions">
                  <button
                    type="button"
                    className="console-cta"
                    disabled={busy}
                    data-console-focus={`friends-notify-accept-${friendshipId}`}
                    onClick={() => void onRespond(friendshipId, "accepted")}
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    className="console-ghost-btn"
                    disabled={busy}
                    data-console-focus={`friends-notify-deny-${friendshipId}`}
                    onClick={() => void onRespond(friendshipId, "blocked")}
                  >
                    Deny
                  </button>
                </div>
              ) : null}
              {canRespondInvite && inviteId && onRespondInvite ? (
                <div className="friends-chat-notify-actions">
                  <button
                    type="button"
                    className="console-cta"
                    disabled={busy}
                    data-console-focus={`friends-notify-invite-accept-${inviteId}`}
                    onClick={() =>
                      void onRespondInvite(
                        inviteId,
                        "accepted",
                        item.sessionId,
                      )
                    }
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    className="console-ghost-btn"
                    disabled={busy}
                    data-console-focus={`friends-notify-invite-decline-${inviteId}`}
                    onClick={() =>
                      void onRespondInvite(
                        inviteId,
                        "declined",
                        item.sessionId,
                      )
                    }
                  >
                    Decline
                  </button>
                </div>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function GamesListBody({
  games,
  emptyTitle,
  emptyHint,
  onOpenGame,
  focusPrefix,
}: {
  games: LocalGameLite[];
  emptyTitle: string;
  emptyHint: string;
  onOpenGame?: (gameId: string) => void;
  focusPrefix: string;
}) {
  if (games.length === 0) {
    return (
      <div className="console-empty friends-chat-empty">
        <p className="font-display text-lg">{emptyTitle}</p>
        <p className="mt-2 text-sm text-console-muted">{emptyHint}</p>
      </div>
    );
  }
  return (
    <ul className="friends-chat-game-list">
      {games.map((g) => (
        <li key={g.id}>
          <button
            type="button"
            className="friends-chat-game-row"
            data-console-focus={`${focusPrefix}-${g.id}`}
            onClick={() => onOpenGame?.(g.id)}
          >
            <span className="friends-chat-game-cover" aria-hidden>
              {g.coverArtUrl ? <img src={g.coverArtUrl} alt="" /> : null}
            </span>
            <span className="friends-chat-game-title">{g.title}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="friends-chat-section">
      <h3 className="friends-chat-section-title">{title}</h3>
      <div className="friends-chat-section-list">{children}</div>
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
  const status = row.peer?.status ?? "offline";
  const src = displayAvatarSrc(row.peer?.avatar_url);
  return (
    <div className="friend-row">
      <div className="console-avatar">
        {src ? (
          <img src={src} alt="" />
        ) : (
          <span>{name.slice(0, 1).toUpperCase()}</span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-display font-semibold">{name}</p>
        <p className="mt-0.5 flex items-center gap-2 text-xs text-console-muted">
          <span className={`console-status-dot status-${status}`} />
          {status.replace("_", " ")}
          {row.peer?.current_game_title
            ? ` · ${row.peer.current_game_title}`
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
