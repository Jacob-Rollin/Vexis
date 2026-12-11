import { useEffect, useRef, useState } from "react";

export type GuideMenuId =
  | "home"
  | "store"
  | "library"
  | "friends"
  | "settings"
  | "system";

type Item = { id: GuideMenuId; label: string; icon: string };

type Props = {
  open: boolean;
  items: Item[];
  activeId: GuideMenuId;
  /** One-shot pad focus target (e.g. Settings after B from Settings modal). */
  focusId?: GuideMenuId | null;
  onClose: () => void;
  onSelect: (id: GuideMenuId) => void;
};

/**
 * Guide / Y / View+Menu left flyout — replaces the permanent left rail.
 * Dismiss via backdrop, B, or Guide again.
 *
 * Pad: on open + every land target change, drawerFocusIndex=0 and rAF-focus
 * the first (or preferred) focusable so Chromium Gamepad owns the drawer
 * without a mouse click (0.2.85 Y/Guide regression).
 */
export default function GuideMenuFlyout({
  open,
  items,
  activeId,
  focusId = null,
  onClose,
  onSelect,
}: Props) {
  const panelRef = useRef<HTMLDivElement>(null);
  const landFocusId = focusId ?? activeId;
  /** Reset to 0 on open / view change — indexes the preferred land row. */
  const [drawerFocusIndex, setDrawerFocusIndex] = useState(0);

  useEffect(() => {
    if (!open) {
      setDrawerFocusIndex(0);
      return;
    }
    // Open + landFocusId change (Settings/Friends B → Main): land index 0
    // on the preferred row, then rAF .focus() so pad trap is live immediately.
    // Index 0 = first focusable; preferred land row overrides below.
    setDrawerFocusIndex(0);
    const id = window.requestAnimationFrame(() => {
      const root = panelRef.current;
      if (!root) return;
      const focusables = Array.from(
        root.querySelectorAll<HTMLElement>("[data-console-focus]"),
      );
      const preferred =
        root.querySelector<HTMLElement>(
          `[data-console-focus="guide-menu-${landFocusId}"]`,
        ) ??
        focusables[0] ??
        null;
      preferred?.focus({ preventScroll: true });
      // Wake Chromium Gamepad after Y / Guide / View+Menu open — main also
      // nudges via guide:shell-menu; duplicate wake is trailing-throttled.
      try {
        void navigator.getGamepads?.();
      } catch {
        /* ignore */
      }
      window.dispatchEvent(new Event("[REDACTED]:shell-focus-restored"));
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
  }, [open, onClose, landFocusId]);

  if (!open) return null;

  return (
    <div
      className="guide-menu-flyout"
      role="dialog"
      aria-modal="true"
      aria-label="Menu"
      data-guide-menu="true"
      data-guide-drawer-focus-index={drawerFocusIndex}
    >
      <button
        type="button"
        className="guide-menu-flyout-backdrop"
        aria-label="Close menu"
        onClick={onClose}
      />
      <div className="guide-menu-flyout-panel" ref={panelRef}>
        <p className="guide-menu-flyout-kicker">Menu</p>
        <nav className="guide-menu-flyout-list" aria-label="Console navigation">
          {items.map((item) => {
            const active = item.id === activeId;
            return (
              <button
                key={item.id}
                type="button"
                className={`guide-menu-flyout-item ${active ? "is-active" : ""}`}
                data-console-focus={`guide-menu-${item.id}`}
                aria-current={active ? "page" : undefined}
                onClick={() => onSelect(item.id)}
              >
                <span className="guide-menu-flyout-icon" aria-hidden>
                  {item.icon}
                </span>
                <span className="guide-menu-flyout-label">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
