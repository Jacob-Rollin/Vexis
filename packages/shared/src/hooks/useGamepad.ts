import { useEffect, useRef, useState } from "react";
import type { GamepadFocusTarget } from "../types";

export type GamepadNavigationState = {
  connected: boolean;
  activeIndex: number;
  targets: GamepadFocusTarget[];
  /** Last discrete action (for UI hints). */
  lastAction: GamepadAction | null;
};

export type GamepadAction =
  | "up"
  | "down"
  | "left"
  | "right"
  | "confirm"
  | "back"
  | "guide";

export type UseGamepadNavigationOptions = {
  targets?: GamepadFocusTarget[];
  enabled?: boolean;
  /** Called when A / confirm is pressed on the focused target. */
  onConfirm?: (target: GamepadFocusTarget, index: number) => void;
  /** Called when B / back is pressed. */
  onBack?: () => void;
  /** Called when Y is pressed (Xbox Guide-style overlay — Friends). */
  onGuide?: () => void;
  /** Wrap focus at row ends (default true). Index mode only. */
  wrap?: boolean;
  /** Columns for 2D grid navigation (default 1 = vertical list). Index mode only. */
  columns?: number;
  /**
   * `spatial` picks the nearest visible neighbor by bounding box (console home).
   * `index` uses flat list + columns (legacy sidebar lists).
   */
  mode?: "index" | "spatial";
};

const REPEAT_MS = 220;
const DEADZONE = 0.55;

type PadButtons = {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  confirm: boolean;
  back: boolean;
  guide: boolean;
};

function readPad(pad: Gamepad): PadButtons {
  const buttons = pad.buttons;
  const axes = pad.axes;
  const dpadUp = buttons[12]?.pressed ?? false;
  const dpadDown = buttons[13]?.pressed ?? false;
  const dpadLeft = buttons[14]?.pressed ?? false;
  const dpadRight = buttons[15]?.pressed ?? false;
  const stickX = axes[0] ?? 0;
  const stickY = axes[1] ?? 0;

  return {
    up: dpadUp || stickY < -DEADZONE,
    down: dpadDown || stickY > DEADZONE,
    left: dpadLeft || stickX < -DEADZONE,
    right: dpadRight || stickX > DEADZONE,
    confirm: Boolean(buttons[0]?.pressed), // A / Cross
    back: Boolean(buttons[1]?.pressed), // B / Circle
    guide: Boolean(buttons[3]?.pressed), // Y / Triangle — Friends guide
  };
}

function emptyPad(): PadButtons {
  return {
    up: false,
    down: false,
    left: false,
    right: false,
    confirm: false,
    back: false,
    guide: false,
  };
}

/** Detect whether any gamepad is currently connected. */
export function isGamepadConnected(): boolean {
  if (typeof navigator === "undefined" || !navigator.getGamepads) {
    return false;
  }
  const pads = navigator.getGamepads();
  return Array.from(pads).some((pad) => pad != null);
}

function findSpatialNeighbor(
  list: GamepadFocusTarget[],
  currentIndex: number,
  direction: GamepadAction,
): number {
  const current = list[currentIndex]?.element;
  if (!current) return currentIndex;
  const cr = current.getBoundingClientRect();
  const cx = cr.left + cr.width / 2;
  const cy = cr.top + cr.height / 2;

  let best = -1;
  let bestScore = Infinity;

  for (let i = 0; i < list.length; i++) {
    if (i === currentIndex) continue;
    const el = list[i]?.element;
    if (!el) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const dx = x - cx;
    const dy = y - cy;

    let ok = false;
    if (direction === "left" && dx < -8 && Math.abs(dx) >= Math.abs(dy) * 0.45) {
      ok = true;
    } else if (
      direction === "right" &&
      dx > 8 &&
      Math.abs(dx) >= Math.abs(dy) * 0.45
    ) {
      ok = true;
    } else if (
      direction === "up" &&
      dy < -8 &&
      Math.abs(dy) >= Math.abs(dx) * 0.45
    ) {
      ok = true;
    } else if (
      direction === "down" &&
      dy > 8 &&
      Math.abs(dy) >= Math.abs(dx) * 0.45
    ) {
      ok = true;
    }
    if (!ok) continue;

    const dist = Math.hypot(dx, dy);
    const axisPenalty =
      direction === "left" || direction === "right"
        ? Math.abs(dy) * 0.4
        : Math.abs(dx) * 0.4;
    const score = dist + axisPenalty;
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  }

  return best >= 0 ? best : currentIndex;
}

/**
 * Gamepad API focus navigation for the desktop console shell.
 * D-pad / left stick moves focus; A confirms; B backs.
 */
export function useGamepadNavigation(
  options: UseGamepadNavigationOptions = {},
): GamepadNavigationState {
  const {
    targets = [],
    enabled = true,
    onConfirm,
    onBack,
    onGuide,
    wrap = true,
    columns = 1,
    mode = "index",
  } = options;

  const [connected, setConnected] = useState(isGamepadConnected);
  const [activeIndex, setActiveIndex] = useState(0);
  const [lastAction, setLastAction] = useState<GamepadAction | null>(null);

  const targetsRef = useRef(targets);
  const onConfirmRef = useRef(onConfirm);
  const onBackRef = useRef(onBack);
  const onGuideRef = useRef(onGuide);
  const activeIndexRef = useRef(activeIndex);
  const prevRef = useRef<PadButtons>(emptyPad());
  const lastFireRef = useRef<Record<string, number>>({});
  const modeRef = useRef(mode);
  const wrapRef = useRef(wrap);
  const columnsRef = useRef(columns);

  targetsRef.current = targets;
  onConfirmRef.current = onConfirm;
  onBackRef.current = onBack;
  onGuideRef.current = onGuide;
  activeIndexRef.current = activeIndex;
  modeRef.current = mode;
  wrapRef.current = wrap;
  columnsRef.current = columns;

  const focusSetKey = targets.map((t) => t.id).join("|");

  useEffect(() => {
    if (targets.length === 0) {
      setActiveIndex(0);
      return;
    }
    // New focus set (e.g. account menu opened) — start at first item.
    setActiveIndex(0);
  }, [targets.length, focusSetKey]);

  useEffect(() => {
    const list = targetsRef.current;
    const target = list[activeIndex];
    if (!target?.element) return;
    target.element.classList.add("is-focused");
    for (const t of list) {
      if (t !== target) t.element?.classList.remove("is-focused");
    }
    target.element.focus({ preventScroll: false });
    target.element.scrollIntoView({
      block: "nearest",
      inline: "nearest",
      behavior: "smooth",
    });
    return () => {
      target.element?.classList.remove("is-focused");
    };
  }, [activeIndex, targets]);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;

    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(isGamepadConnected());
    window.addEventListener("gamepadconnected", onConnect);
    window.addEventListener("gamepaddisconnected", onDisconnect);

    let raf = 0;

    const moveIndex = (delta: number, action: GamepadAction) => {
      const list = targetsRef.current;
      if (list.length === 0) return;
      setActiveIndex((current) => {
        let next = current + delta;
        if (wrapRef.current) {
          next = ((next % list.length) + list.length) % list.length;
        } else {
          next = Math.max(0, Math.min(list.length - 1, next));
        }
        return next;
      });
      setLastAction(action);
    };

    const moveSpatial = (action: GamepadAction) => {
      const list = targetsRef.current;
      if (list.length === 0) return;
      const current = Math.min(activeIndexRef.current, list.length - 1);
      const next = findSpatialNeighbor(list, current, action);
      if (next !== current) {
        setActiveIndex(next);
        setLastAction(action);
      }
    };

    const edge = (
      key: keyof PadButtons,
      pressed: boolean,
      fire: () => void,
    ) => {
      const was = prevRef.current[key];
      const now = Date.now();
      if (pressed && !was) {
        fire();
        lastFireRef.current[key] = now;
      } else if (pressed && was) {
        const last = lastFireRef.current[key] ?? 0;
        if (now - last >= REPEAT_MS) {
          fire();
          lastFireRef.current[key] = now;
        }
      }
    };

    const tick = () => {
      const pads = navigator.getGamepads?.() ?? [];
      const pad = Array.from(pads).find((p) => p != null) ?? null;
      setConnected(pad != null);

      if (pad) {
        const state = readPad(pad);
        const spatial = modeRef.current === "spatial";
        const cols = Math.max(1, columnsRef.current);

        if (spatial) {
          edge("up", state.up, () => moveSpatial("up"));
          edge("down", state.down, () => moveSpatial("down"));
          edge("left", state.left, () => moveSpatial("left"));
          edge("right", state.right, () => moveSpatial("right"));
        } else {
          edge("up", state.up, () => moveIndex(-cols, "up"));
          edge("down", state.down, () => moveIndex(cols, "down"));
          edge("left", state.left, () => moveIndex(-1, "left"));
          edge("right", state.right, () => moveIndex(1, "right"));
        }

        edge("confirm", state.confirm, () => {
          const list = targetsRef.current;
          const idx =
            list.length === 0
              ? 0
              : Math.min(activeIndexRef.current, list.length - 1);
          const target = list[idx];
          if (target) {
            setLastAction("confirm");
            onConfirmRef.current?.(target, idx);
            target.element?.click();
          }
        });
        edge("back", state.back, () => {
          setLastAction("back");
          onBackRef.current?.();
        });
        edge("guide", state.guide, () => {
          setLastAction("guide");
          onGuideRef.current?.();
        });

        prevRef.current = state;
      } else {
        prevRef.current = emptyPad();
      }

      raf = window.requestAnimationFrame(tick);
    };

    raf = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("gamepadconnected", onConnect);
      window.removeEventListener("gamepaddisconnected", onDisconnect);
    };
  }, [enabled]);

  return {
    connected,
    activeIndex,
    targets,
    lastAction,
  };
}
