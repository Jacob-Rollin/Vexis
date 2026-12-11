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
import { isLiveGamepad, resolveGamepadSlot } from "./gamepadSlot";
import { markPadDrivingUi, PAD_ACTIVE_CLASS } from "./padCursor";

export { isLiveGamepad, resolveGamepadSlot } from "./gamepadSlot";
export { markPadDrivingUi, PAD_ACTIVE_CLASS } from "./padCursor";

/** overflow-y is a scrolling mode (not hidden/visible). */
function isScrollYContainer(node: HTMLElement): boolean {
  const style = window.getComputedStyle(node);
  const oy = style.overflowY;
  return oy === "auto" || oy === "scroll" || oy === "overlay";
}

/** True when a node can scroll vertically right now (content overflows). */
export function isVerticallyScrollablePort(node: HTMLElement): boolean {
  return isScrollYContainer(node) && node.scrollHeight > node.clientHeight + 4;
}

/**
 * Nearest ancestor that owns vertical scrolling.
 * Prefer `[data-console-scroll-y]` (Library grid) even before content overflows.
 * Do NOT grab `.console-main` when it is overflow:hidden and a child port
 * scrolls — that left bottom-row tiles clipped under the docked meta strip.
 */
export function resolveVerticalScrollPort(
  el: HTMLElement,
): HTMLElement | null {
  const marked = el.closest<HTMLElement>("[data-console-scroll-y]");
  if (marked && isScrollYContainer(marked)) return marked;

  let node: HTMLElement | null = el.parentElement;
  let fallback: HTMLElement | null = null;
  while (node && node !== document.body) {
    if (isVerticallyScrollablePort(node)) return node;
    if (!fallback && isScrollYContainer(node)) fallback = node;
    node = node.parentElement;
  }
  return fallback;
}

/**
 * Scroll only the nearest vertical overflow port so the focused control stays
 * inside with a ring gutter. Avoids native scrollIntoView stacking smooth
 * scrolls across transformed ancestors (console page fade-up roots), which
 * left Profile / long pages unable to return to scrollTop 0.
 */
export function scrollFocusIntoNearestPort(
  el: HTMLElement,
  opts?: { behavior?: ScrollBehavior; padding?: number },
): void {
  const behavior = opts?.behavior ?? "smooth";
  const padding = opts?.padding ?? 28;
  const port = resolveVerticalScrollPort(el);
  // Fixed overlays (Compare / System / Update / …) are viewport-centered —
  // never scroll console-main toward their Close/action nodes. Edit Profile /
  // Change Avatar still need their own `[data-console-scroll-y]` port scrolled
  // so pad focus below the avatar frame stays visible.
  const inProfileEditOrAvatar = Boolean(
    el.closest("[data-profile-edit], [data-avatar-picker]"),
  );
  if (
    el.closest(
      "[data-friend-profile-compare], [data-system-power], [data-update-prompt], [data-profile-edit], [data-avatar-picker], [data-link-ra], [data-friend-options], [data-quick-chat]",
    ) &&
    !inProfileEditOrAvatar
  ) {
    return;
  }
  if (inProfileEditOrAvatar && !port) {
    return;
  }
  if (!port) {
    el.scrollIntoView({ block: "nearest", inline: "nearest", behavior });
    return;
  }
  const portRect = port.getBoundingClientRect();
  // Store featured: scroll the whole `.store-hero` so Install/Details focus
  // cannot leave the title/copy clipped under the top of the scrollport/nav.
  const storeHero = el.closest<HTMLElement>(".store-hero");
  const alignEl = storeHero ?? el;
  const elRect = alignEl.getBoundingClientRect();
  // Honor author scroll-margin (Library cards / Store hero set ring inset).
  const cs = window.getComputedStyle(alignEl);
  const marginTop = Number.parseFloat(cs.scrollMarginTop) || 0;
  const marginBottom = Number.parseFloat(cs.scrollMarginBottom) || 0;
  const padTop = Math.max(padding, marginTop);
  const padBottom = Math.max(padding, marginBottom);
  let dy = 0;
  if (elRect.top < portRect.top + padTop) {
    dy = elRect.top - portRect.top - padTop;
  } else if (elRect.bottom > portRect.bottom - padBottom) {
    dy = elRect.bottom - portRect.bottom + padBottom;
    // Prefer keeping the featured block's top visible when a tall hero + CTA
    // would otherwise scroll the copy under the port edge.
    if (storeHero) {
      const heroTopDy = storeHero.getBoundingClientRect().top - portRect.top - padTop;
      if (heroTopDy < 0) dy = Math.min(dy, heroTopDy);
    }
  }
  // Content-space top of the focused control — used to snap menus/popups home
  // when pad-navigating back to the first fields (Edit Profile Display name).
  const elTopInContent = elRect.top - portRect.top + port.scrollTop;
  // Friend/own Profile hub CTAs live in the first screen; after deep medal
  // scroll, pad-Up onto those controls must reveal the page top again.
  const profileTopSnap = Boolean(
    el.closest("[data-friend-profile], .account-profile-screen") &&
      (el.closest(".account-profile-hub") ||
        /^friend-profile-|^account-profile-|^account-edit|^account-avatar|^account-status|^medals-filter-/.test(
          el.getAttribute("data-console-focus") || "",
        )),
  );
  const topBand = Math.max(
    padTop + 140,
    profileTopSnap ? port.clientHeight * 0.9 : 0,
  );
  if (dy !== 0) {
    const maxTop = Math.max(0, port.scrollHeight - port.clientHeight);
    const next = Math.max(0, Math.min(maxTop, port.scrollTop + dy));
    // Navigating up into the top band — snap to 0 so modal headers / first
    // fields aren't left clipped by smooth residual scroll.
    if (dy < 0 && elTopInContent <= topBand) {
      port.scrollTo({ top: 0, behavior: "auto" });
      return;
    }
    // Snap hard to 0 — smooth residual scroll left Store unable to reveal top.
    if (next <= 1 || (dy < 0 && next <= 48)) {
      port.scrollTo({ top: 0, behavior: "auto" });
    } else {
      port.scrollTo({ top: next, behavior: dy < 0 ? "auto" : behavior });
    }
  } else if (port.scrollTop > 0 && port.scrollTop < 2) {
    port.scrollTo({ top: 0, behavior: "auto" });
  } else if (
    dy === 0 &&
    port.scrollTop > 0 &&
    elTopInContent <= topBand &&
    elRect.top >= portRect.top - 2
  ) {
    // Already "nearest"-visible but still scrolled — pad-up to a top-band
    // control should still reveal the modal/header above it.
    port.scrollTo({ top: 0, behavior: "auto" });
  }
}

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
  | "start"
  | "select";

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
  /**
   * Select / Back / View — Gamepad API button 8, alone (not View+Menu chord).
   * Fires on release when Start was never held with Select (chord stays Guide).
   */
  onSelect?: () => void;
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
 * Library toolbar controls — skip on initial land so couch focus hits the
 * first cover (Play path), not Search OSK. Filter chips (`library-tab-*`) are
 * also excluded from D-pad harvest (LT/RT only); kept here as defense-in-depth.
 */
export const LIBRARY_TOOLBAR_FOCUS_ID =
  /^(library-filter|library-refresh|library-add|library-tab-|library-sort)/;

function isInitialLandChrome(id: string): boolean {
  return CONSOLE_CHROME_FOCUS_ID.test(id) || LIBRARY_TOOLBAR_FOCUS_ID.test(id);
}

/**
 * First non-chrome target, or `-1` when the list is empty / chrome-only.
 * Never fall back to the top-left profile chip (or other shell chrome) after a
 * Friends section-tab reset — that left a sticky focus ring with no hover.
 */
function firstContentFocusIndex(
  list: ReadonlyArray<GamepadFocusTarget>,
): number {
  return list.findIndex((t) => !isInitialLandChrome(t.id));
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
  return Array.from(pads).some((pad) => isLiveGamepad(pad));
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
  /** Select / View (Xbox) · Create/Share (PlayStation). */
  view: string;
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
      // DualSense Create / DualShock Share — text mark, no trademark SVG.
      view: "Create",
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
    // Geometric twin-square mark (View) — not Xbox trademark art.
    view: "⧉",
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
    onSelect,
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
  /** Bumped on connect/disconnect so the poll loop + listeners remount (Chrome stale slots). */
  const [padEpoch, setPadEpoch] = useState(0);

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
  const onSelectRef = useRef(onSelect);
  const onDirectionRef = useRef(onDirection);
  /** Select was held with Start this press → View+Menu chord, not Account. */
  const selectChordArmedRef = useRef(false);
  const activeIndexRef = useRef(activeIndex);
  const prevRef = useRef<PadButtons>(emptyPad());
  const lastFireRef = useRef<Record<string, number>>({});
  /** Remembered `Gamepad.index` — cleared on disconnect so reconnect adopts a fresh slot. */
  const padIndexRef = useRef<number | null>(null);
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
  onSelectRef.current = onSelect;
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
      setActiveIndex(-1);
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
    const target =
      activeIndex >= 0 && activeIndex < list.length
        ? list[activeIndex]
        : undefined;
    // No content target yet (e.g. Friends Notifications/Groups empty or still
    // harvesting) — clear every ring so the profile chip is not left lit.
    // Detached nodes after page cycle must not throw (no ErrorBoundary → black).
    if (!target?.element || !target.element.isConnected) {
      for (const t of list) t.element?.classList.remove("is-focused");
      return;
    }
    lastFocusIdRef.current = target.id;
    target.element.classList.add("is-focused");
    for (const t of list) {
      if (t !== target) t.element?.classList.remove("is-focused");
    }
    // Keep focused tile/row in view without jumping the whole page (console feel).
    // Prefer the nearest vertical scrollport (usually `.console-main`) over
    // native scrollIntoView — transformed page roots (animate-fade-up fill)
    // + nested overflow made Profile unable to scroll back to its header.
    target.element.focus({ preventScroll: true });
    scrollFocusIntoNearestPort(target.element);
    // Horizontal carousels (home rows, library strips): center when possible.
    const row = target.element.closest(
      ".home-row-track, .library-grid, .console-primary-tabs, [data-console-scroll-row]",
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
    // focusSetKey — not `targets` identity — so sameConsoleFocusTargets skips
    // do not still re-run classList/scroll work via a new array reference.
  }, [activeIndex, focusSetKey]);

  // Mouse / pen: adopt the hovered console target so pad rings don't stick on a
  // tile (e.g. Home Crash) while the cursor is on Play / another control.
  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;

    const onPointerOver = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
      if (document.documentElement.classList.contains(PAD_ACTIVE_CLASS)) return;
      const hit = (e.target as Element | null)?.closest?.("[data-console-focus]");
      if (!(hit instanceof HTMLElement)) return;
      const list = targetsRef.current;
      const idx = list.findIndex(
        (t) => t.element === hit || (t.element != null && t.element.contains(hit)),
      );
      if (idx < 0 || idx === activeIndexRef.current) return;
      setActiveIndex(idx);
    };

    window.addEventListener("pointerover", onPointerOver, { passive: true });
    return () => window.removeEventListener("pointerover", onPointerOver);
  }, [enabled, padEpoch, focusSetKey]);

  // Lifetime connect/disconnect listeners — bump padEpoch so the poll loop remounts.
  // Also re-wake after OS focus steal (Guide → Game Bar flash): Chromium stops
  // delivering pads until getGamepads() + poll remount — mouse click used to
  // be the only recovery; window focus / shell reclaim covers the no-mouse path.
  useEffect(() => {
    if (typeof window === "undefined") return;

    let lastWakeAt = 0;
    const wakePad = (preferred: number | null = padIndexRef.current) => {
      const now = Date.now();
      if (now - lastWakeAt < 80) return;
      lastWakeAt = now;
      void navigator.getGamepads?.();
      const pads = navigator.getGamepads?.() ?? [];
      const { pad, index } = resolveGamepadSlot(pads, preferred);
      padIndexRef.current = index;
      prevRef.current = pad ? readPad(pad) : emptyPad();
      lastFireRef.current = {};
      setConnected(pad != null);
      setPadFamily(detectPadFamily(pad));
      setPadEpoch((n) => n + 1);
    };

    const onConnect = (ev: GamepadEvent) => {
      // Wake Gamepad API + adopt the new slot. After idle disconnect/reconnect,
      // Chrome can leave a stale index; LB/RB rising edges die until remount.
      wakePad(ev.gamepad.index);
    };

    const onDisconnect = (ev: GamepadEvent) => {
      if (padIndexRef.current === ev.gamepad.index) {
        padIndexRef.current = null;
      }
      wakePad(null);
    };

    const onWindowFocus = () => wakePad();
    const onVisibility = () => {
      if (document.visibilityState === "visible") wakePad();
    };
    const onShellFocusRestored = () => wakePad();

    window.addEventListener("gamepadconnected", onConnect);
    window.addEventListener("gamepaddisconnected", onDisconnect);
    window.addEventListener("focus", onWindowFocus);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener(
      "vexis:shell-focus-restored",
      onShellFocusRestored,
    );
    // Boot → Who's Playing: gamepadconnected often fired during BootSplash
    // before this hook mounted, and window may already be "focused" so no
    // focus event arrives. One immediate wake adopts the live pad without a
    // mouse click (0.2.58 MO nuke removed incidental re-focus recovery).
    wakePad();
    return () => {
      window.removeEventListener("gamepadconnected", onConnect);
      window.removeEventListener("gamepaddisconnected", onDisconnect);
      window.removeEventListener("focus", onWindowFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener(
        "vexis:shell-focus-restored",
        onShellFocusRestored,
      );
    };
  }, []);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;

    /** Record pad action + hide OS cursor while the pad drives the shell. */
    const noteAction = (action: GamepadAction) => {
      setLastAction(action);
      markPadDrivingUi();
    };

    const snapshotPads = () => {
      // Fresh snapshot every call — never cache Gamepad objects across frames.
      void navigator.getGamepads?.();
      return navigator.getGamepads?.() ?? [];
    };

    /** Skip React churn when Chromium reports the same Gamepad.timestamp. */
    let lastPadTimestamp = -1;
    let lastPadIndex: number | null = null;
    let lastConnected: boolean | null = null;
    let lastFamily: ReturnType<typeof detectPadFamily> | null = null;

    const adoptPad = (preferred: number | null = padIndexRef.current) => {
      const { pad, index } = resolveGamepadSlot(snapshotPads(), preferred);
      padIndexRef.current = index;
      const nextConnected = pad != null;
      const nextFamily = detectPadFamily(pad);
      if (nextConnected !== lastConnected) {
        lastConnected = nextConnected;
        setConnected(nextConnected);
      }
      if (nextFamily !== lastFamily) {
        lastFamily = nextFamily;
        setPadFamily(nextFamily);
      }
      return pad;
    };

    // Adopt currently held buttons as "already pressed" so re-enabling after an
    // overlay (OSK, wizard, update prompt) does not treat residual B/A/X as a
    // fresh rising edge — e.g. B dismissing the OSK must not also navigate Back.
    const padAtEnable = adoptPad(padIndexRef.current);
    prevRef.current = padAtEnable ? readPad(padAtEnable) : emptyPad();

    // Restore DOM focus to the remembered target when pad ownership returns
    // (update toast / OSK closed). Overlay loops call element.focus() while
    // open; without this, re-enable leaves focus on a removed node / body.
    // Skip when activeIndex is -1 (chrome-only / section-tab empty land).
    const listAtEnable = targetsRef.current;
    const idxAtEnable = activeIndexRef.current;
    const restoreTarget =
      idxAtEnable >= 0 && idxAtEnable < listAtEnable.length
        ? listAtEnable[idxAtEnable]
        : undefined;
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
        noteAction(action);
        return true;
      }
      if (typeof override === "string" && override) {
        const idx = list.findIndex((t) => t.id === override);
        if (idx >= 0 && idx !== current) {
          setActiveIndex(idx);
          noteAction(action);
          if (uiSfxRef.current) playUiSfxForMove(action);
        } else {
          noteAction(action);
        }
        return true;
      }
      return false;
    };

    const landFromUnset = (action: GamepadAction): number | null => {
      const list = targetsRef.current;
      if (list.length === 0) return null;
      const content = firstContentFocusIndex(list);
      // Intentional D-pad after a chrome-only reset may enter the graph,
      // including the profile chip — just never auto-land there on tab reset.
      return content >= 0 ? content : 0;
    };

    const moveIndex = (delta: number, action: GamepadAction) => {
      const list = targetsRef.current;
      if (list.length === 0) return;
      if (activeIndexRef.current < 0) {
        const land = landFromUnset(action);
        if (land == null) return;
        setActiveIndex(land);
        noteAction(action);
        if (
          uiSfxRef.current &&
          (action === "up" ||
            action === "down" ||
            action === "left" ||
            action === "right")
        ) {
          playUiSfxForMove(action);
        }
        return;
      }
      const current = Math.min(activeIndexRef.current, list.length - 1);
      if (applyDirectionOverride(action, current, list)) return;
      let next = current + delta;
      if (wrapRef.current) {
        next = ((next % list.length) + list.length) % list.length;
      } else {
        next = Math.max(0, Math.min(list.length - 1, next));
      }
      if (next === current) {
        noteAction(action);
        return;
      }
      setActiveIndex(next);
      noteAction(action);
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
      if (activeIndexRef.current < 0) {
        const land = landFromUnset(action);
        if (land == null) return;
        setActiveIndex(land);
        noteAction(action);
        if (
          uiSfxRef.current &&
          (action === "up" ||
            action === "down" ||
            action === "left" ||
            action === "right")
        ) {
          playUiSfxForMove(action);
        }
        return;
      }
      const current = Math.min(activeIndexRef.current, list.length - 1);
      if (applyDirectionOverride(action, current, list)) return;
      const next = findSpatialNeighbor(list, current, action);
      if (next !== current) {
        setActiveIndex(next);
        noteAction(action);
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
      const pad = adoptPad(padIndexRef.current);

      if (pad) {
        // Change-only: same slot + timestamp → no new hardware edges.
        // Still rAF; and still tick while a D-pad/stick direction is held so
        // REPEAT_MS keep-alive works (timestamp often freezes during hold).
        const ts = typeof pad.timestamp === "number" ? pad.timestamp : -1;
        if (
          pad.index === lastPadIndex &&
          ts >= 0 &&
          ts === lastPadTimestamp
        ) {
          const prev = prevRef.current;
          const holdingNav = prev.up || prev.down || prev.left || prev.right;
          if (!holdingNav) {
            raf = window.requestAnimationFrame(tick);
            return;
          }
        } else {
          lastPadIndex = pad.index;
          lastPadTimestamp = ts;
        }

        const state = readPad(pad);

        // Track Select press lifecycle for alone vs View+Menu chord.
        if (state.select && !prevRef.current.select) {
          selectChordArmedRef.current = false;
        }
        if (state.select && state.start) {
          selectChordArmedRef.current = true;
        }

        // View+Menu (Select+Start) — same pure React Guide toggle as Y / △.
        // Do NOT notifyPressed: that raced Steam/Z-order on focused shell and
        // flashed the taskbar; main XInput still marks edge if focus was stolen.
        const comboGuide =
          state.select &&
          state.start &&
          !(prevRef.current.select && prevRef.current.start);
        if (comboGuide) {
          selectChordArmedRef.current = true;
          noteAction("guide");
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

        // View alone (Select release, never paired with Start) → Account menu.
        // Shell owns open/close SFX (same as profile badge) — no confirm here.
        if (!state.select && prevRef.current.select) {
          if (!selectChordArmedRef.current && !state.start) {
            noteAction("select");
            onSelectRef.current?.();
          }
        }

        // Rapid Y/Guide open-close can leave activeElement on body / a
        // detached node. Before D-pad/A, reclaim first focusable in the open
        // Guide drawer or the current harvest list (no Electron Z-order).
        const wantsNav =
          state.up ||
          state.down ||
          state.left ||
          state.right ||
          (state.confirm && !prevRef.current.confirm);
        if (wantsNav && document.hasFocus()) {
          const active = document.activeElement;
          const activeEl = active instanceof HTMLElement ? active : null;
          const inFocusable = Boolean(
            activeEl?.closest?.(
              "[data-console-focus], [data-gamepad-focusable], [data-guide-menu]",
            ),
          );
          const activeGone =
            !activeEl ||
            activeEl === document.body ||
            activeEl === document.documentElement ||
            !activeEl.isConnected ||
            !inFocusable;
          if (activeGone) {
            const drawer = document.querySelector<HTMLElement>(
              "[data-guide-menu='true']",
            );
            const preferred =
              drawer?.querySelector<HTMLElement>(
                "[data-console-focus], [data-gamepad-focusable]",
              ) ??
              targetsRef.current.find((t) => t.element?.isConnected)?.element ??
              null;
            if (preferred?.isConnected) {
              preferred.focus({ preventScroll: true });
              const list = targetsRef.current;
              const idx = list.findIndex(
                (t) =>
                  t.element === preferred ||
                  (t.element != null && t.element.contains(preferred)),
              );
              if (idx >= 0) {
                activeIndexRef.current = idx;
                setActiveIndex(idx);
                for (const t of list) {
                  t.element?.classList.toggle("is-focused", t === list[idx]);
                }
              }
            }
          }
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

        // A / confirm: rising edge only — never hold-repeat.
        // Hold-repeat re-clicked the newly focused target after Home tile →
        // Game Details (initialFocusId detail-play) and auto-launched Play.
        if (state.confirm && !prevRef.current.confirm) {
          const list = targetsRef.current;
          if (list.length === 0 || activeIndexRef.current < 0) {
            /* no target */
          } else {
            const idx = Math.min(activeIndexRef.current, list.length - 1);
            const target = list[idx];
            if (target) {
              noteAction("confirm");
              if (uiSfxRef.current) playUiSfx("confirm");
              const allowClick = onConfirmRef.current?.(target, idx);
              if (allowClick !== false) {
                target.element?.click();
              }
            }
          }
        }

        // Back / Guide / shoulders: rising edge only (no hold-repeat).
        if (state.back && !prevRef.current.back) {
          noteAction("back");
          const backResult = onBackRef.current?.();
          // `false` = consumed (e.g. OSK residual suppress) — no back SFX.
          if (backResult !== false && uiSfxRef.current) playUiSfx("back");
        }
        if (state.guide && !prevRef.current.guide) {
          noteAction("guide");
          // Focused shell: Guide (buttons[16] / 0x0400) == Y — pure React
          // drawer toggle, no notifyPressed focus-steal (Jacob 0.2.86).
          // Main XInput GUIDE still reclaim when BrowserWindow lost FG.
          if (state.guideSystem && !document.hasFocus()) {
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
          noteAction("faceWest");
          if (uiSfxRef.current) playUiSfx("confirm");
          onFaceWestRef.current?.();
        }
        if (state.faceNorth && !prevRef.current.faceNorth) {
          noteAction("faceNorth");
          if (onFaceNorthRef.current) {
            if (uiSfxRef.current) playUiSfx("confirm");
            onFaceNorthRef.current();
          } else {
            // Y / △ living-room Guide fallback when OS hides buttons[16].
            noteAction("guide");
            onGuideRef.current?.();
          }
        }
        if (state.start && !prevRef.current.start && !state.select) {
          noteAction("start");
          if (onStartRef.current) {
            if (uiSfxRef.current) playUiSfx("confirm");
            onStartRef.current();
          }
        }
        if (state.shoulderLeft && !prevRef.current.shoulderLeft) {
          noteAction("shoulderLeft");
          if (uiSfxRef.current) playUiSfxForTab("left");
          onShoulderLeftRef.current?.();
        }
        if (state.shoulderRight && !prevRef.current.shoulderRight) {
          noteAction("shoulderRight");
          if (uiSfxRef.current) playUiSfxForTab("right");
          onShoulderRightRef.current?.();
        }
        if (state.triggerLeft && !prevRef.current.triggerLeft) {
          noteAction("triggerLeft");
          if (uiSfxRef.current) playUiSfxForTab("left");
          onTriggerLeftRef.current?.();
        }
        if (state.triggerRight && !prevRef.current.triggerRight) {
          noteAction("triggerRight");
          if (uiSfxRef.current) playUiSfxForTab("right");
          onTriggerRightRef.current?.();
        }

        prevRef.current = state;
      } else {
        lastPadIndex = null;
        lastPadTimestamp = -1;
        prevRef.current = emptyPad();
        if (lastFamily !== "generic") {
          lastFamily = "generic";
          setPadFamily("generic");
        }
      }

      raf = window.requestAnimationFrame(tick);
    };

    raf = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(raf);
    };
  }, [enabled, padEpoch]);

  return {
    connected,
    activeIndex,
    targets,
    lastAction,
    padFamily,
  };
}
