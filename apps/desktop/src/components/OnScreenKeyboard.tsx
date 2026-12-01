import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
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
  | {
      id: string;
      label: string;
      action: "space" | "backspace" | "clear" | "done" | "shift";
      wide?: boolean;
    };

/**
 * QWERTY-ish grid. Letter labels are lowercase; shift flips display + insert.
 * Backspace sits at the end of the bottom letter row for natural left→⌫.
 */
const ROWS: KeyDef[][] = [
  "1234567890".split("").map((c) => ({ id: `n-${c}`, label: c, char: c })),
  "qwertyuiop".split("").map((c) => ({ id: `a-${c}`, label: c, char: c })),
  [
    ... "asdfghjkl".split("").map((c) => ({ id: `b-${c}`, label: c, char: c })),
    { id: "shift", label: "⇧", action: "shift", wide: true },
  ],
  [
    ... "zxcvbnm".split("").map((c) => ({ id: `c-${c}`, label: c, char: c })),
    { id: "backspace", label: "⌫", action: "backspace", wide: true },
  ],
  [
    { id: "sym-at", label: "@", char: "@" },
    { id: "sym-dot", label: ".", char: "." },
    { id: "sym-us", label: "_", char: "_" },
    { id: "sym-dash", label: "-", char: "-" },
    { id: "space", label: "Space", action: "space", wide: true },
    { id: "clear", label: "Clear", action: "clear", wide: true },
    { id: "done", label: "Done", action: "done", wide: true },
  ],
];

const INITIAL_FOCUS_ID = "a-a";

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
  /** Ignore residual A from opening the field so we never type a stray `1`. */
  const confirmArmedRef = useRef(false);

  useEffect(() => {
    setDraft(target.element.value);
  }, [target.element, target.id]);

  useEffect(() => {
    confirmArmedRef.current = false;
    const t = window.setTimeout(() => {
      confirmArmedRef.current = true;
    }, 450);
    return () => window.clearTimeout(t);
  }, [target.id]);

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

  function runAction(
    action: "space" | "backspace" | "clear" | "done" | "shift",
  ) {
    if (action === "shift") {
      setShift((v) => !v);
      return;
    }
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

  const draftRef = useRef(draft);
  draftRef.current = draft;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  function doBackspace() {
    applyValue(draftRef.current.slice(0, -1));
  }

  function doSubmit() {
    onCloseRef.current();
  }

  useGamepadNavigation({
    targets: focusTargets,
    enabled: true,
    mode: "spatial",
    focusResetKey: `osk-${target.id}`,
    initialFocusId: INITIAL_FOCUS_ID,
    onConfirm: () => {
      // Suppress residual A from opening the bio field (was prefilling `1`).
      if (!confirmArmedRef.current) return false;
    },
    onBack: () => onCloseRef.current(),
    onFaceWest: () => doBackspace(),
    // Y / △ — free in OSK mode (not Guide); toggles caps without focusing ⇧.
    onFaceNorth: () => setShift((v) => !v),
    onStart: () => doSubmit(),
  });

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        doSubmit();
        return;
      }
      if (e.key === "Backspace") {
        e.preventDefault();
        doBackspace();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const fieldLabel =
    target.element.getAttribute("aria-label") ||
    target.element.getAttribute("placeholder") ||
    "Text";

  const caseHint = shift ? "ABC" : "abc";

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
            <kbd>{hints.confirm}</kbd> type · <kbd>{hints.faceWest}</kbd>{" "}
            backspace · <kbd>{hints.faceNorth}</kbd> caps ·{" "}
            <kbd>{hints.start}</kbd> done · <kbd>{hints.back}</kbd> close
          </p>
        </header>

        <div className="osk-preview" aria-live="polite">
          {draft || <span className="osk-preview-empty">…</span>}
        </div>

        <div className="osk-case-indicator" aria-live="polite">
          <span
            className={`osk-case-pill ${shift ? "is-upper" : "is-lower"}`}
            data-case={shift ? "upper" : "lower"}
          >
            {caseHint}
          </span>
          <span className="osk-case-caption">
            {shift ? "Uppercase" : "Lowercase"} · {hints.faceNorth} / ⇧ toggles
          </span>
        </div>

        <div className="osk-rows">
          {ROWS.map((row, ri) => (
            <div key={`row-${ri}`} className="osk-row">
              {row.map((key) => {
                const isAction = "action" in key;
                const isShift = isAction && key.action === "shift";
                let display = key.label;
                if (!isAction && /^[a-z]$/i.test(key.char)) {
                  display = shift ? key.char.toUpperCase() : key.char.toLowerCase();
                }
                return (
                  <button
                    key={key.id}
                    type="button"
                    className={`osk-key ${key.wide ? "is-wide" : ""} ${
                      isAction && key.action === "done" ? "is-done" : ""
                    } ${isShift && shift ? "is-active" : ""}`}
                    data-osk-key={key.id}
                    data-console-focus={`osk-${key.id}`}
                    aria-pressed={isShift ? shift : undefined}
                    onClick={() => {
                      if (isAction) runAction(key.action);
                      else insertChar(key.char);
                    }}
                  >
                    {display}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <p className="osk-foot">
          {flatKeys.length} keys · {hints.faceWest} backspace ·{" "}
          {hints.faceNorth} caps · {hints.start} submit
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
