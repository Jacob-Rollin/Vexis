import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  padHintLabels,
  useGamepadNavigation,
  type GamepadFocusTarget,
  type PadFamily,
} from "@retro-gaming/shared";
import { toConsoleFocusTargets } from "../lib/consoleFocus";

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
 * QWERTY-ish grid. Letter labels are lowercase; shift/caps flips display + insert.
 * Backspace sits at the end of the bottom letter row for natural left→⌫.
 */
const ROWS: KeyDef[][] = [
  "1234567890".split("").map((c) => ({ id: `n-${c}`, label: c, char: c })),
  "qwertyuiop".split("").map((c) => ({ id: `a-${c}`, label: c, char: c })),
  [
    ..."asdfghjkl".split("").map((c) => ({ id: `b-${c}`, label: c, char: c })),
    { id: "shift", label: "⇧", action: "shift", wide: true },
  ],
  [
    ..."zxcvbnm".split("").map((c) => ({ id: `c-${c}`, label: c, char: c })),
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
  caret: number,
) {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  setter?.call(el, value);
  const clamped = Math.max(0, Math.min(caret, value.length));
  try {
    el.setSelectionRange(clamped, clamped);
  } catch {
    /* password / unsupported */
  }
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

function clampCaret(value: string, caret: number): number {
  return Math.max(0, Math.min(caret, value.length));
}

/**
 * Steam Big Picture–style controller keyboard:
 * Y space · X backspace (hold accelerates) · LT shift · L3 caps · Start enter
 */
export default function OnScreenKeyboard({
  target,
  padFamily,
  onClose,
  onChange,
}: Props) {
  /** Momentary shift from LT hold or ⇧ key (one-shot when toggled via key). */
  const [shiftHeld, setShiftHeld] = useState(false);
  /** Caps lock from L3. */
  const [caps, setCaps] = useState(false);
  const [draft, setDraft] = useState(() => target.element.value);
  const [caret, setCaret] = useState(() => target.element.value.length);
  const [focusTargets, setFocusTargets] = useState<GamepadFocusTarget[]>([]);
  const hints = padHintLabels(padFamily);
  /** Ignore residual A from opening the field so we never type a stray `1`. */
  const confirmArmedRef = useRef(false);

  const upper = caps !== shiftHeld;

  useEffect(() => {
    const value = target.element.value;
    setDraft(value);
    const fromEl =
      typeof target.element.selectionStart === "number"
        ? target.element.selectionStart
        : value.length;
    setCaret(clampCaret(value, fromEl));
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
      toConsoleFocusTargets(
        nodes,
        (el, i) => el.getAttribute("data-osk-key") || `osk-${i}`,
      ),
    );
  }, [upper, target.id]);

  const draftRef = useRef(draft);
  draftRef.current = draft;
  const caretRef = useRef(caret);
  caretRef.current = caret;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const shiftHeldRef = useRef(shiftHeld);
  shiftHeldRef.current = shiftHeld;
  const capsRef = useRef(caps);
  capsRef.current = caps;
  const upperRef = useRef(upper);
  upperRef.current = upper;

  function commit(next: string, nextCaret: number) {
    const c = clampCaret(next, nextCaret);
    setDraft(next);
    setCaret(c);
    draftRef.current = next;
    caretRef.current = c;
    setNativeValue(target.element, next, c);
    onChangeRef.current?.(next);
  }

  function insertChar(char: string) {
    const nextChar = upperRef.current ? char.toUpperCase() : char;
    const value = draftRef.current;
    const at = caretRef.current;
    commit(value.slice(0, at) + nextChar + value.slice(at), at + nextChar.length);
    // One-shot ⇧ key: clear momentary shift if LT is not held.
    if (shiftHeldRef.current && !capsRef.current) {
      /* LT hold keeps shift; ⇧ key toggle cleared via runAction */
    }
  }

  function doBackspace() {
    const value = draftRef.current;
    const at = caretRef.current;
    if (at <= 0) return;
    commit(value.slice(0, at - 1) + value.slice(at), at - 1);
  }

  function moveCaret(delta: number) {
    const value = draftRef.current;
    const next = clampCaret(value, caretRef.current + delta);
    setCaret(next);
    caretRef.current = next;
    try {
      target.element.setSelectionRange(next, next);
    } catch {
      /* ignore */
    }
  }

  function runAction(
    action: "space" | "backspace" | "clear" | "done" | "shift",
  ) {
    if (action === "shift") {
      setShiftHeld((v) => !v);
      return;
    }
    if (action === "space") {
      insertChar(" ");
      return;
    }
    if (action === "backspace") {
      doBackspace();
      return;
    }
    if (action === "clear") {
      commit("", 0);
      return;
    }
    onCloseRef.current();
  }

  function doSubmit() {
    // Steam BPM Start/Enter: close OSK, then submit chat/compose forms.
    const el = target.element;
    const shouldSubmit =
      el.hasAttribute("data-osk-submit") ||
      (el.getAttribute("data-osk") ?? "").includes("compose");
    const form = shouldSubmit ? el.closest("form") : null;
    onCloseRef.current();
    if (form) {
      window.queueMicrotask(() => {
        try {
          form.requestSubmit();
        } catch {
          form.querySelector<HTMLButtonElement>('[type="submit"]')?.click();
        }
      });
    }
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
    // X / □ — single backspace; hold accelerate handled in pad poll below.
    onFaceWest: () => doBackspace(),
    // Y / △ — space (Steam BPM).
    onFaceNorth: () => insertChar(" "),
    // Start — Enter / done.
    onStart: () => doSubmit(),
    // LT — edge into shift; release tracked in pad poll.
    onTriggerLeft: () => setShiftHeld(true),
    onShoulderLeft: () => moveCaret(-1),
    onShoulderRight: () => moveCaret(1),
  });

  // Hold-X accelerate backspace · LT hold/release shift · L3 toggles caps.
  useEffect(() => {
    if (typeof window === "undefined") return;
    let raf = 0;
    let prevX = false;
    let prevL3 = false;
    let ltDriving = false;
    let xHeldSince = 0;
    let lastBs = 0;

    const tick = () => {
      const pads = navigator.getGamepads?.() ?? [];
      const pad = Array.from(pads).find((p) => p != null) ?? null;
      if (pad) {
        const xHeld = Boolean(pad.buttons[2]?.pressed);
        const lt =
          Boolean(pad.buttons[6]?.pressed) ||
          (pad.buttons[6]?.value ?? 0) >= 0.55;
        const l3 = Boolean(pad.buttons[10]?.pressed);
        const now = performance.now();

        if (lt) {
          ltDriving = true;
          if (!shiftHeldRef.current) setShiftHeld(true);
        } else if (ltDriving) {
          ltDriving = false;
          setShiftHeld(false);
        }

        if (l3 && !prevL3) {
          setCaps((c) => !c);
        }
        prevL3 = l3;

        if (xHeld) {
          if (!prevX) {
            xHeldSince = now;
            lastBs = now;
          } else {
            const heldMs = now - xHeldSince;
            // After 280ms hold, accelerate: every 55ms, then every 28ms.
            const interval = heldMs > 900 ? 28 : heldMs > 280 ? 55 : 0;
            if (interval > 0 && now - lastBs >= interval) {
              doBackspace();
              lastBs = now;
            }
          }
        }
        prevX = xHeld;
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, []);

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
        return;
      }
      if (e.key === " ") {
        e.preventDefault();
        insertChar(" ");
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        moveCaret(-1);
        return;
      }
      if (e.key === "ArrowRight") {
        e.preventDefault();
        moveCaret(1);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const fieldLabel =
    target.element.getAttribute("aria-label") ||
    target.element.getAttribute("placeholder") ||
    "Text";

  const caseHint = upper ? "ABC" : "abc";
  const before = draft.slice(0, caret);
  const after = draft.slice(caret);

  return (
    <div
      className="osk-overlay osk-overlay-bpm"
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
            backspace · <kbd>{hints.faceNorth}</kbd> space ·{" "}
            <kbd>LT</kbd> shift · <kbd>L3</kbd> caps ·{" "}
            <kbd>{hints.start}</kbd> enter · <kbd>{hints.back}</kbd> close
          </p>
        </header>

        <div className="osk-preview" aria-live="polite">
          {draft.length === 0 && caret === 0 ? (
            <>
              <span className="osk-caret" aria-hidden="true" />
              <span className="osk-preview-empty">…</span>
            </>
          ) : (
            <>
              <span>{before}</span>
              <span className="osk-caret" aria-hidden="true" />
              <span>{after}</span>
            </>
          )}
        </div>

        <div className="osk-case-indicator" aria-live="polite">
          <span
            className={`osk-case-pill ${upper ? "is-upper" : "is-lower"}`}
            data-case={upper ? "upper" : "lower"}
          >
            {caseHint}
          </span>
          <span className="osk-case-caption">
            {caps ? "Caps on" : upper ? "Shift" : "Lowercase"} · Y space · X
            hold ⌫ · LT shift · L3 caps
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
                  display = upper
                    ? key.char.toUpperCase()
                    : key.char.toLowerCase();
                }
                return (
                  <button
                    key={key.id}
                    type="button"
                    className={`osk-key ${key.wide ? "is-wide" : ""} ${
                      isAction && key.action === "done" ? "is-done" : ""
                    } ${isShift && shiftHeld ? "is-active" : ""} ${
                      caps && isShift ? "is-active" : ""
                    }`}
                    data-osk-key={key.id}
                    data-console-focus={`osk-${key.id}`}
                    aria-pressed={isShift ? shiftHeld || caps : undefined}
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
          {flatKeys.length} keys · {hints.faceNorth} space · {hints.faceWest}{" "}
          hold ⌫ · LT shift · L3 caps · {hints.start} enter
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
