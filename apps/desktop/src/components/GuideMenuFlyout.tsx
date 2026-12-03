import { useEffect, useRef } from "react";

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
 * Guide / Y left flyout — replaces the permanent left rail.
 * Dismiss via backdrop, B, or Guide again.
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

  useEffect(() => {
    if (!open) return;
    const id = window.requestAnimationFrame(() => {
      const preferred =
        panelRef.current?.querySelector<HTMLElement>(
          `[data-console-focus="guide-menu-${landFocusId}"]`,
        ) ??
        panelRef.current?.querySelector<HTMLElement>("[data-console-focus]");
      preferred?.focus();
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
