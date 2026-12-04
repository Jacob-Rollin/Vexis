import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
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
  | "caps"
  | "modeAlpha"
  | "modeSymbols"
  | "modeSymbols2";

type OskMode = "alpha" | "symbols" | "symbols2";

type KeyBadge =
  | "faceWest"
  | "faceNorth"
  | "triggerLeft"
  | "triggerRight"
  | "l3"
  | "start"
  | "back";

type KeyDef =
  | {
      id: string;
      label: string;
      char: string;
      wide?: boolean | "space" | "mod";
      /** CSS grid column span inside the 12-col OSK row. */
      colSpan?: number;
      /** Prefer left (108px) or right (116px) rail. */
      side?: "left" | "right";
    }
  | {
      id: string;
      label: string;
      action: KeyAction;
      wide?: boolean | "space" | "mod";
      colSpan?: number;
      side?: "left" | "right";
      badge?: KeyBadge;
    };

/** Empty grid cell — keeps `108px | 10fr | 116px` rails aligned. */
type OskCell = KeyDef | null;

function charKeys(chars: string, prefix: string): KeyDef[] {
  return chars.split("").map((c, i) => ({
    id: `${prefix}-${i}-${c}`,
    label: c,
    char: c,
  }));
}

const BACKSPACE_KEY: KeyDef = {
  id: "backspace",
  label: "Backspace",
  action: "backspace",
  wide: "mod",
  side: "right",
  badge: "faceWest",
};

const DONE_KEY: KeyDef = {
  id: "done",
  label: "Done",
  action: "done",
  wide: "mod",
  side: "right",
  badge: "start",
};

const SPACE_KEY: KeyDef = {
  id: "space",
  label: "Space",
  action: "space",
  wide: "space",
  colSpan: 6,
  badge: "faceNorth",
};

const CLOSE_KEY: KeyDef = {
  id: "close",
  label: "Close",
  action: "close",
  wide: "mod",
  side: "right",
  badge: "back",
};

const CLEAR_KEY: KeyDef = {
  id: "clear",
  label: "Clear",
  action: "clear",
  wide: "mod",
  side: "left",
};

const CAPS_KEY: KeyDef = {
  id: "caps",
  label: "Caps",
  action: "caps",
  wide: "mod",
  side: "left",
  badge: "l3",
};

const SHIFT_KEY: KeyDef = {
  id: "shift",
  label: "Shift",
  action: "shift",
  wide: "mod",
  side: "left",
  badge: "triggerLeft",
};

/**
 * Steam BPM–density QWERTY + console Symbols pages (abc ↔ 123 ↔ #+=).
 * Each row is 12 cells for `108px | 10fr | 116px` rails (null = spacer).
 * Controller badges painted on the hotkeyed keys.
 *
 * Alpha rails: Clear/digits/Backspace · Caps/qwerty/' · Shift/asdf/;/Done ·
 * 123/zxcv/?/Close · @_- Space !/
 */
const ALPHA_ROWS: OskCell[][] = [
  [CLEAR_KEY, ...charKeys("1234567890", "n"), BACKSPACE_KEY],
  [
    CAPS_KEY,
    ...charKeys("qwertyuiop", "a"),
    { id: "alpha-apos", label: "'", char: "'", side: "right" },
  ],
  [
    SHIFT_KEY,
    ...charKeys("asdfghjkl", "b"),
    { id: "alpha-semi", label: ";", char: ";" },
    DONE_KEY,
  ],
  [
    {
      id: "mode-symbols",
      label: "123",
      action: "modeSymbols",
      wide: "mod",
      side: "left",
      badge: "triggerRight",
    },
    ...charKeys("zxcvbnm", "c"),
    { id: "alpha-comma", label: ",", char: "," },
    { id: "alpha-dot", label: ".", char: "." },
    { id: "alpha-q", label: "?", char: "?" },
    CLOSE_KEY,
  ],
  [
    null,
    { id: "alpha-at", label: "@", char: "@" },
    { id: "alpha-us", label: "_", char: "_" },
    { id: "alpha-dash", label: "-", char: "-" },
    SPACE_KEY,
    { id: "alpha-bang", label: "!", char: "!" },
    { id: "alpha-slash", label: "/", char: "/" },
  ],
];

/** Numbers + common punctuation (console 123 / !#1 page). */
const SYMBOLS_ROWS: OskCell[][] = [
  [CLEAR_KEY, ...charKeys("1234567890", "s1"), BACKSPACE_KEY],
  [null, ...charKeys("-/:;()$&@\"", "s2"), null],
  [
    null,
    ...charKeys(".?!,'#%^*", "s3"),
    { id: "s3-plus", label: "+", char: "+" },
    DONE_KEY,
  ],
  [
    null,
    ...charKeys("[]{}<>\\|=", "s4"),
    { id: "s4-tilde", label: "~", char: "~" },
    CLOSE_KEY,
  ],
  [
    {
      id: "mode-alpha",
      label: "abc",
      action: "modeAlpha",
      wide: "mod",
      side: "left",
      badge: "triggerRight",
    },
    {
      id: "mode-symbols2",
      label: "#+=",
      action: "modeSymbols2",
      wide: "mod",
    },
    null,
    null,
    SPACE_KEY,
    { id: "s5-bang", label: "!", char: "!" },
    { id: "s5-slash", label: "/", char: "/" },
  ],
];

/** Extended symbols / currency (console #+= page). */
const SYMBOLS2_ROWS: OskCell[][] = [
  [CLEAR_KEY, ...charKeys("[]{}#%^*+=", "t1"), BACKSPACE_KEY],
  [null, ...charKeys("_\\|~<>€£¥•", "t2"), null],
  [
    null,
    ...charKeys(".?!,'\"¿¡°", "t3"),
    { id: "t3-tm", label: "™", char: "™" },
    DONE_KEY,
  ],
  [
    null,
    ...charKeys("©®§¶†‡™…", "t4"),
    { id: "t4-bullet", label: "·", char: "·" },
    { id: "t4-dash", label: "–", char: "–" },
    CLOSE_KEY,
  ],
  [
    {
      id: "mode-alpha-2",
      label: "abc",
      action: "modeAlpha",
      wide: "mod",
      side: "left",
      badge: "triggerRight",
    },
    {
      id: "mode-symbols-back",
      label: "123",
      action: "modeSymbols",
      wide: "mod",
    },
    null,
    null,
    SPACE_KEY,
    { id: "t5-bang", label: "!", char: "!" },
    { id: "t5-slash", label: "/", char: "/" },
  ],
];

function rowsForMode(mode: OskMode): OskCell[][] {
  if (mode === "symbols") return SYMBOLS_ROWS;
  if (mode === "symbols2") return SYMBOLS2_ROWS;
  return ALPHA_ROWS;
}

function initialFocusForMode(mode: OskMode): string {
  if (mode === "symbols") return "s1-0-1";
  if (mode === "symbols2") return "t1-0-[";
  return "a-0-q";
}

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
  // Prototype setter + input event so React controlled fields (e.g. RA
  // password) update state — instance setters alone leave Enable disabled.
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const protoSetter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  const ownSetter = Object.getOwnPropertyDescriptor(el, "value")?.set;
  if (protoSetter && ownSetter && protoSetter !== ownSetter) {
    protoSetter.call(el, value);
  } else if (protoSetter) {
    protoSetter.call(el, value);
  } else {
    el.value = value;
  }
  const clamped = Math.max(0, Math.min(caret, value.length));
  try {
    el.setSelectionRange(clamped, clamped);
  } catch {
    /* password / unsupported */
  }
  el.dispatchEvent(
    new InputEvent("input", { bubbles: true, cancelable: true, data: value }),
  );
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
    case "triggerRight":
      return hints.triggerRight;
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
 * Y space · X backspace (hold accelerates) · LT shift · L3 caps · RT symbols ·
 * Start enter. abc ↔ 123 ↔ #+= pages. Physical keyboard also types into the
 * target field without stealing OSK pad spatial nav.
 *
 * Portaled to document.body at a top-band z-index so Edit Profile / Guide /
 * Friend Options / Quick Chat never cover the keys.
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
  /** Letter page vs console-style Symbols pages. */
  const [mode, setMode] = useState<OskMode>("alpha");
  const [draft, setDraft] = useState(() => target.element.value);
  const [caret, setCaret] = useState(() => target.element.value.length);
  const [focusTargets, setFocusTargets] = useState<GamepadFocusTarget[]>([]);
  const hints = padHintLabels(padFamily);
  /** Ignore residual A from opening the field so we never type a stray `1`. */
  const confirmArmedRef = useRef(false);

  const upper = caps !== shiftHeld;
  const rows = useMemo(() => rowsForMode(mode), [mode]);
  const flatKeys = useMemo(() => rows.flat(), [rows]);
  const initialFocusId = initialFocusForMode(mode);

  useEffect(() => {
    const value = target.element.value;
    // Always open at end so existing text (e.g. Display name) continues from
    // the last character — selectionStart is often 0 after gamepad .focus().
    const end = value.length;
    setDraft(value);
    setCaret(end);
    try {
      target.element.setSelectionRange(end, end);
    } catch {
      /* password / unsupported */
    }
    setMode("alpha");
    setShiftHeld(false);
  }, [target.element, target.id]);

  useEffect(() => {
    confirmArmedRef.current = false;
    const t = window.setTimeout(() => {
      confirmArmedRef.current = true;
    }, 450);
    return () => window.clearTimeout(t);
  }, [target.id, mode]);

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
  }, [upper, target.id, mode]);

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
  const modeRef = useRef(mode);
  modeRef.current = mode;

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
    // Case flip only for letters on the abc page — symbols stay literal.
    const nextChar =
      modeRef.current === "alpha" && /^[a-z]$/i.test(char)
        ? upperRef.current
          ? char.toUpperCase()
          : char.toLowerCase()
        : char;
    const value = draftRef.current;
    const at = caretRef.current;
    const max = target.element.maxLength;
    const room = max > 0 ? Math.max(0, max - value.length) : nextChar.length;
    if (room <= 0) return;
    const clipped = nextChar.slice(0, room);
    commit(value.slice(0, at) + clipped + value.slice(at), at + clipped.length);
  }

  function cycleModeFromPad() {
    setMode((m) => {
      if (m === "alpha") return "symbols";
      if (m === "symbols") return "symbols2";
      return "alpha";
    });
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
    if (action === "modeAlpha") {
      setMode("alpha");
      return;
    }
    if (action === "modeSymbols") {
      setMode("symbols");
      return;
    }
    if (action === "modeSymbols2") {
      setMode("symbols2");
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
    focusResetKey: `osk-${target.id}-${mode}`,
    initialFocusId,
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
    // RT — cycle abc → 123 → #+= → abc (console Symbols pages).
    onTriggerRight: () => cycleModeFromPad(),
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
        const max = target.element.maxLength;
        const room = max > 0 ? Math.max(0, max - value.length) : ch.length;
        if (room <= 0) return;
        const clipped = ch.slice(0, room);
        commit(
          value.slice(0, at) + clipped + value.slice(at),
          at + clipped.length,
        );
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [target.element]);

  const fieldLabel =
    target.element.getAttribute("aria-label") ||
    target.element.getAttribute("placeholder") ||
    "Text";

  const modeHint =
    mode === "symbols" ? "123" : mode === "symbols2" ? "#+=" : upper ? "ABC" : "abc";
  const modeCaption =
    mode === "symbols"
      ? "Numbers & symbols"
      : mode === "symbols2"
        ? "More symbols"
        : caps
          ? "Caps on"
          : upper
            ? "Shift"
            : "Lowercase";
  const before = draft.slice(0, caret);
  const after = draft.slice(caret);
  const maxLength =
    target.element.maxLength > 0 ? target.element.maxLength : null;
  const previewEmpty = draft.length === 0;

  if (typeof document === "undefined") return null;

  return createPortal(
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
              className={`osk-case-pill ${
                mode !== "alpha" ? "is-symbols" : upper ? "is-upper" : "is-lower"
              }`}
              data-case={
                mode === "symbols"
                  ? "symbols"
                  : mode === "symbols2"
                    ? "symbols2"
                    : upper
                      ? "upper"
                      : "lower"
              }
            >
              {modeHint}
            </span>
            <span className="osk-case-caption">{modeCaption}</span>
          </div>
        </header>

        <div className="osk-preview-bar">
          <div className="osk-preview" aria-live="polite">
            {previewEmpty ? (
              <>
                <span className="osk-caret" aria-hidden="true" />
                <span className="osk-preview-empty">Type your message...</span>
              </>
            ) : (
              <>
                <span>{before}</span>
                <span className="osk-caret" aria-hidden="true" />
                <span>{after}</span>
              </>
            )}
            {maxLength != null ? (
              <span className="osk-char-count" aria-hidden="true">
                {draft.length}/{maxLength}
              </span>
            ) : null}
          </div>
          <span className="osk-cursor-badge" aria-hidden="true">
            <kbd className="osk-foot-kbd">{hints.shoulders}</kbd>
            Move Cursor
          </span>
        </div>

        <div className="osk-rows">
          {rows.map((row, ri) => (
            <div key={`row-${ri}`} className="osk-row">
              {row.map((cell, ci) => {
                if (!cell) {
                  return (
                    <span
                      key={`gap-${ri}-${ci}`}
                      className="osk-key-gap"
                      aria-hidden="true"
                    />
                  );
                }
                const key = cell;
                const isAction = "action" in key;
                const action = isAction ? key.action : null;
                const isShift = action === "shift";
                const isCaps = action === "caps";
                const isMode =
                  action === "modeAlpha" ||
                  action === "modeSymbols" ||
                  action === "modeSymbols2";
                const isDone = action === "done";
                const badge = isAction ? key.badge : undefined;
                let display = key.label;
                if (
                  mode === "alpha" &&
                  !isAction &&
                  "char" in key &&
                  /^[a-z]$/i.test(key.char)
                ) {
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
                const sideClass =
                  key.side === "left"
                    ? "is-side-left"
                    : key.side === "right"
                      ? "is-side-right"
                      : "";
                const active =
                  (isShift && shiftHeld) || (isCaps && caps);
                const spanStyle =
                  key.colSpan && key.colSpan > 1
                    ? ({
                        gridColumn: `span ${key.colSpan}`,
                      } as CSSProperties)
                    : undefined;
                return (
                  <button
                    key={key.id}
                    type="button"
                    className={`osk-key ${wideClass} ${sideClass} ${
                      isDone && key.id === "done" ? "is-done" : ""
                    } ${isMode ? "is-mode" : ""} ${active ? "is-active" : ""}`}
                    style={spanStyle}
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

        <div className="osk-foot" role="note">
          <span className="osk-foot-item">
            <kbd className="osk-foot-kbd">{hints.confirm}</kbd>
            Type
          </span>
          <span className="osk-foot-item">
            <kbd className="osk-foot-kbd">{hints.faceNorth}</kbd>
            Space
          </span>
          <span className="osk-foot-item">
            <kbd className="osk-foot-kbd">{hints.faceWest}</kbd>
            Backspace
          </span>
          <span className="osk-foot-item">
            <kbd className="osk-foot-kbd">{hints.shoulders}</kbd>
            Cursor
          </span>
          <span className="osk-foot-item">
            <kbd className="osk-foot-kbd">{hints.start}</kbd>
            Done
          </span>
          <span className="osk-foot-item">
            <kbd className="osk-foot-kbd">{hints.back}</kbd>
            Close
          </span>
        </div>
      </div>
    </div>,
    document.body,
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
