import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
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

type KeyAction =
  | "space"
  | "backspace"
  | "clear"
  | "done"
  | "close"
  | "shift"
  | "caps";

type KeyBadge = "faceWest" | "faceNorth" | "triggerLeft" | "l3" | "start" | "back";

type KeyDef =
  | {
      id: string;
      label: string;
      char: string;
      wide?: boolean | "space" | "mod";
      flex?: number;
    }
  | {
      id: string;
      label: string;
      action: KeyAction;
      wide?: boolean | "space" | "mod";
      flex?: number;
      badge?: KeyBadge;
    };

/**
 * Steam BPM–density QWERTY: wide Backspace / Caps / Shift / Space / Done,
 * controller badges painted on the hotkeyed keys.
 */
const ROWS: KeyDef[][] = [
  [
    ..."1234567890".split("").map((c) => ({ id: `n-${c}`, label: c, char: c })),
    {
      id: "backspace",
      label: "Backspace",
      action: "backspace",
      wide: "mod",
      flex: 1.6,
      badge: "faceWest",
    },
  ],
  "qwertyuiop".split("").map((c) => ({ id: `a-${c}`, label: c, char: c })),
  [
    {
      id: "caps",
      label: "Caps",
      action: "caps",
      wide: "mod",
      flex: 1.35,
      badge: "l3",
    },
    ..."asdfghjkl".split("").map((c) => ({ id: `b-${c}`, label: c, char: c })),
    {
      id: "done",
      label: "Done",
      action: "done",
      wide: "mod",
      flex: 1.5,
      badge: "start",
    },
  ],
  [
    {
      id: "shift",
      label: "Shift",
      action: "shift",
      wide: "mod",
      flex: 1.5,
      badge: "triggerLeft",
    },
    ..."zxcvbnm".split("").map((c) => ({ id: `c-${c}`, label: c, char: c })),
    { id: "sym-comma", label: ",", char: "," },
    { id: "sym-dot", label: ".", char: "." },
    { id: "sym-q", label: "?", char: "?" },
  ],
  [
    { id: "sym-at", label: "@", char: "@" },
    { id: "sym-us", label: "_", char: "_" },
    { id: "sym-dash", label: "-", char: "-" },
    {
      id: "space",
      label: "Space",
      action: "space",
      wide: "space",
      flex: 6,
      badge: "faceNorth",
    },
    { id: "clear", label: "Clear", action: "clear", wide: "mod", flex: 1.2 },
    {
      id: "close",
      label: "Close",
      action: "close",
      wide: "mod",
      flex: 1.2,
      badge: "back",
    },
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

function badgeLabel(
  badge: KeyBadge,
  hints: ReturnType<typeof padHintLabels>,
): string {
  switch (badge) {
    case "faceWest":
      return hints.faceWest;
    case "faceNorth":
      return hints.faceNorth;
    case "triggerLeft":
      return hints.triggerLeft;
    case "l3":
      return "L3";
    case "start":
      return hints.start;
    case "back":
      return hints.back;
    default:
      return "";
  }
}

/**
 * Steam Big Picture–style controller keyboard:
 * Y space · X backspace (hold accelerates) · LT shift · L3 caps · Start enter.
 * While open, a connected physical keyboard also types into the target field
 * (printables / Backspace / arrows) without stealing OSK pad spatial nav.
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

  function runAction(action: KeyAction) {
    if (action === "shift") {
      setShiftHeld((v) => !v);
      return;
    }
    if (action === "caps") {
      setCaps((c) => !c);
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
    if (action === "close") {
      onCloseRef.current();
      return;
    }
    // Done / Enter — submit compose when tagged, otherwise just close.
    doSubmit();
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
    // B / ○ — dismiss OSK only. Shell pad is disabled while we are mounted;
    // ConsoleShell also suppresses residual B after close so Back/Friends/Home
    // never fire from the same press.
    onBack: () => {
      onCloseRef.current();
    },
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

  // Physical keyboard while OSK is up: type into the target field.
  // Pad D-pad / face buttons stay on useGamepadNavigation — we only handle
  // KeyboardEvent here and never remap arrows into OSK key focus.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.isComposing) return;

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
      if (e.key === "Tab") {
        // Keep focus on the OSK pad grid — don't tab into shell chrome.
        e.preventDefault();
        return;
      }
      if (e.key === "Backspace") {
        e.preventDefault();
        doBackspace();
        return;
      }
      if (e.key === "Delete") {
        e.preventDefault();
        const value = draftRef.current;
        const at = caretRef.current;
        if (at >= value.length) return;
        commit(value.slice(0, at) + value.slice(at + 1), at);
        return;
      }
      if (e.key === "Home") {
        e.preventDefault();
        const next = 0;
        setCaret(next);
        caretRef.current = next;
        try {
          target.element.setSelectionRange(next, next);
        } catch {
          /* ignore */
        }
        return;
      }
      if (e.key === "End") {
        e.preventDefault();
        const next = draftRef.current.length;
        setCaret(next);
        caretRef.current = next;
        try {
          target.element.setSelectionRange(next, next);
        } catch {
          /* ignore */
        }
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
        return;
      }
      // ArrowUp/Down: ignore — do not steal OSK pad spatial nav metaphors.
      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault();
        return;
      }

      // Browser / OS shortcuts (Ctrl/Cmd/Alt) — leave alone.
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      // Printable character from a connected keyboard → insert as typed
      // (already cased by Shift/Caps Lock). Bypass OSK upper so we don't
      // double-apply pad Caps/Shift to physical keys.
      if (e.key.length === 1) {
        e.preventDefault();
        const value = draftRef.current;
        const at = caretRef.current;
        const ch = e.key;
        commit(value.slice(0, at) + ch + value.slice(at), at + ch.length);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [target.element]);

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
            <p className="osk-kicker">Controller + keyboard</p>
            <h2 className="osk-title">{fieldLabel}</h2>
          </div>
          <div className="osk-case-indicator" aria-live="polite">
            <span
              className={`osk-case-pill ${upper ? "is-upper" : "is-lower"}`}
              data-case={upper ? "upper" : "lower"}
            >
              {caseHint}
            </span>
            <span className="osk-case-caption">
              {caps ? "Caps on" : upper ? "Shift" : "Lowercase"}
            </span>
          </div>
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

        <div className="osk-rows">
          {ROWS.map((row, ri) => (
            <div key={`row-${ri}`} className="osk-row">
              {row.map((key) => {
                const isAction = "action" in key;
                const action = isAction ? key.action : null;
                const isShift = action === "shift";
                const isCaps = action === "caps";
                const isDone = action === "done";
                const badge = isAction ? key.badge : undefined;
                let display = key.label;
                if (!isAction && "char" in key && /^[a-z]$/i.test(key.char)) {
                  display = upper
                    ? key.char.toUpperCase()
                    : key.char.toLowerCase();
                }
                const wideClass =
                  key.wide === "space"
                    ? "is-space"
                    : key.wide === "mod" || key.wide === true
                      ? "is-wide"
                      : "";
                const active =
                  (isShift && shiftHeld) || (isCaps && caps);
                return (
                  <button
                    key={key.id}
                    type="button"
                    className={`osk-key ${wideClass} ${
                      isDone && key.id === "done" ? "is-done" : ""
                    } ${active ? "is-active" : ""}`}
                    style={
                      key.flex
                        ? ({ flex: key.flex } as CSSProperties)
                        : undefined
                    }
                    data-osk-key={key.id}
                    data-console-focus={`osk-${key.id}`}
                    aria-pressed={
                      isShift || isCaps ? Boolean(active) : undefined
                    }
                    onClick={() => {
                      if (isAction) runAction(key.action);
                      else insertChar(key.char);
                    }}
                  >
                    {badge ? (
                      <span className="osk-key-badge" aria-hidden="true">
                        {badgeLabel(badge, hints)}
                      </span>
                    ) : null}
                    <span className="osk-key-label">{display}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <p className="osk-foot">
          {hints.confirm} type · hold {hints.faceWest} ⌫ · physical keyboard
          OK · {flatKeys.length} keys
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
