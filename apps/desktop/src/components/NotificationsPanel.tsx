import { useEffect, useRef, useState } from "react";
import {
  formatSocialError,
  MedalBadge,
  medalById,
  raBadgeUrl,
  synthesizeRaMedalEntry,
} from "@retro-gaming/shared";
import { displayAvatarSrc } from "../lib/avatars";
import { formatAbsolute, formatRelative } from "../lib/format";
import {
  medalIdFromNotification,
  type ShellNotification,
} from "../lib/notifications";

type Props = {
  open: boolean;
  onClose: () => void;
  items: ShellNotification[];
  onOpened?: () => void;
  /** Jump to Friends & Chat page. */
  onOpenFriends?: () => void;
  /** Accept or deny an incoming friend request from the bell panel. */
  onRespondFriendRequest?: (
    friendshipId: string,
    status: "accepted" | "blocked",
  ) => Promise<void>;
  /** Accept or decline a party session invite. */
  onRespondSessionInvite?: (
    inviteId: string,
    action: "accepted" | "declined",
    sessionId?: string | null,
  ) => Promise<void>;
};

const KIND_LABEL: Record<ShellNotification["kind"], string> = {
  friend_request: "Friends",
  friendship: "Friends",
  chat: "Chat",
  invite: "Invite",
  medal: "Medal",
};

/**
 * Xbox Guide–style notifications — right side panel + icon rail, not a popup.
 */
export default function NotificationsPanel({
  open,
  onClose,
  items,
  onOpened,
  onOpenFriends,
  onRespondFriendRequest,
  onRespondSessionInvite,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const openedRef = useRef(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      openedRef.current = false;
      setBusyId(null);
      setActionError(null);
      return;
    }
    if (!openedRef.current) {
      openedRef.current = true;
      onOpened?.();
    }
    const id = window.requestAnimationFrame(() => {
      ref.current
        ?.querySelector<HTMLElement>("[data-console-focus]")
        ?.focus();
    });
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => {
      window.cancelAnimationFrame(id);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose, onOpened]);

  async function respond(
    friendshipId: string,
    status: "accepted" | "blocked",
  ) {
    if (!onRespondFriendRequest) return;
    setBusyId(friendshipId);
    setActionError(null);
    try {
      await onRespondFriendRequest(friendshipId, status);
    } catch (err) {
      setActionError(
        formatSocialError(err, "Could not update request"),
      );
    } finally {
      setBusyId(null);
    }
  }

  async function respondInvite(
    inviteId: string,
    action: "accepted" | "declined",
    sessionId?: string | null,
  ) {
    if (!onRespondSessionInvite) return;
    setBusyId(inviteId);
    setActionError(null);
    try {
      await onRespondSessionInvite(inviteId, action, sessionId);
    } catch (err) {
      setActionError(
        formatSocialError(err, "Could not update invite"),
      );
    } finally {
      setBusyId(null);
    }
  }

  if (!open) return null;

  return (
    <div
      className="notifications-side-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Notifications"
      data-notifications-panel="true"
    >
      <button
        type="button"
        className="notifications-side-backdrop"
        aria-label="Close notifications"
        onClick={onClose}
      />
      <div className="notifications-side-panel" ref={ref}>
        <nav className="notifications-icon-rail" aria-label="Quick access">
          <button
            type="button"
            className="notifications-rail-btn is-active console-focusable"
            data-console-focus="notifications-rail-bell"
            tabIndex={0}
            aria-current="page"
            title="Notifications"
          >
            <span aria-hidden>🔔</span>
          </button>
          {onOpenFriends ? (
            <button
              type="button"
              className="notifications-rail-btn console-focusable"
              data-console-focus="notifications-rail-friends"
              tabIndex={0}
              title="Friends & Chat"
              onClick={onOpenFriends}
            >
              <span aria-hidden>👥</span>
            </button>
          ) : null}
        </nav>

        <div className="notifications-side-body">
          <header className="notifications-panel-head">
            <h2>Notifications</h2>
            <button
              type="button"
              className="settings-close is-pointer-visible console-focusable"
              data-console-focus="notifications-close"
              tabIndex={0}
              aria-label="Close notifications"
              onClick={onClose}
            >
              ×
            </button>
          </header>

          {actionError ? (
            <p className="notifications-panel-error" role="alert">
              {actionError}
            </p>
          ) : null}

          {items.length === 0 ? (
            <p className="notifications-panel-empty">
              You&apos;re all caught up. Friend requests, new friendships,
              chats, invites, and Medal unlocks show here.
            </p>
          ) : (
            <ul className="notifications-list is-side">
              {items.slice(0, 16).map((item) => {
                const friendshipId = item.friendshipId;
                const canRespond =
                  item.kind === "friend_request" &&
                  Boolean(friendshipId) &&
                  Boolean(onRespondFriendRequest);
                const inviteId = item.sessionInviteId;
                const canRespondInvite =
                  item.kind === "invite" &&
                  Boolean(inviteId) &&
                  Boolean(onRespondSessionInvite);
                const showSender =
                  Boolean(item.fromName) ||
                  item.kind === "chat" ||
                  item.kind === "friend_request";
                const senderSrc = displayAvatarSrc(item.fromAvatarUrl);
                const senderInitial = (
                  item.fromName ||
                  item.title ||
                  "?"
                ).slice(0, 1);
                const medalId = medalIdFromNotification(item);
                const medal =
                  item.kind === "medal"
                    ? medalId
                      ? medalById(medalId) ??
                        (/^ra-\d+$/i.test(medalId)
                          ? synthesizeRaMedalEntry(medalId)
                          : null)
                      : null
                    : medalId
                      ? medalById(medalId)
                      : undefined;
                const absolute = formatAbsolute(item.createdAt);
                return (
                  <li key={item.id} className="notifications-item">
                    <div className="notifications-item-main">
                      {item.kind === "medal" ? (
                        <MedalBadge
                          medalId={medal?.id ?? medalId ?? "medal"}
                          iconName={
                            item.iconName ??
                            medal?.icon_name ??
                            (/^ra-\d+$/i.test(medalId ?? "") ? "ra" : "medal")
                          }
                          tier={medal?.tier ?? "standard"}
                          size={20}
                          className="notifications-item-medal"
                          imageSrc={
                            item.badgeUrl
                              ? raBadgeUrl(item.badgeUrl)
                              : /^ra-\d+$/i.test(medalId ?? "")
                                ? raBadgeUrl(medalId!.replace(/^ra-/i, ""))
                                : null
                          }
                        />
                      ) : showSender ? (
                        <div
                          className="notifications-item-avatar console-avatar"
                          aria-hidden
                        >
                          {senderSrc ? (
                            <img src={senderSrc} alt="" />
                          ) : (
                            <span>{senderInitial.toUpperCase()}</span>
                          )}
                        </div>
                      ) : null}
                      <div className="notifications-item-copy">
                        <div className="notifications-item-meta">
                          <span className="notifications-item-kind">
                            {KIND_LABEL[item.kind]}
                          </span>
                          {item.createdAt ? (
                            <time
                              className="notifications-item-time"
                              dateTime={item.createdAt}
                              title={absolute || undefined}
                            >
                              {formatRelative(item.createdAt)}
                            </time>
                          ) : null}
                        </div>
                        <span className="notifications-item-title">
                          {item.title}
                        </span>
                        <span className="notifications-item-body">
                          {item.body}
                        </span>
                      </div>
                    </div>
                    {canRespond && friendshipId ? (
                      <div className="notifications-item-actions">
                        <button
                          type="button"
                          className="console-cta notifications-accept console-focusable"
                          data-console-focus={`notifications-accept-${friendshipId}`}
                          tabIndex={0}
                          disabled={busyId === friendshipId}
                          onClick={() =>
                            void respond(friendshipId, "accepted")
                          }
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          className="console-ghost-btn notifications-deny console-focusable"
                          data-console-focus={`notifications-deny-${friendshipId}`}
                          tabIndex={0}
                          disabled={busyId === friendshipId}
                          onClick={() => void respond(friendshipId, "blocked")}
                        >
                          Deny
                        </button>
                      </div>
                    ) : null}
                    {canRespondInvite && inviteId ? (
                      <div className="notifications-item-actions">
                        <button
                          type="button"
                          className="console-cta notifications-accept console-focusable"
                          data-console-focus={`notifications-invite-accept-${inviteId}`}
                          tabIndex={0}
                          disabled={busyId === inviteId}
                          onClick={() =>
                            void respondInvite(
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
                          className="console-ghost-btn notifications-deny console-focusable"
                          data-console-focus={`notifications-invite-decline-${inviteId}`}
                          tabIndex={0}
                          disabled={busyId === inviteId}
                          onClick={() =>
                            void respondInvite(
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
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
