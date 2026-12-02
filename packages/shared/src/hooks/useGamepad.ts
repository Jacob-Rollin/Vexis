import { useEffect, useRef, useState } from "react";
// Import via package audio entry so Vite resolves one uiSfx module instance
// (same path as `@retro-gaming/shared` re-exports / desktop aliases).
import {
  playUiSfx,
  playUiSfxForMove,
  playUiSfxForTab,
} from "../audio/uiSfx";
import type { GamepadFocusTarget } from "../types";
import {
  pickSpatialNeighborFromElements,
  type SpatialDirection,
} from "./spatialNav";

export type GamepadNavigationState = {
  connected: boolean;
  activeIndex: number;
  targets: GamepadFocusTarget[];
  /** Last discrete action (for UI hints). */
  lastAction: GamepadAction | null;
  /** Detected pad family for face/shoulder button labels. */
  padFamily: PadFamily;
};

export type PadFamily = "xbox" | "playstation" | "generic";

export type GamepadAction =
  | "up"
  | "down"
  | "left"
  | "right"
  | "confirm"
  | "back"
  | "guide"
  | "shoulderLeft"
  | "shoulderRight"
  | "triggerLeft"
  | "triggerRight"
  | "faceWest"
  | "faceNorth"
  | "start";

export type UseGamepadNavigationOptions = {
  targets?: GamepadFocusTarget[];
  enabled?: boolean;
  /**
   * Called when A / confirm is pressed on the focused target.
   * Return `false` to skip the default `.click()` (e.g. open OSK on inputs).
   */
  onConfirm?: (
    target: GamepadFocusTarget,
    index: number,
  ) => void | boolean;
  /**
   * Called when B / back is pressed.
   * Return `false` to consume the press without the default back SFX
   * (e.g. residual B after OSK dismiss — no navigation, no cue).
   */
  onBack?: () => void | boolean;
  /**
   * Called when the system Guide / PS button is pressed (buttons[16]),
   * or Y / Triangle as a fallback when the OS hides the Guide button
   * and `onFaceNorth` is not provided.
   * Opens the console Guide menu (Close game, Invite friends, Log out, Quit app).
   */
  onGuide?: () => void;
  /** LB / L1 — Gamepad API button 4. */
  onShoulderLeft?: () => void;
  /** RB / R1 — Gamepad API button 5. */
  onShoulderRight?: () => void;
  /** LT / L2 — Gamepad API button 6 (analog threshold). */
  onTriggerLeft?: () => void;
  /** RT / R2 — Gamepad API button 7 (analog threshold). */
  onTriggerRight?: () => void;
  /** X / □ — Gamepad API button 2 (e.g. Library Filter / OSK backspace). */
  onFaceWest?: () => void;
  /**
   * Y / △ — Gamepad API button 3 (e.g. Library Sort).
   * When set, Y no longer acts as Guide fallback.
   */
  onFaceNorth?: () => void;
  /**
   * Start / Options — Gamepad API button 9 (e.g. OSK submit).
   * Keyboard Enter is handled by the caller when needed.
   */
  onStart?: () => void;
  /** Wrap focus at row ends (default true). Index mode only. */
  wrap?: boolean;
  /** Columns for 2D grid navigation (default 1 = vertical list). Index mode only. */
  columns?: number;
  /**
   * `spatial` picks the nearest visible neighbor by bounding box (default —
   * console shell, overlays, OSK). `index` uses flat list + columns (legacy).
   */
  mode?: "index" | "spatial";
  /**
   * Play console UI SFX on focus move / confirm / back / guide (default true).
   * Mute + reduced-motion are handled inside `playUiSfx`.
   */
  uiSfx?: boolean;
  /**
   * When this value changes, drop remembered focus and land on
   * `initialFocusId` or the first non-chrome target. Use when opening
   * overlays like System so a prior visit to About is not restored under
   * residual A — and when entering game detail so Play is selected.
   */
  focusResetKey?: string | number | null;
  /**
   * Preferred target id when the focus set resets / first mounts.
   * Used by OSK to land on a letter key instead of the leading `1`, and by
   * ConsoleShell game detail to land on Play instead of top nav.
   */
  initialFocusId?: string | null;
  /**
   * Optional override before spatial/index D-pad moves.
   * Return a target id to jump there, `false` to consume the press without
   * moving, or void/`undefined` for default neighbor picking.
   */
  onDirection?: (
    direction: SpatialDirection,
    from: GamepadFocusTarget,
  ) => string | false | void;
};

const REPEAT_MS = 220;
const DEADZONE = 0.55;

const TRIGGER_THRESHOLD = 0.55;

/**
 * Shell chrome focus ids — prefer page content when restoring / resetting
 * focus so the active top-nav tab is not left with a focus ring (active state
 * is the underline only). Also skip when recovering after Library → detail.
 */
export const CONSOLE_CHROME_FOCUS_ID =
  /^(rail-|menu-|notifications-bell|account-avatar|console-clock|profile|primary-)/;

/**
 * Library toolbar / filter chips — skip on initial land so couch focus hits
 * the first cover (Play path), not Search OSK.
 */
export const LIBRARY_TOOLBAR_FOCUS_ID =
  /^(library-filter|library-refresh|library-add|library-tab-|library-sort)/;

function isInitialLandChrome(id: string): boolean {
  return CONSOLE_CHROME_FOCUS_ID.test(id) || LIBRARY_TOOLBAR_FOCUS_ID.test(id);
}

function firstContentFocusIndex(
  list: ReadonlyArray<GamepadFocusTarget>,
): number {
  const idx = list.findIndex((t) => !isInitialLandChrome(t.id));
  return idx >= 0 ? idx : 0;
}

type PadButtons = {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  confirm: boolean;
  back: boolean;
  guide: boolean;
  /** True only for Gamepad buttons[16] (not Y/△ fallback). */
  guideSystem: boolean;
  shoulderLeft: boolean;
  shoulderRight: boolean;
  triggerLeft: boolean;
  triggerRight: boolean;
  faceWest: boolean;
  faceNorth: boolean;
  /** Select / Back / View — buttons[8]. */
  select: boolean;
  /** Start / Options — buttons[9]. */
  start: boolean;
};

function triggerPressed(
  button: GamepadButton | undefined,
): boolean {
  if (!button) return false;
  if (button.pressed) return true;
  return (button.value ?? 0) >= TRIGGER_THRESHOLD;
}

function readPad(pad: Gamepad): PadButtons {
  const buttons = pad.buttons;
  const axes = pad.axes;
  const dpadUp = buttons[12]?.pressed ?? false;
  const dpadDown = buttons[13]?.pressed ?? false;
  const dpadLeft = buttons[14]?.pressed ?? false;
  const dpadRight = buttons[15]?.pressed ?? false;
  const stickX = axes[0] ?? 0;
  const stickY = axes[1] ?? 0;
  // Standard mapping: 16 = Xbox Guide / PlayStation button (often OS-reserved).
  const guideSystem = Boolean(buttons[16]?.pressed);
  const faceNorth = Boolean(buttons[3]?.pressed); // Y / Triangle
  const faceWest = Boolean(buttons[2]?.pressed); // X / Square
  const select = Boolean(buttons[8]?.pressed); // Select / Back / View
  const start = Boolean(buttons[9]?.pressed); // Start / Options

  return {
    up: dpadUp || stickY < -DEADZONE,
    down: dpadDown || stickY > DEADZONE,
    left: dpadLeft || stickX < -DEADZONE,
    right: dpadRight || stickX > DEADZONE,
    confirm: Boolean(buttons[0]?.pressed), // A / Cross
    back: Boolean(buttons[1]?.pressed), // B / Circle
    // guideFallback applied in the poll loop when onFaceNorth is absent.
    guide: guideSystem,
    guideSystem,
    shoulderLeft: Boolean(buttons[4]?.pressed), // LB / L1
    shoulderRight: Boolean(buttons[5]?.pressed), // RB / R1
    triggerLeft: triggerPressed(buttons[6]), // LT / L2
    triggerRight: triggerPressed(buttons[7]), // RT / R2
    faceWest,
    faceNorth,
    select,
    start,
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
    guideSystem: false,
    shoulderLeft: false,
    shoulderRight: false,
    triggerLeft: false,
    triggerRight: false,
    faceWest: false,
    faceNorth: false,
    select: false,
    start: false,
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

/** Infer Xbox vs PlayStation from Gamepad.id / vendor hints. */
export function detectPadFamily(pad: Gamepad | null | undefined): PadFamily {
  if (!pad) return "generic";
  const id = pad.id.toLowerCase();
  if (
    /playstation|dualshock|dualsense|sony|054c|09cc|0ce6|05c4/.test(id)
  ) {
    return "playstation";
  }
  if (/xbox|xinput|microsoft|045e|028e|02ea|02fd|0b12|0b13/.test(id)) {
    return "xbox";
  }
  // Standard Gamepad mapping is Xbox-ordered; default labels to Xbox.
  return "generic";
}

/** Face / shoulder / trigger hint labels for the connected pad family. */
export function padHintLabels(family: PadFamily): {
  confirm: string;
  back: string;
  guide: string;
  shoulderLeft: string;
  shoulderRight: string;
  shoulders: string;
  triggerLeft: string;
  triggerRight: string;
  triggers: string;
  faceWest: string;
  faceNorth: string;
  /** Start (Xbox) / Options (PlayStation). */
  start: string;
} {
  if (family === "playstation") {
    return {
      confirm: "×",
      back: "○",
      guide: "PS / △",
      shoulderLeft: "L1",
      shoulderRight: "R1",
      shoulders: "L1/R1",
      triggerLeft: "L2",
      triggerRight: "R2",
      triggers: "L2/R2",
      faceWest: "□",
      faceNorth: "△",
      start: "Options",
    };
  }
  // Xbox + generic (Standard Gamepad)
  return {
    confirm: "A",
    back: "B",
    guide: "Guide / Y",
    shoulderLeft: "LB",
    shoulderRight: "RB",
    shoulders: "LB/RB",
    triggerLeft: "LT",
    triggerRight: "RT",
    triggers: "LT/RT",
    faceWest: "X",
    faceNorth: "Y",
    start: "Start",
  };
}

function findSpatialNeighbor(
  list: GamepadFocusTarget[],
  currentIndex: number,
  direction: GamepadAction,
): number {
  if (
    direction !== "up" &&
    direction !== "down" &&
    direction !== "left" &&
    direction !== "right"
  ) {
    return currentIndex;
  }
  return pickSpatialNeighborFromElements(
    list.map((t) => t.element),
    currentIndex,
    direction as SpatialDirection,
  );
}

/**
 * Gamepad API focus navigation for the desktop console shell.
 * D-pad / left stick moves focus; A confirms; B backs; LB/RB cycle primary menu;
 * LT/RT available for secondary filters (e.g. Library systems).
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
    onShoulderLeft,
    onShoulderRight,
    onTriggerLeft,
    onTriggerRight,
    onFaceWest,
    onFaceNorth,
    onStart,
    wrap = true,
    columns = 1,
    mode = "spatial",
    uiSfx = true,
    focusResetKey = null,
    initialFocusId = null,
    onDirection,
  } = options;

  const [connected, setConnected] = useState(isGamepadConnected);
  const [activeIndex, setActiveIndex] = useState(0);
  const [lastAction, setLastAction] = useState<GamepadAction | null>(null);
  const [padFamily, setPadFamily] = useState<PadFamily>("generic");

  const targetsRef = useRef(targets);
  const onConfirmRef = useRef(onConfirm);
  const onBackRef = useRef(onBack);
  const onGuideRef = useRef(onGuide);
  const onShoulderLeftRef = useRef(onShoulderLeft);
  const onShoulderRightRef = useRef(onShoulderRight);
  const onTriggerLeftRef = useRef(onTriggerLeft);
  const onTriggerRightRef = useRef(onTriggerRight);
  const onFaceWestRef = useRef(onFaceWest);
  const onFaceNorthRef = useRef(onFaceNorth);
  const onStartRef = useRef(onStart);
  const onDirectionRef = useRef(onDirection);
  const activeIndexRef = useRef(activeIndex);
  const prevRef = useRef<PadButtons>(emptyPad());
  const lastFireRef = useRef<Record<string, number>>({});
  const modeRef = useRef(mode);
  const wrapRef = useRef(wrap);
  const columnsRef = useRef(columns);
  const uiSfxRef = useRef(uiSfx);
  const initialFocusIdRef = useRef(initialFocusId);

  targetsRef.current = targets;
  onConfirmRef.current = onConfirm;
  onBackRef.current = onBack;
  onGuideRef.current = onGuide;
  onShoulderLeftRef.current = onShoulderLeft;
  onShoulderRightRef.current = onShoulderRight;
  onTriggerLeftRef.current = onTriggerLeft;
  onTriggerRightRef.current = onTriggerRight;
  onFaceWestRef.current = onFaceWest;
  onFaceNorthRef.current = onFaceNorth;
  onStartRef.current = onStart;
  onDirectionRef.current = onDirection;
  activeIndexRef.current = activeIndex;
  modeRef.current = mode;
  wrapRef.current = wrap;
  columnsRef.current = columns;
  uiSfxRef.current = uiSfx;
  initialFocusIdRef.current = initialFocusId;

  const focusSetKey = targets.map((t) => t.id).join("|");
  /** Last focused target id — survives list rebuilds (tab filters, nav). */
  const lastFocusIdRef = useRef<string | null>(null);
  const prevFocusResetKeyRef = useRef(focusResetKey);

  useEffect(() => {
    if (targets.length === 0) {
      setActiveIndex(0);
      return;
    }

    const resetChanged = prevFocusResetKeyRef.current !== focusResetKey;
    prevFocusResetKeyRef.current = focusResetKey;
    if (resetChanged && focusResetKey != null) {
      lastFocusIdRef.current = null;
      // Overlay / detail open: prefer initialFocusId, else first content row —
      // never restore a stale System → About focus under residual A, and never
      // land on top-bar Home when opening a game from Library. Skip shell chrome
      // so active tabs keep underline-only selection instead of a leftover ring.
      const preferred = initialFocusIdRef.current;
      if (preferred) {
        const idx = targets.findIndex((t) => t.id === preferred);
        if (idx >= 0) {
          setActiveIndex(idx);
        }
        // Preferred missing (layout harvest still pending): keep lastFocusId
        // cleared so the next focusSetKey pass lands via preferred below —
        // do not fall through to index 0 (profile / primary-home).
      } else {
        setActiveIndex(firstContentFocusIndex(targets));
      }
      return;
    }

    const prevId = lastFocusIdRef.current;
    if (prevId) {
      const kept = targets.findIndex((t) => t.id === prevId);
      if (kept >= 0) {
        setActiveIndex(kept);
        return;
      }
    }
    // Previous node left the tree (e.g. Library tab swap). Stay in content —
    // never snap back to top-left chrome (brand / primary tabs) after a selection.
    const preferred = initialFocusIdRef.current;
    if (preferred) {
      const idx = targets.findIndex((t) => t.id === preferred);
      if (idx >= 0) {
        setActiveIndex(idx);
        return;
      }
    }
    const contentIdx = firstContentFocusIndex(targets);
    setActiveIndex((current) => {
      if (current >= 0 && current < targets.length) {
        const id = targets[current]?.id ?? "";
        if (id && !CONSOLE_CHROME_FOCUS_ID.test(id)) return current;
      }
      return contentIdx;
    });
  }, [targets.length, focusSetKey, focusResetKey]);

  useEffect(() => {
    const list = targetsRef.current;
    const target = list[activeIndex];
    if (!target?.element) return;
    lastFocusIdRef.current = target.id;
    target.element.classList.add("is-focused");
    for (const t of list) {
      if (t !== target) t.element?.classList.remove("is-focused");
    }
    // Keep focused tile/row in view without jumping the whole page (console feel).
    target.element.focus({ preventScroll: true });
    target.element.scrollIntoView({
      block: "nearest",
      inline: "nearest",
      behavior: "smooth",
    });
    // Horizontal carousels (home rows, library strips): center when possible.
    const row = target.element.closest(
      ".home-row-track, .library-grid, .console-primary-menu, [data-console-scroll-row]",
    );
    if (row instanceof HTMLElement && row !== target.element) {
      const rowRect = row.getBoundingClientRect();
      const elRect = target.element.getBoundingClientRect();
      const overflowX = row.scrollWidth > row.clientWidth + 4;
      if (overflowX) {
        const delta =
          elRect.left +
          elRect.width / 2 -
          (rowRect.left + rowRect.width / 2);
        row.scrollBy({ left: delta, behavior: "smooth" });
      }
    }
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

    // Adopt currently held buttons as "already pressed" so re-enabling after an
    // overlay (OSK, wizard, update prompt) does not treat residual B/A/X as a
    // fresh rising edge — e.g. B dismissing the OSK must not also navigate Back.
    const padsAtEnable = navigator.getGamepads?.() ?? [];
    const padAtEnable =
      Array.from(padsAtEnable).find((p) => p != null) ?? null;
    prevRef.current = padAtEnable ? readPad(padAtEnable) : emptyPad();

    // Restore DOM focus to the remembered target when pad ownership returns
    // (update toast / OSK closed). Overlay loops call element.focus() while
    // open; without this, re-enable leaves focus on a removed node / body.
    const listAtEnable = targetsRef.current;
    const idxAtEnable = Math.min(
      activeIndexRef.current,
      Math.max(0, listAtEnable.length - 1),
    );
    const restoreTarget = listAtEnable[idxAtEnable];
    if (restoreTarget?.element) {
      lastFocusIdRef.current = restoreTarget.id;
      restoreTarget.element.classList.add("is-focused");
      for (const t of listAtEnable) {
        if (t !== restoreTarget) t.element?.classList.remove("is-focused");
      }
      restoreTarget.element.focus({ preventScroll: true });
    }

    let raf = 0;

    const applyDirectionOverride = (
      action: GamepadAction,
      current: number,
      list: GamepadFocusTarget[],
    ): boolean => {
      if (
        action !== "up" &&
        action !== "down" &&
        action !== "left" &&
        action !== "right"
      ) {
        return false;
      }
      const from = list[current];
      if (!from || !onDirectionRef.current) return false;
      const override = onDirectionRef.current(action, from);
      if (override === false) {
        setLastAction(action);
        return true;
      }
      if (typeof override === "string" && override) {
        const idx = list.findIndex((t) => t.id === override);
        if (idx >= 0 && idx !== current) {
          setActiveIndex(idx);
          setLastAction(action);
          if (uiSfxRef.current) playUiSfxForMove(action);
        } else {
          setLastAction(action);
        }
        return true;
      }
      return false;
    };

    const moveIndex = (delta: number, action: GamepadAction) => {
      const list = targetsRef.current;
      if (list.length === 0) return;
      const current = Math.min(activeIndexRef.current, list.length - 1);
      if (applyDirectionOverride(action, current, list)) return;
      let next = current + delta;
      if (wrapRef.current) {
        next = ((next % list.length) + list.length) % list.length;
      } else {
        next = Math.max(0, Math.min(list.length - 1, next));
      }
      if (next === current) {
        setLastAction(action);
        return;
      }
      setActiveIndex(next);
      setLastAction(action);
      if (
        uiSfxRef.current &&
        (action === "up" ||
          action === "down" ||
          action === "left" ||
          action === "right")
      ) {
        playUiSfxForMove(action);
      }
    };

    const moveSpatial = (action: GamepadAction) => {
      const list = targetsRef.current;
      if (list.length === 0) return;
      const current = Math.min(activeIndexRef.current, list.length - 1);
      if (applyDirectionOverride(action, current, list)) return;
      const next = findSpatialNeighbor(list, current, action);
      if (next !== current) {
        setActiveIndex(next);
        setLastAction(action);
        if (
          uiSfxRef.current &&
          (action === "up" ||
            action === "down" ||
            action === "left" ||
            action === "right")
        ) {
          playUiSfxForMove(action);
        }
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
      setPadFamily(detectPadFamily(pad));

      if (pad) {
        const state = readPad(pad);

        // Start+Select is the Vexis Guide chord — consume it before D-pad /
        // confirm / shoulders so it never leaks into tab cycles or clicks.
        const comboGuide =
          state.select &&
          state.start &&
          !(prevRef.current.select && prevRef.current.start);
        if (comboGuide) {
          setLastAction("guide");
          try {
            (
              window as unknown as {
                retroConsole?: { guide?: { notifyPressed?: () => void } };
              }
            ).retroConsole?.guide?.notifyPressed?.();
          } catch {
            /* ignore */
          }
          onGuideRef.current?.();
          prevRef.current = state;
          raf = window.requestAnimationFrame(tick);
          return;
        }
        if (state.select && state.start) {
          prevRef.current = state;
          raf = window.requestAnimationFrame(tick);
          return;
        }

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
            if (uiSfxRef.current) playUiSfx("confirm");
            const allowClick = onConfirmRef.current?.(target, idx);
            if (allowClick === false) return;
            target.element?.click();
          }
        });

        // Back / Guide / shoulders: rising edge only (no hold-repeat).
        if (state.back && !prevRef.current.back) {
          setLastAction("back");
          const backResult = onBackRef.current?.();
          // `false` = consumed (e.g. OSK residual suppress) — no back SFX.
          if (backResult !== false && uiSfxRef.current) playUiSfx("back");
        }
        if (state.guide && !prevRef.current.guide) {
          setLastAction("guide");
          // Real Guide/PS (16): notify main so ownership reclaim can race Steam.
          if (state.guideSystem) {
            try {
              (
                window as unknown as {
                  retroConsole?: { guide?: { notifyPressed?: () => void } };
                }
              ).retroConsole?.guide?.notifyPressed?.();
            } catch {
              /* ignore */
            }
          }
          // Open/close timbre is chosen by the shell via playUiSfx(guide*).
          onGuideRef.current?.();
        }
        if (state.faceWest && !prevRef.current.faceWest) {
          setLastAction("faceWest");
          if (uiSfxRef.current) playUiSfx("confirm");
          onFaceWestRef.current?.();
        }
        if (state.faceNorth && !prevRef.current.faceNorth) {
          setLastAction("faceNorth");
          if (onFaceNorthRef.current) {
            if (uiSfxRef.current) playUiSfx("confirm");
            onFaceNorthRef.current();
          } else {
            // Y / △ living-room Guide fallback when OS hides buttons[16].
            setLastAction("guide");
            onGuideRef.current?.();
          }
        }
        if (state.start && !prevRef.current.start && !state.select) {
          setLastAction("start");
          if (onStartRef.current) {
            if (uiSfxRef.current) playUiSfx("confirm");
            onStartRef.current();
          }
        }
        if (state.shoulderLeft && !prevRef.current.shoulderLeft) {
          setLastAction("shoulderLeft");
          if (uiSfxRef.current) playUiSfxForTab("left");
          onShoulderLeftRef.current?.();
        }
        if (state.shoulderRight && !prevRef.current.shoulderRight) {
          setLastAction("shoulderRight");
          if (uiSfxRef.current) playUiSfxForTab("right");
          onShoulderRightRef.current?.();
        }
        if (state.triggerLeft && !prevRef.current.triggerLeft) {
          setLastAction("triggerLeft");
          if (uiSfxRef.current) playUiSfxForTab("left");
          onTriggerLeftRef.current?.();
        }
        if (state.triggerRight && !prevRef.current.triggerRight) {
          setLastAction("triggerRight");
          if (uiSfxRef.current) playUiSfxForTab("right");
          onTriggerRightRef.current?.();
        }

        prevRef.current = state;
      } else {
        prevRef.current = emptyPad();
        setPadFamily("generic");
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
    padFamily,
  };
}
