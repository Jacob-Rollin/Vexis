import { useEffect, useRef } from "react";
import type { ShellNotification } from "../lib/notifications";

type Props = {
  open: boolean;
  onClose: () => void;
  items: ShellNotification[];
  onOpened?: () => void;
};

const KIND_LABEL: Record<ShellNotification["kind"], string> = {
  friend_request: "Friends",
  chat: "Chat",
  invite: "Invite",
  medal: "Medal",
};

/**
 * Top-bar notification bell panel (BPM-style).
 * Pad-navigable + B/back; marks inbox seen when opened.
 */
export default function NotificationsPanel({
  open,
  onClose,
  items,
  onOpened,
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
      className="notifications-panel"
      ref={ref}
      role="dialog"
      aria-label="Notifications"
      data-notifications-panel="true"
    >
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
          You&apos;re all caught up. Friend requests, chats, invites, and Medal
          unlocks show here.
        </p>
      ) : (
        <ul className="notifications-list">
          {items.slice(0, 12).map((item) => (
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

      <button
        type="button"
        className="console-ghost-btn"
        data-console-focus="notifications-dismiss"
        onClick={onClose}
      >
        Close
      </button>
    </div>
  );
}
