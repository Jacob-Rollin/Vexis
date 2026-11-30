import { useEffect, useRef } from "react";

type Props = {
  open: boolean;
  onClose: () => void;
};

/**
 * Top-bar notification bell panel (BPM-style).
 * Empty state until a notifications feed lands; fully pad-navigable + B/back.
 */
export default function NotificationsPanel({ open, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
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
  }, [open, onClose]);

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
          className="settings-close"
          data-console-focus="notifications-close"
          aria-label="Close notifications"
          onClick={onClose}
        >
          ×
        </button>
      </header>
      <p className="notifications-panel-empty">
        You&apos;re all caught up. Friend invites and Medal unlocks will show
        here.
      </p>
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
