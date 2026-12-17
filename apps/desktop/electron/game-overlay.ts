/**
 * Steam/Discord-style always-on-top Guide overlay over borderless RetroArch.
 *
 * Uses a dedicated frameless BrowserWindow covering the display bounds where
 * the game is running (multi-monitor aware — not stuck on primary). Main Vexis
 * shell stays unfocused during play so Guide / Start+Select cannot leak into
 * shell LB/RB tabs or other apps on another monitor.
 */

import { BrowserWindow, screen, app } from "electron";
import path from "node:path";
import {
  forceForegroundWindow,
  getForegroundProcessInfo,
  hwndFromNativeHandle,
} from "./overlay-focus";
import {
  classifyOverlayBlurFocus,
  shouldSkipElectronShowForOverlayReassert,
  shouldSkipOverlayBlurReclaim,
  shouldUseQuietOverlayForeground,
} from "./overlay-focus-policy";
import { dismissOsGuideStealersOnce } from "./game-bar-suppress";
import {
  pickDisplayBoundsForGameWindow,
  rectsEqual,
  type Rect,
} from "./display-match";

export type GameOverlayState = {
  gameTitle: string;
  netplay: boolean;
  canInvite: boolean;
  sessionId: string | null;
  partyHint: string | null;
  /** True when this session has per-user RetroArch savestate roots. */
  canSaveLoad?: boolean;
  /** Cover / console for Pause blade header. */
  coverArtUrl?: string | null;
  consoleSystem?: string | null;
};

export type GameOverlayFocusMode = "full" | "light" | "none";

export type GameOverlayShowOptions = {
  /** Game window bounds (Win32 / Electron) — picks the matching display. */
  gameWindowBounds?: Rect | null;
  /**
   * Focus reclaim intensity.
   * - `full` — fresh Guide open (short burst)
   * - `light` — steal/ensure while already visible (one + delayed reclaim)
   * - `none` — bounds-only refine (no PowerShell / pad rebind storm)
   */
  focusMode?: GameOverlayFocusMode;
};

/** Optional medal payload delivered with toast-only peek (after load). */
export type MedalToastPeekOptions = GameOverlayShowOptions & {
  medal?: {
    medalId: string;
    title: string;
    description?: string;
    vxValue: number;
    tier?: string;
    vxScore?: number;
    syncLevel?: number;
    gameTitle?: string;
    iconName?: string;
  } | null;
};

/** Fresh open — short burst; long tails used to spawn PS storms on N64. */
const FULL_FOCUS_BURST_MS = [40, 180, 500] as const;
/** Steal/ensure while visible — do not restart a full burst every frame. */
const LIGHT_FOCUS_BURST_MS = [0, 220] as const;

export type GameOverlayController = {
  show: (state: GameOverlayState, opts?: GameOverlayShowOptions) => boolean;
  hide: () => void;
  /** Toggle: hide if visible, else show. Returns whether visible after. */
  toggle: (state: GameOverlayState, opts?: GameOverlayShowOptions) => boolean;
  isVisible: () => boolean;
  updateState: (state: Partial<GameOverlayState>) => void;
  getState: () => GameOverlayState | null;
  getWindow: () => BrowserWindow | null;
  /** Native HWND as decimal string (Win32) for stealer-dismiss refocus. */
  getHwnd: () => string | null;
  /**
   * Create the hidden overlay BrowserWindow + load URL before first Guide
   * so HWND / Chromium pad are ready immediately (ES-DE-style pre-warm).
   */
  prewarm: (opts?: GameOverlayShowOptions) => boolean;
  /**
   * Briefly show a click-through toast-only overlay without pausing RA /
   * without opening Guide. No-op when Guide is already visible.
   */
  showMedalToastPeek: (opts?: MedalToastPeekOptions) => boolean;
  /** True while toast-only peek is up (Guide not open). */
  isToastPeekActive: () => boolean;
  /**
   * True when the user intentionally focused another app while Guide is open
   * (second-monitor Cursor / chat). Stealer dismiss must not SetForeground.
   */
  hasUserYieldedFocus: () => boolean;
  /** Clear yield latch — Guide chord / explicit capture. */
  clearUserYieldedFocus: () => void;
  dispose: () => void;
};

const isDev = !app.isPackaged;

function overlayUrl(): string {
  if (isDev) {
    // Must match the shell origin (localhost / VITE_DEV_SERVER_URL) so Convex
    // Auth localStorage is shared — 127.0.0.1 is a different origin.
    const base = (
      process.env.VITE_DEV_SERVER_URL?.trim() || "http://localhost:5173"
    ).replace(/\/$/, "");
    return `${base}/overlay.html`;
  }
  return `file://${path.join(app.getAppPath(), "dist", "overlay.html")}`;
}

function resolveOverlayBounds(gameWindowBounds?: Rect | null): Rect {
  const displays = screen.getAllDisplays().map((d) => ({
    id: d.id,
    bounds: {
      x: d.bounds.x,
      y: d.bounds.y,
      width: d.bounds.width,
      height: d.bounds.height,
    },
    scaleFactor: d.scaleFactor || 1,
  }));
  const primary = screen.getPrimaryDisplay();
  const primaryLike = {
    id: primary.id,
    bounds: {
      x: primary.bounds.x,
      y: primary.bounds.y,
      width: primary.bounds.width,
      height: primary.bounds.height,
    },
    scaleFactor: primary.scaleFactor || 1,
  };

  if (gameWindowBounds) {
    return pickDisplayBoundsForGameWindow(
      gameWindowBounds,
      displays,
      primaryLike,
    );
  }

  // No game HWND yet — prefer the display under the cursor (living-room TV
  // often isn't primary), else primary. Never leave the overlay on a random
  // desktop when RA is on a secondary.
  try {
    const cursor = screen.getCursorScreenPoint();
    const nearest = screen.getDisplayNearestPoint(cursor);
    return {
      x: nearest.bounds.x,
      y: nearest.bounds.y,
      width: nearest.bounds.width,
      height: nearest.bounds.height,
    };
  } catch {
    return primaryLike.bounds;
  }
}

export function createGameOverlayController(options: {
  /** Preload script path (same isolation as main). */
  preloadPath: string;
  onReady?: () => void;
  /** Called when overlay becomes visible (pause RA, etc.). */
  onShown?: () => void;
  /** Called when overlay hides (unpause RA, refocus game). */
  onHidden?: () => void;
}): GameOverlayController {
  let win: BrowserWindow | null = null;
  let visible = false;
  let toastPeekActive = false;
  let toastPeekTimer: ReturnType<typeof setTimeout> | null = null;
  let state: GameOverlayState | null = null;
  let disposed = false;
  const focusTimers: ReturnType<typeof setTimeout>[] = [];
  let blurReclaimTimer: ReturnType<typeof setTimeout> | null = null;
  /** Intentional other-app FG while Guide stays painted on the game display. */
  let userYieldedFocus = false;

  const setUserYieldedFocus = (next: boolean) => {
    userYieldedFocus = next;
  };

  /** Drop screen-saver AOT so second-monitor apps keep FG while yielded. */
  const applyUserYield = (w: BrowserWindow) => {
    setUserYieldedFocus(true);
    clearFocusTimers();
    try {
      w.setAlwaysOnTop(false);
    } catch {
      /* ignore */
    }
  };

  const restoreOverlayAlwaysOnTop = (w: BrowserWindow | null) => {
    if (!w || w.isDestroyed() || !visible) return;
    try {
      w.setAlwaysOnTop(true, "screen-saver");
    } catch {
      /* ignore */
    }
  };

  const clearToastPeekTimer = () => {
    if (toastPeekTimer) {
      clearTimeout(toastPeekTimer);
      toastPeekTimer = null;
    }
  };

  const hideMedalToastPeekInternal = () => {
    clearToastPeekTimer();
    if (!toastPeekActive) return;
    toastPeekActive = false;
    // Guide owns the window now — leave it alone.
    if (visible) return;
    if (!win || win.isDestroyed()) return;
    try {
      win.hide();
      win.setAlwaysOnTop(false);
      win.setIgnoreMouseEvents(false);
      win.setFocusable(true);
    } catch {
      /* ignore */
    }
  };

  const clearFocusTimers = () => {
    for (const t of focusTimers) clearTimeout(t);
    focusTimers.length = 0;
    if (blurReclaimTimer) {
      clearTimeout(blurReclaimTimer);
      blurReclaimTimer = null;
    }
  };

  const ensureWindow = (bounds: Rect): BrowserWindow | null => {
    if (disposed) return null;
    if (win && !win.isDestroyed()) return win;

    try {
      win = new BrowserWindow({
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height,
        frame: false,
        transparent: true,
        backgroundColor: "#00000000",
        hasShadow: false,
        resizable: false,
        movable: false,
        minimizable: false,
        maximizable: false,
        fullscreenable: false,
        skipTaskbar: true,
        show: false,
        focusable: true,
        autoHideMenuBar: true,
        webPreferences: {
          preload: options.preloadPath,
          contextIsolation: true,
          nodeIntegration: false,
          autoplayPolicy: "no-user-gesture-required",
          // Share cookies / localStorage with the main shell for Appwrite session.
          partition: undefined,
        },
      });
    } catch {
      win = null;
      return null;
    }

    win.setMenuBarVisibility(false);
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

    // Blur: reclaim only for Guide stealers / RetroArch / same-PID flaps.
    // Intentional second-monitor apps (Cursor, chat) must keep FG — previously
    // focus-burst timers + async FG probe raced so a letter snap-back still hit.
    win.on("blur", () => {
      if (!visible || !win || win.isDestroyed()) return;
      // Stop Guide focus bursts immediately — do not wait for PowerShell FG probe.
      clearFocusTimers();
      if (blurReclaimTimer) clearTimeout(blurReclaimTimer);
      // Already yielded this Guide session — never reclaim until chord/focus.
      if (userYieldedFocus) return;
      blurReclaimTimer = setTimeout(() => {
        blurReclaimTimer = null;
        if (!visible || !win || win.isDestroyed() || userYieldedFocus) return;
        void (async () => {
          if (!visible || !win || win.isDestroyed() || userYieldedFocus) return;
          // Friends / OSK / compose focus moves briefly blur Electron while FG
          // stays our PID — never Z-order thrash (opens Start on mon2).
          if (win.isFocused()) return;
          const fg = await getForegroundProcessInfo();
          if (!visible || !win || win.isDestroyed() || userYieldedFocus) return;
          if (win.isFocused()) return;
          const fgPid =
            typeof fg?.pid === "number" && Number.isFinite(fg.pid)
              ? Math.floor(fg.pid)
              : null;
          const decision = classifyOverlayBlurFocus({
            fgProcessName: fg?.processName ?? null,
            fgPid,
            overlayPid: process.pid,
          });
          if (decision === "yield") {
            applyUserYield(win);
            return;
          }
          if (
            shouldSkipOverlayBlurReclaim({
              overlayIsFocused: win.isFocused(),
              decision,
              samePid: fgPid != null && fgPid === process.pid,
            })
          ) {
            return;
          }
          setUserYieldedFocus(false);
          // Close Start/Search without SetForeground HWND (refocus flaps Start).
          dismissOsGuideStealersOnce({ overlayHwnd: null, noShow: true });
          if (win.isFocused()) return;
          // Quiet FG only — no AOT / moveTop / BringWindowToTop.
          forceForegroundWindow(win, {
            skipElectronShow: true,
            quiet: true,
            alwaysOnTop: false,
          });
        })();
      }, 80);
    });

    win.on("focus", () => {
      if (!visible) return;
      setUserYieldedFocus(false);
      // Do not re-assert AOT on every focus — flaps Start on dual-mon.
    });

    win.on("closed", () => {
      win = null;
      visible = false;
      userYieldedFocus = false;
    });

    win.webContents.on("did-finish-load", () => {
      options.onReady?.();
      if (state && visible && win && !win.isDestroyed()) {
        win.webContents.send("overlay:state", state);
      }
    });

    void win.loadURL(overlayUrl()).catch(() => {
      // Caller treats show() false → reclaim fallback.
    });

    return win;
  };

  /** Steal OS focus so Chromium Gamepad API sees the pad (needs focused window). */
  const captureInputFocus = (
    w: BrowserWindow,
    opts?: {
      skipElectronShow?: boolean;
      quiet?: boolean;
      /** When false, skip setAlwaysOnTop (fresh show already set screen-saver). */
      alwaysOnTop?: boolean;
    },
  ) => {
    // Do not yank FG back after the user parked focus on another monitor.
    if (userYieldedFocus) return;
    const alreadyVisible = Boolean(visible && w.isVisible());
    // Explicit quiet wins; otherwise quiet only when already painted.
    // (0.2.129 bug: always-quiet after show left first Guide behind RA until click.)
    const quiet =
      typeof opts?.quiet === "boolean"
        ? opts.quiet
        : shouldUseQuietOverlayForeground({ alreadyVisible });
    // Already focused + painted: still reassert webContents + pad rebind.
    // Skipping Electron focus here left Guide painted but undrivable until a
    // click on the overlay (Jacob 0.2.129 Power Rangers dogfood).
    if (quiet && w.isFocused()) {
      try {
        w.focus();
        if (!w.webContents.isDestroyed()) {
          w.webContents.focus();
          w.webContents.send("overlay:focus-capture");
        }
      } catch {
        /* ignore */
      }
      return;
    }
    forceForegroundWindow(w, {
      skipElectronShow:
        quiet ||
        opts?.skipElectronShow === true ||
        shouldSkipElectronShowForOverlayReassert({ alreadyVisible }),
      quiet,
      // Quiet never AOT-pokes; strong first open skips if caller already set AOT.
      alwaysOnTop: quiet ? false : opts?.alwaysOnTop,
    });
    try {
      if (!w.webContents.isDestroyed()) {
        // Re-bind pad + reassert current focus — do NOT force index 0.
        w.webContents.send("overlay:focus-capture");
      }
    } catch {
      // Best-effort — caller still shows the overlay visually.
    }
  };

  const showInternal = (
    next: GameOverlayState,
    opts?: GameOverlayShowOptions,
  ): boolean => {
    // Guide open cancels toast-only peek.
    clearToastPeekTimer();
    toastPeekActive = false;
    state = next;
    const bounds = resolveOverlayBounds(opts?.gameWindowBounds ?? null);
    const w = ensureWindow(bounds);
    if (!w) return false;

    const focusMode: GameOverlayFocusMode =
      opts?.focusMode ?? (visible ? "light" : "full");
    const wasVisible = Boolean(visible && w.isVisible());
    const skipShow = shouldSkipElectronShowForOverlayReassert({
      alreadyVisible: wasVisible,
    });

    try {
      // Bounds refine / light ensure: avoid setBounds noop flaps (GPU blink).
      let currentBounds: Rect | null = null;
      try {
        const b = w.getBounds();
        currentBounds = {
          x: b.x,
          y: b.y,
          width: b.width,
          height: b.height,
        };
      } catch {
        currentBounds = null;
      }
      if (!rectsEqual(currentBounds, bounds)) {
        w.setBounds(bounds);
      }
      if (!wasVisible) {
        w.setAlwaysOnTop(true, "screen-saver");
      }
      // Already visible: never re-poke AOT on every ensure — dual-mon Start leak.
      // (Restore only after intentional other-app yield below.)
      w.setIgnoreMouseEvents(false);
      try {
        w.setFocusable(true);
      } catch {
        /* ignore */
      }
      // Fresh open only — re-show on an already-visible transparent AOT window
      // flaps FG to the desktop (Start on mon2) and blinks the blade.
      if (!skipShow) {
        try {
          w.show();
        } catch {
          visible = false;
          return false;
        }
      }
      visible = true;
      // Fresh open → full state (renderer resets to root menu).
      // Ensure / re-show while already visible → sync only (keep Save/Friends/DM).
      if (!wasVisible) {
        w.webContents.send("overlay:state", next);
      } else {
        w.webContents.send("overlay:sync", next);
      }

      if (focusMode !== "none") {
        // Explicit Guide open / ensure clears intentional yield so pad returns.
        const wasYielded = userYieldedFocus;
        setUserYieldedFocus(false);
        // Only restore AOT after a real other-app yield — not every light ensure.
        if (wasVisible && wasYielded) {
          restoreOverlayAlwaysOnTop(w);
        }
        clearFocusTimers();
        // First open: ONE strong FG (moveTop + focus + BringWindowToTop).
        // Quiet-only on first capture left the blade behind RA until a click
        // (0.2.129). Repeating strong FG on every burst tick flashes the
        // transparent blade a few times before it settles (Jacob retest).
        // Already-visible reassert: quiet only (Start polish from #404).
        const quietFirst = shouldUseQuietOverlayForeground({
          alreadyVisible: wasVisible,
        });
        captureInputFocus(w, {
          skipElectronShow: true,
          quiet: quietFirst,
          // Fresh open already set screen-saver AOT above — don't re-poke.
          alwaysOnTop: wasVisible ? undefined : false,
        });
        const burst =
          focusMode === "light" ? LIGHT_FOCUS_BURST_MS : FULL_FOCUS_BURST_MS;
        for (const ms of burst) {
          // Immediate capture already ran; skip duplicate 0ms light tick.
          if (ms === 0) continue;
          focusTimers.push(
            setTimeout(() => {
              if (!visible || !win || win.isDestroyed() || win !== w) return;
              if (userYieldedFocus) return;
              // After the one strong open: stay quiet. Single rescue at 180ms
              // if fresh open still not focused (RA exclusive-FS steal).
              const rescueStrong =
                !wasVisible && ms === 180 && !w.isFocused();
              captureInputFocus(w, {
                skipElectronShow: true,
                quiet: !rescueStrong,
                alwaysOnTop: rescueStrong ? false : undefined,
              });
            }, ms),
          );
        }
      }
      // focusMode "none" = bounds-only refine; leave existing focus timers alone.

      if (!wasVisible) options.onShown?.();
      return true;
    } catch {
      visible = false;
      try {
        w.hide();
      } catch {
        /* ignore */
      }
      return false;
    }
  };

  const hideInternal = () => {
    const wasVisible = visible;
    visible = false;
    userYieldedFocus = false;
    clearToastPeekTimer();
    toastPeekActive = false;
    clearFocusTimers();
    if (!win || win.isDestroyed()) {
      if (wasVisible) options.onHidden?.();
      return;
    }
    try {
      // Tell renderer Guide closed — chord/toggle hide used to leave
      // guideOpen=true so the next medal toast peek painted full Guide UI.
      if (!win.webContents.isDestroyed()) {
        win.webContents.send("overlay:closed");
      }
    } catch {
      /* ignore */
    }
    try {
      win.hide();
      win.setAlwaysOnTop(false);
      win.setFocusable(true);
      win.setIgnoreMouseEvents(false);
    } catch {
      // ignore
    }
    if (wasVisible) options.onHidden?.();
  };

  return {
    show(next, opts) {
      return showInternal(next, opts);
    },

    hide() {
      hideInternal();
    },

    toggle(next, opts) {
      if (visible && win && !win.isDestroyed() && win.isVisible()) {
        hideInternal();
        return false;
      }
      return showInternal(next, opts);
    },

    isVisible() {
      return Boolean(visible && win && !win.isDestroyed() && win.isVisible());
    },

    updateState(partial) {
      if (!state) return;
      state = { ...state, ...partial };
      if (win && !win.isDestroyed() && visible) {
        // Sync only — never wipe nested Guide view mid-session.
        win.webContents.send("overlay:sync", state);
      }
    },

    getState() {
      return state;
    },

    getWindow() {
      return win && !win.isDestroyed() ? win : null;
    },

    getHwnd() {
      const w = win && !win.isDestroyed() ? win : null;
      if (!w) return null;
      try {
        return hwndFromNativeHandle(w.getNativeWindowHandle());
      } catch {
        return null;
      }
    },

    prewarm(opts) {
      if (disposed) return false;
      const bounds = resolveOverlayBounds(opts?.gameWindowBounds ?? null);
      const w = ensureWindow(bounds);
      if (!w) return false;
      try {
        w.setBounds(bounds);
        // Keep hidden — HWND exists for stealer refocus before first Guide.
        return true;
      } catch {
        return false;
      }
    },

    showMedalToastPeek(opts) {
      if (disposed) return false;
      // Guide already up — toast IPC alone is enough (caller already forwarded).
      if (visible && win && !win.isDestroyed() && win.isVisible()) {
        return false;
      }
      const bounds = resolveOverlayBounds(opts?.gameWindowBounds ?? null);
      const w = ensureWindow(bounds);
      if (!w) return false;
      try {
        w.setBounds(bounds);
        w.setAlwaysOnTop(true, "screen-saver");
        // Click-through + non-focusable — never steal pad / open Guide chrome.
        w.setIgnoreMouseEvents(true, { forward: true });
        try {
          w.setFocusable(false);
        } catch {
          /* ignore */
        }
        // Clear any stale guideOpen left from a prior chord-close hide.
        try {
          if (!w.webContents.isDestroyed()) {
            w.webContents.send("overlay:closed");
          }
        } catch {
          /* ignore */
        }
        const medal = opts?.medal ?? null;
        const deliverMedal = () => {
          if (!medal || !win || win.isDestroyed() || win.webContents.isDestroyed()) {
            return;
          }
          try {
            win.webContents.send("overlay:medal-toast", medal);
          } catch {
            /* ignore */
          }
        };
        if (medal) {
          let loading = false;
          try {
            loading = w.webContents.isLoading();
          } catch {
            loading = false;
          }
          if (loading) {
            w.webContents.once("did-finish-load", () => deliverMedal());
          } else {
            deliverMedal();
          }
        }
        try {
          // Never w.show() — focusing the overlay opens Guide chrome + pad steal
          // (medal dogfood: toast + full Guide / feels paused).
          const inactive = (
            w as BrowserWindow & { showInactive?: () => void }
          ).showInactive;
          if (typeof inactive === "function") {
            inactive.call(w);
          } else {
            // Last resort: show but keep non-focusable / click-through.
            w.show();
          }
        } catch {
          try {
            w.show();
          } catch {
            toastPeekActive = false;
            return false;
          }
        }
        toastPeekActive = true;
        clearToastPeekTimer();
        toastPeekTimer = setTimeout(() => {
          toastPeekTimer = null;
          hideMedalToastPeekInternal();
        }, 8_000);
        return true;
      } catch {
        toastPeekActive = false;
        return false;
      }
    },

    isToastPeekActive() {
      return Boolean(
        toastPeekActive && win && !win.isDestroyed() && win.isVisible(),
      );
    },

    hasUserYieldedFocus() {
      return Boolean(userYieldedFocus && visible);
    },

    clearUserYieldedFocus() {
      setUserYieldedFocus(false);
    },

    dispose() {
      disposed = true;
      visible = false;
      userYieldedFocus = false;
      toastPeekActive = false;
      clearToastPeekTimer();
      state = null;
      clearFocusTimers();
      if (win && !win.isDestroyed()) {
        try {
          win.close();
        } catch {
          // ignore
        }
      }
      win = null;
    },
  };
}
