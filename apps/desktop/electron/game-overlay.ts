/**
 * Steam/Discord-style always-on-top Guide overlay over borderless RetroArch.
 *
 * Uses a dedicated frameless BrowserWindow covering the display bounds
 * (not workArea) so the taskbar stays hidden during play. Main Vexis shell
 * stays normal windowed/fullscreen. If overlay creation fails, callers fall
 * back to restoreVexisShell + System menu (existing reclaim path).
 */

import { BrowserWindow, screen, app } from "electron";
import path from "node:path";

export type GameOverlayState = {
  gameTitle: string;
  netplay: boolean;
  canInvite: boolean;
  sessionId: string | null;
  partyHint: string | null;
};

export type GameOverlayController = {
  show: (state: GameOverlayState) => boolean;
  hide: () => void;
  isVisible: () => boolean;
  updateState: (state: Partial<GameOverlayState>) => void;
  getState: () => GameOverlayState | null;
  dispose: () => void;
};

const isDev = !app.isPackaged;

function overlayUrl(): string {
  if (isDev) {
    return "http://127.0.0.1:5173/overlay.html";
  }
  return `file://${path.join(app.getAppPath(), "dist", "overlay.html")}`;
}

export function createGameOverlayController(options: {
  /** Preload script path (same isolation as main). */
  preloadPath: string;
  onReady?: () => void;
}): GameOverlayController {
  let win: BrowserWindow | null = null;
  let visible = false;
  let state: GameOverlayState | null = null;
  let disposed = false;

  const ensureWindow = (): BrowserWindow | null => {
    if (disposed) return null;
    if (win && !win.isDestroyed()) return win;

    const display = screen.getPrimaryDisplay();
    // Full monitor bounds (not workArea) so taskbar is covered during play.
    const { x, y, width, height } = display.bounds;

    try {
      win = new BrowserWindow({
        x,
        y,
        width,
        height,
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

    win.on("closed", () => {
      win = null;
      visible = false;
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
  const captureInputFocus = (w: BrowserWindow) => {
    try {
      w.setIgnoreMouseEvents(false);
      w.setFocusable(true);
      w.setAlwaysOnTop(true, "screen-saver");
      w.moveTop();
      w.show();
      w.focus();
      if (!w.webContents.isDestroyed()) {
        w.webContents.focus();
        // Tell the renderer to re-bind pad + focus the first action.
        w.webContents.send("overlay:focus-capture");
      }
    } catch {
      // Best-effort — caller still shows the overlay visually.
    }
  };

  return {
    show(next) {
      state = next;
      const w = ensureWindow();
      if (!w) return false;

      try {
        const display = screen.getPrimaryDisplay();
        const { x, y, width, height } = display.bounds;
        w.setBounds({ x, y, width, height });
        w.setAlwaysOnTop(true, "screen-saver");
        w.setIgnoreMouseEvents(false);
        visible = true;
        captureInputFocus(w);
        w.webContents.send("overlay:state", next);
        // Burst focus — RetroArch windowed-fullscreen often reclaims once after show.
        for (const ms of [40, 120, 280, 500] as const) {
          setTimeout(() => {
            if (!visible || !win || win.isDestroyed() || win !== w) return;
            captureInputFocus(w);
          }, ms);
        }
        return true;
      } catch {
        visible = false;
        return false;
      }
    },

    hide() {
      visible = false;
      if (!win || win.isDestroyed()) return;
      try {
        win.hide();
        win.setAlwaysOnTop(false);
      } catch {
        // ignore
      }
    },

    isVisible() {
      return Boolean(visible && win && !win.isDestroyed() && win.isVisible());
    },

    updateState(partial) {
      if (!state) return;
      state = { ...state, ...partial };
      if (win && !win.isDestroyed() && visible) {
        win.webContents.send("overlay:state", state);
      }
    },

    getState() {
      return state;
    },

    dispose() {
      disposed = true;
      visible = false;
      state = null;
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
