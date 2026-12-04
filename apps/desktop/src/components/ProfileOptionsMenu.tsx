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

export type ProfileOptionsAction = "delete" | "cancel";

type Props = {
  open: boolean;
  profileName: string;
  onSelect: (action: ProfileOptionsAction) => void;
  onClose: () => void;
};

const OPTIONS: { id: ProfileOptionsAction; label: string }[] = [
  { id: "delete", label: "Delete profile" },
  { id: "cancel", label: "Cancel" },
];

/**
 * Who's Playing Options popup (X / □ while a profile tile is focused).
 * Mirrors FriendOptionsMenu — portaled so shell overflow cannot clip focus.
 */
export default function ProfileOptionsMenu({
  open,
  profileName,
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
        (el, i) =>
          el.getAttribute("data-console-focus") || `profile-options-${i}`,
      ),
    );
  }, [open, profileName]);

  const updateBlocksPad = useUpdatePromptBlocksPad();

  useGamepadNavigation({
    targets,
    enabled: open && targets.length > 0 && !updateBlocksPad,
    mode: "index",
    columns: 1,
    wrap: true,
    focusResetKey: open ? `profile-options:${profileName}` : null,
    initialFocusId: "profile-options-delete",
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
      aria-label={`Options for ${profileName}`}
      data-profile-options="true"
    >
      <button
        type="button"
        className="friend-options-backdrop"
        aria-label="Cancel"
        onClick={onClose}
      />
      <div className="friend-options-panel" ref={panelRef}>
        <p className="friend-options-kicker">Options</p>
        <h3 className="friend-options-title">{profileName}</h3>
        <ul className="friend-options-list">
          {OPTIONS.map((opt) => (
            <li key={opt.id}>
              <button
                type="button"
                className="friend-options-item console-focusable"
                data-console-focus={`profile-options-${opt.id}`}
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
