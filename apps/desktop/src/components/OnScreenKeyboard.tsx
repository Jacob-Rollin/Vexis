import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import {
  padHintLabels,
  useGamepadNavigation,
  type GamepadFocusTarget,
  type PadFamily,
} from "@retro-gaming/shared";

export type OskTarget = {
  /** Stable id for focus bookkeeping */
  id: string;
  /** Live input to mutate */
  element: HTMLInputElement | HTMLTextAreaElement;
};

type KeyDef =
  | { id: string; label: string; char: string; wide?: boolean }
  | { id: string; label: string; action: "space" | "backspace" | "clear" | "done"; wide?: boolean };

const ROWS: KeyDef[][] = [
  "1234567890".split("").map((c) => ({ id: `n-${c}`, label: c, char: c })),
  "qwertyuiop".split("").map((c) => ({ id: `a-${c}`, label: c.toUpperCase(), char: c })),
  "asdfghjkl".split("").map((c) => ({ id: `b-${c}`, label: c.toUpperCase(), char: c })),
  "zxcvbnm".split("").map((c) => ({ id: `c-${c}`, label: c.toUpperCase(), char: c })),
  [
    { id: "sym-at", label: "@", char: "@" },
    { id: "sym-dot", label: ".", char: "." },
    { id: "sym-us", label: "_", char: "_" },
    { id: "sym-dash", label: "-", char: "-" },
    { id: "space", label: "Space", action: "space", wide: true },
    { id: "backspace", label: "⌫", action: "backspace", wide: true },
  ],
  [
    { id: "clear", label: "Clear", action: "clear", wide: true },
    { id: "done", label: "Done", action: "done", wide: true },
  ],
];

type Props = {
  target: OskTarget;
  padFamily: PadFamily;
  onClose: () => void;
  onChange?: (value: string) => void;
};

function setNativeValue(
  el: HTMLInputElement | HTMLTextAreaElement,
  value: string,
) {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  setter?.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

export default function OnScreenKeyboard({
  target,
  padFamily,
  onClose,
  onChange,
}: Props) {
  const [shift, setShift] = useState(false);
  const [draft, setDraft] = useState(() => target.element.value);
  const [focusTargets, setFocusTargets] = useState<GamepadFocusTarget[]>([]);
  const hints = padHintLabels(padFamily);

  useEffect(() => {
    setDraft(target.element.value);
  }, [target.element, target.id]);

  const flatKeys = useMemo(() => ROWS.flat(), []);

  useLayoutEffect(() => {
    const root = document.getElementById("vexis-osk");
    if (!root) {
      setFocusTargets([]);
      return;
    }
    const nodes = Array.from(
      root.querySelectorAll<HTMLElement>("[data-osk-key]"),
    );
    setFocusTargets(
      nodes.map((el, i) => ({
        id: el.getAttribute("data-osk-key") || `osk-${i}`,
        element: el,
      })),
    );
  }, [shift, target.id]);

  function applyValue(next: string) {
    setDraft(next);
    setNativeValue(target.element, next);
    onChange?.(next);
  }

  function insertChar(char: string) {
    const nextChar = shift ? char.toUpperCase() : char;
    applyValue(draft + nextChar);
    if (shift) setShift(false);
  }

  function runAction(action: "space" | "backspace" | "clear" | "done") {
    if (action === "space") {
      applyValue(draft + " ");
      return;
    }
    if (action === "backspace") {
      applyValue(draft.slice(0, -1));
      return;
    }
    if (action === "clear") {
      applyValue("");
      return;
    }
    onClose();
  }

  useGamepadNavigation({
    targets: focusTargets,
    enabled: true,
    mode: "spatial",
    onConfirm: () => {
      // click handled by button onClick
    },
    onBack: () => onClose(),
  });

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const fieldLabel =
    target.element.getAttribute("aria-label") ||
    target.element.getAttribute("placeholder") ||
    "Text";

  return (
    <div
      className="osk-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="On-screen keyboard"
      id="vexis-osk"
    >
      <button
        type="button"
        className="osk-backdrop"
        aria-label="Close keyboard"
        onClick={onClose}
      />
      <div className="osk-panel">
        <header className="osk-head">
          <div>
            <p className="osk-kicker">Controller keyboard</p>
            <h2 className="osk-title">{fieldLabel}</h2>
          </div>
          <p className="osk-hint">
            <kbd>{hints.confirm}</kbd> key · <kbd>{hints.back}</kbd> close ·
            D-pad move
          </p>
        </header>

        <div className="osk-preview" aria-live="polite">
          {draft || <span className="osk-preview-empty">…</span>}
        </div>

        <div className="osk-rows">
          {ROWS.map((row, ri) => (
            <div key={`row-${ri}`} className="osk-row">
              {row.map((key) => {
                const isAction = "action" in key;
                const label =
                  !isAction && shift ? key.label.toUpperCase() : key.label;
                const display =
                  !isAction && shift && /^[a-z]$/i.test(key.char)
                    ? key.char.toUpperCase()
                    : label;
                return (
                  <button
                    key={key.id}
                    type="button"
                    className={`osk-key ${key.wide ? "is-wide" : ""} ${
                      isAction && key.action === "done" ? "is-done" : ""
                    }`}
                    data-osk-key={key.id}
                    data-console-focus={`osk-${key.id}`}
                    onClick={() => {
                      if (isAction) runAction(key.action);
                      else insertChar(key.char);
                    }}
                  >
                    {display}
                  </button>
                );
              })}
              {ri === 2 && (
                <button
                  type="button"
                  className={`osk-key is-wide ${shift ? "is-active" : ""}`}
                  data-osk-key="shift"
                  data-console-focus="osk-shift"
                  onClick={() => setShift((v) => !v)}
                >
                  ⇧
                </button>
              )}
            </div>
          ))}
        </div>

        <p className="osk-foot">
          {flatKeys.length} keys · inserts into the focused field
        </p>
      </div>
    </div>
  );
}

/** True when a console focus target should open the OSK on confirm. */
export function isOskField(el: Element | null | undefined): el is
  | HTMLInputElement
  | HTMLTextAreaElement {
  if (!el) return false;
  if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) {
    return false;
  }
  if (el.disabled || el.readOnly) return false;
  if (el instanceof HTMLInputElement) {
    const type = (el.type || "text").toLowerCase();
    if (
      type !== "text" &&
      type !== "search" &&
      type !== "email" &&
      type !== "url" &&
      type !== "password"
    ) {
      return false;
    }
  }
  return el.hasAttribute("data-osk") || el.hasAttribute("data-console-osk");
}
