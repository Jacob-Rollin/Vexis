import { useEffect, useRef, useState } from "react";
import type { GamepadFocusTarget } from "../types";

export type GamepadNavigationState = {
  connected: boolean;
  activeIndex: number;
  targets: GamepadFocusTarget[];
  /** Last discrete action (for UI hints). */
  lastAction: GamepadAction | null;
};

export type GamepadAction = "up" | "down" | "left" | "right" | "confirm" | "back";

export type UseGamepadNavigationOptions = {
  targets?: GamepadFocusTarget[];
  enabled?: boolean;
  /** Called when A / confirm is pressed on the focused target. */
  onConfirm?: (target: GamepadFocusTarget, index: number) => void;
  /** Called when B / back is pressed. */
  onBack?: () => void;
  /** Wrap focus at row ends (default true). */
  wrap?: boolean;
  /** Columns for 2D grid navigation (default 1 = vertical list). */
  columns?: number;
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
    wrap = true,
    columns = 1,
  } = options;

  const [connected, setConnected] = useState(isGamepadConnected);
  const [activeIndex, setActiveIndex] = useState(0);
  const [lastAction, setLastAction] = useState<GamepadAction | null>(null);

  const targetsRef = useRef(targets);
  const onConfirmRef = useRef(onConfirm);
  const onBackRef = useRef(onBack);
  const activeIndexRef = useRef(activeIndex);
  const prevRef = useRef<PadButtons>(emptyPad());
  const lastFireRef = useRef<Record<string, number>>({});

  targetsRef.current = targets;
  onConfirmRef.current = onConfirm;
  onBackRef.current = onBack;
  activeIndexRef.current = activeIndex;

  useEffect(() => {
    if (targets.length === 0) {
      setActiveIndex(0);
      return;
    }
    setActiveIndex((i) => Math.min(i, targets.length - 1));
  }, [targets.length]);

  useEffect(() => {
    const list = targetsRef.current;
    const target = list[activeIndex];
    if (!target?.element) return;
    target.element.focus({ preventScroll: false });
    target.element.scrollIntoView({
      block: "nearest",
      inline: "nearest",
      behavior: "smooth",
    });
  }, [activeIndex, targets]);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;

    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(isGamepadConnected());
    window.addEventListener("gamepadconnected", onConnect);
    window.addEventListener("gamepaddisconnected", onDisconnect);

    let raf = 0;

    const move = (delta: number, action: GamepadAction) => {
      const list = targetsRef.current;
      if (list.length === 0) return;
      setActiveIndex((current) => {
        let next = current + delta;
        if (wrap) {
          next = ((next % list.length) + list.length) % list.length;
        } else {
          next = Math.max(0, Math.min(list.length - 1, next));
        }
        return next;
      });
      setLastAction(action);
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
        const cols = Math.max(1, columns);

        edge("up", state.up, () => move(-cols, "up"));
        edge("down", state.down, () => move(cols, "down"));
        edge("left", state.left, () => move(-1, "left"));
        edge("right", state.right, () => move(1, "right"));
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
  }, [enabled, wrap, columns]);

  return {
    connected,
    activeIndex,
    targets,
    lastAction,
  };
}
