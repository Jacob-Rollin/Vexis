import { useEffect, useRef } from "react";
import type { ShellNotification } from "../lib/notifications";

type Props = {
  open: boolean;
  onClose: () => void;
  items: ShellNotification[];
  onOpened?: () => void;
  /** Jump to Friends & Chat page. */
  onOpenFriends?: () => void;
};

const KIND_LABEL: Record<ShellNotification["kind"], string> = {
  friend_request: "Friends",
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
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const openedRef = useRef(false);

  useEffect(() => {
    if (!open) {
      openedRef.current = false;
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
            className="notifications-rail-btn is-active"
            data-console-focus="notifications-rail-bell"
            aria-current="page"
            title="Notifications"
          >
            <span aria-hidden>🔔</span>
          </button>
          {onOpenFriends ? (
            <button
              type="button"
              className="notifications-rail-btn"
              data-console-focus="notifications-rail-friends"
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
              className="settings-close is-pointer-visible"
              data-console-focus="notifications-close"
              aria-label="Close notifications"
              onClick={onClose}
            >
              ×
            </button>
          </header>

          {items.length === 0 ? (
            <p className="notifications-panel-empty">
              You&apos;re all caught up. Friend requests, chats, invites, and
              Medal unlocks show here.
            </p>
          ) : (
            <ul className="notifications-list is-side">
              {items.slice(0, 16).map((item) => (
                <li key={item.id} className="notifications-item">
                  <span className="notifications-item-kind">
                    {KIND_LABEL[item.kind]}
                  </span>
                  <span className="notifications-item-title">{item.title}</span>
                  <span className="notifications-item-body">{item.body}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
