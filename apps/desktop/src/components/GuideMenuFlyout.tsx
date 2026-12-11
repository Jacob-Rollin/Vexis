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
 * Dismiss via backdrop, B, or Guide again. 100% React DOM in the main
 * BrowserWindow — no secondary windows / Electron Z-order.
 *
 * Pad: `[isGuideOpen, activeGuideSubView]` → drawerFocusIndex=0 + rAF first
 * interactive. Cleanup cancels stale rAF/timeout so rapid Y/Guide cannot
 * focus unmounted nodes (0.2.86 dogfood).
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
  /** Open flag — same as isGuideOpen in the shell. */
  const isGuideOpen = open;
  /** Preferred land row after B from Settings/Friends (activeGuideSubView). */
  const activeGuideSubView = focusId ?? activeId;
  /** Reset to 0 on open / view change — indexes the preferred land row. */
  const [drawerFocusIndex, setDrawerFocusIndex] = useState(0);
  const focusGenRef = useRef(0);

  useEffect(() => {
    if (!isGuideOpen) {
      setDrawerFocusIndex(0);
      focusGenRef.current += 1;
      return;
    }
    // Open + sub-view change: land index 0 on preferred/first interactive.
    setDrawerFocusIndex(0);
    const gen = ++focusGenRef.current;
    let timeoutId = 0;
    const rafId = window.requestAnimationFrame(() => {
      if (gen !== focusGenRef.current) return;
      // Second frame: drawer buttons are in the DOM after rapid toggle.
      timeoutId = window.setTimeout(() => {
        if (gen !== focusGenRef.current) return;
        const root = panelRef.current;
        if (!root || !root.isConnected) return;
        const focusables = Array.from(
          root.querySelectorAll<HTMLElement>(
            "[data-console-focus], [data-gamepad-focusable]",
          ),
        ).filter((el) => !el.hasAttribute("disabled"));
        const preferred =
          root.querySelector<HTMLElement>(
            `[data-console-focus="guide-menu-${activeGuideSubView}"]`,
          ) ??
          focusables[0] ??
          null;
        if (!preferred || !preferred.isConnected) return;
        preferred.focus({ preventScroll: true });
        try {
          void navigator.getGamepads?.();
        } catch {
          /* ignore */
        }
        window.dispatchEvent(new Event("[REDACTED]:shell-focus-restored"));
      }, 0);
    });
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => {
      focusGenRef.current += 1;
      window.cancelAnimationFrame(rafId);
      if (timeoutId) window.clearTimeout(timeoutId);
      window.removeEventListener("keydown", onKey);
    };
  }, [isGuideOpen, activeGuideSubView, onClose]);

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
                data-gamepad-focusable=""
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
