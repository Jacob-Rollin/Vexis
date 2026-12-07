import { useEffect, useRef, useState } from "react";

/** Home Attract arms after 3 minutes of controller / input inactivity. */
export const ATTRACT_IDLE_MS = 3 * 60 * 1000;

const ACTIVITY_EVENTS: (keyof WindowEventMap)[] = [
  "pointerdown",
  "pointermove",
  "keydown",
  "wheel",
  "touchstart",
];

const STICK_DEADZONE = 0.35;

type Options = {
  /** Arm only on Home with no emulator / modals. */
  enabled: boolean;
};

/**
 * Home-only Attract Mode idle gate.
 * Independent of useIdlePresence (5 min Away): Attract can show while Online.
 * Rising-edge pad digital + stick past deadzone count as activity.
 */
export function useAttractMode({ enabled }: Options): {
  active: boolean;
  dismiss: () => void;
} {
  const [active, setActive] = useState(false);
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const activeRef = useRef(false);
  activeRef.current = active;

  useEffect(() => {
    if (!enabled) {
      setActive(false);
      return;
    }

    let idleTimer: number | null = null;
    let lastActivity = Date.now();

    const clearIdle = () => {
      if (idleTimer != null) {
        window.clearTimeout(idleTimer);
        idleTimer = null;
      }
    };

    const scheduleIdle = () => {
      clearIdle();
      if (!enabledRef.current) return;
      const remaining = Math.max(0, ATTRACT_IDLE_MS - (Date.now() - lastActivity));
      idleTimer = window.setTimeout(() => {
        if (!enabledRef.current) return;
        setActive(true);
      }, remaining);
    };

    const onActivity = () => {
      lastActivity = Date.now();
      if (activeRef.current) {
        // Dismiss is owned by the overlay capture layer so Resume CTAs
        // under the glass never receive the same event. Activity here
        // only restarts the arm timer after a dismiss.
        return;
      }
      scheduleIdle();
    };

    let raf = 0;
    let prevPacked = "";
    const pollPad = () => {
      const pads = navigator.getGamepads?.() ?? [];
      let packed = "";
      for (const pad of pads) {
        if (!pad) continue;
        for (const btn of pad.buttons) {
          if (btn.pressed) packed += "1";
        }
        for (const axis of pad.axes) {
          if (Math.abs(axis) > STICK_DEADZONE) packed += "a";
        }
      }
      if (packed && packed !== prevPacked) {
        if (activeRef.current) {
          // Overlay captures pad via its own poll while visible.
        } else {
          onActivity();
        }
      }
      prevPacked = packed;
      raf = window.requestAnimationFrame(pollPad);
    };
    raf = window.requestAnimationFrame(pollPad);

    for (const ev of ACTIVITY_EVENTS) {
      window.addEventListener(ev, onActivity, { passive: true });
    }
    scheduleIdle();

    return () => {
      clearIdle();
      window.cancelAnimationFrame(raf);
      for (const ev of ACTIVITY_EVENTS) {
        window.removeEventListener(ev, onActivity);
      }
    };
  }, [enabled]);

  // Leaving Home / opening a modal must tear Attract down immediately.
  useEffect(() => {
    if (!enabled) setActive(false);
  }, [enabled]);

  const dismiss = () => {
    setActive(false);
  };

  return { active, dismiss };
}
