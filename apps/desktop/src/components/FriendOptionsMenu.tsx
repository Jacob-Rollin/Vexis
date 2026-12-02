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

export type FriendOptionsAction =
  | "message"
  | "profile"
  | "remove"
  | "cancel";

type Props = {
  open: boolean;
  friendName: string;
  onSelect: (action: FriendOptionsAction) => void;
  onClose: () => void;
};

const OPTIONS: { id: FriendOptionsAction; label: string }[] = [
  { id: "message", label: "Send Message" },
  { id: "profile", label: "View Profile" },
  { id: "remove", label: "Remove Friend" },
  { id: "cancel", label: "Cancel" },
];

/**
 * Steam BPM–style friend Options popup (Start / Options while a friend is focused).
 * Portaled to document.body so animate-fade-up / overflow ancestors cannot
 * trap position:fixed or clip the focus ring against shell chrome.
 *
 * Owns its own pad loop — shell harvest cannot see portaled nodes, so D-pad
 * / A must work here without depending on ConsoleShell targets.
 */
export default function FriendOptionsMenu({
  open,
  friendName,
  onSelect,
  onClose,
}: Props) {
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
        (el, i) => el.getAttribute("data-console-focus") || `friend-options-${i}`,
      ),
    );
  }, [open, friendName]);

  const updateBlocksPad = useUpdatePromptBlocksPad();

  useGamepadNavigation({
    targets,
    enabled: open && targets.length > 0 && !updateBlocksPad,
    mode: "index",
    columns: 1,
    wrap: true,
    focusResetKey: open ? `friend-options:${friendName}` : null,
    initialFocusId: "friend-options-message",
    onConfirm: () => {
      // Default .click() on the focused item.
    },
    onBack: () => {
      onClose();
      return false;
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
      className="friend-options-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`Options for ${friendName}`}
      data-friend-options="true"
    >
      <button
        type="button"
        className="friend-options-backdrop"
        aria-label="Cancel"
        onClick={onClose}
      />
      <div className="friend-options-panel" ref={panelRef}>
        <p className="friend-options-kicker">Options</p>
        <h3 className="friend-options-title">{friendName}</h3>
        <ul className="friend-options-list">
          {OPTIONS.map((opt) => (
            <li key={opt.id}>
              <button
                type="button"
                className="friend-options-item console-focusable"
                data-console-focus={`friend-options-${opt.id}`}
                tabIndex={0}
                onClick={() => onSelect(opt.id)}
              >
                {opt.label}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>,
    document.body,
  );
}
