import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  useGamepadNavigation,
  type GamepadFocusTarget,
} from "@retro-gaming/shared";
import {
  isConsoleFocusCandidate,
  toConsoleFocusTargets,
} from "../lib/consoleFocus";
import { useUpdatePromptBlocksPad } from "../lib/updatePromptPad";

export type PickerSystemAction = "quit" | "cancel";

type Props = {
  open: boolean;
  onSelect: (action: PickerSystemAction) => void;
  onClose: () => void;
};

const OPTIONS: { id: PickerSystemAction; label: string; meta?: string }[] = [
  { id: "quit", label: "Quit app", meta: "Close Vexis" }, // pragma: allowlist secret
  { id: "cancel", label: "Cancel" },
];

/**
 * Who's Playing System menu — Guide (and Y fallback) opens Quit / Cancel.
 * Small console power sheet; full System lives in ConsoleShell after sign-in.
 */
export default function PickerSystemMenu({ open, onSelect, onClose }: Props) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [targets, setTargets] = useState<GamepadFocusTarget[]>([]);

  useLayoutEffect(() => {
    if (!open) {
      setTargets([]);
      return;
    }
    const root = panelRef.current;
    if (!root) {
      setTargets([]);
      return;
    }
    const nodes = Array.from(
      root.querySelectorAll<HTMLElement>("[data-console-focus]"),
    ).filter(isConsoleFocusCandidate);
    setTargets(
      toConsoleFocusTargets(
        nodes,
        (el, i) =>
          el.getAttribute("data-console-focus") || `picker-system-${i}`,
      ),
    );
  }, [open]);

  const updateBlocksPad = useUpdatePromptBlocksPad();

  useGamepadNavigation({
    targets,
    enabled: open && targets.length > 0 && !updateBlocksPad,
    mode: "index",
    columns: 1,
    wrap: true,
    focusResetKey: open ? "picker-system" : null,
    initialFocusId: "picker-system-quit",
    onConfirm: () => {
      // Default .click() on the focused item.
    },
    onBack: () => {
      onClose();
      return false;
    },
    onGuide: () => {
      onClose();
    },
  });

  useEffect(() => {
    if (!open) return;
    const id = window.requestAnimationFrame(() => {
      panelRef.current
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

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="system-power-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="System"
      data-system-power="true"
      data-picker-system="true"
    >
      <button
        type="button"
        className="system-power-backdrop"
        aria-label="Cancel"
        onClick={onClose}
      />
      <div className="system-power-panel" ref={panelRef}>
        <h2 className="system-power-title">System</h2>
        <nav className="system-power-list" aria-label="System actions">
          {OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`system-power-item console-focusable${
                opt.id === "quit" ? " is-danger" : ""
              }`}
              data-console-focus={`picker-system-${opt.id}`}
              tabIndex={0}
              onClick={() => onSelect(opt.id)}
            >
              <span className="system-power-item-label">{opt.label}</span>
              {opt.meta ? (
                <span className="system-power-item-meta">{opt.meta}</span>
              ) : null}
            </button>
          ))}
        </nav>
      </div>
    </div>,
    document.body,
  );
}
