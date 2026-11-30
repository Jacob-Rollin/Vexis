/**
 * Best-effort Xbox Guide ownership while Vexis is the living-room shell.
 *
 * Reality check (Windows):
 * - Steam Big Picture and Windows Game Bar often receive the Xbox Guide button
 *   before any app (Electron / Chromium Gamepad / RetroArch). There is no
 *   supported exclusive Guide capture API for non-UWP desktop apps.
 * - When Steam steals Guide it typically minimizes the previous window — that
 *   minimize is our strongest reclaim signal.
 *
 * Stack (when `vexisOwnsGuide` is on):
 * 1. Renderer Gamepad `buttons[16]` → toggles System menu; notifies main
 * 2. Main-process minimize while focused shell → restore + open System
 * 3. Win32 XInput Guide poll (xinput1_4) via PowerShell — open only if focus lost
 * 4. Ctrl+Shift+G / Select+Start / F12 remain reliable chords (documented)
 *
 * Tips for living-room: disable Steam “Xbox button opens Big Picture”, turn off
 * Xbox Game Bar, optionally disable Steam overlay for Vexis.
 */

import { BrowserWindow, ipcMain } from "electron";
import { spawn, type ChildProcess } from "node:child_process";
import { loadSettings } from "./settings";

export type GuideOwnershipController = {
  setEnabled: (value: boolean) => void;
  /**
   * Suppress minimize/blur reclaim for a window (ms).
   * Use before intentional quit, and around Play → RetroArch handoff so a
   * fullscreen spawn does not look like Steam Guide stealing focus.
   */
  ignoreNextMinimize: (ms?: number) => void;
  dispose: () => void;
};

type RestoreFn = () => void;
type OpenGuideFn = () => void;

const RECLAIM_COOLDOWN_MS = 900;
const FOCUS_BURST_MS = [0, 80, 200, 450, 900] as const;
const XINPUT_FOCUS_GRACE_MS = 60;
const GUIDE_EDGE_MS = 900;

type XInputPoller = {
  stop: () => void;
};

/**
 * Long-lived PowerShell helper that polls XInput for the Guide bit (0x0400).
 * No native npm addon — loads xinput1_4.dll via Add-Type. Windows only.
 */
function startXInputGuidePoller(onGuide: () => void): XInputPoller | null {
  if (process.platform !== "win32") return null;

  const script = `
$ErrorActionPreference = 'SilentlyContinue'
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class VexisXInput {
  [StructLayout(LayoutKind.Sequential)]
  public struct XINPUT_GAMEPAD {
    public ushort wButtons;
    public byte bLeftTrigger;
    public byte bRightTrigger;
    public short sThumbLX;
    public short sThumbLY;
    public short sThumbRX;
    public short sThumbRY;
  }
  [StructLayout(LayoutKind.Sequential)]
  public struct XINPUT_STATE {
    public uint dwPacketNumber;
    public XINPUT_GAMEPAD Gamepad;
  }
  [DllImport("xinput1_4.dll", EntryPoint="XInputGetState")]
  public static extern uint XInputGetState4(uint dwUserIndex, ref XINPUT_STATE pState);
  [DllImport("xinput1_3.dll", EntryPoint="XInputGetState")]
  public static extern uint XInputGetState3(uint dwUserIndex, ref XINPUT_STATE pState);
  public static bool GuideDown() {
    XINPUT_STATE st = new XINPUT_STATE();
    for (uint i = 0; i < 4; i++) {
      uint r = 0xFFFFFFFF;
      try { r = XInputGetState4(i, ref st); } catch { }
      if (r != 0) {
        try { r = XInputGetState3(i, ref st); } catch { }
      }
      if (r == 0 && (st.Gamepad.wButtons & 0x0400) != 0) return true;
    }
    return false;
  }
}
"@
$prev = $false
while ($true) {
  $down = [VexisXInput]::GuideDown()
  if ($down -and -not $prev) { Write-Output 'GUIDE' }
  $prev = $down
  Start-Sleep -Milliseconds 32
}
`;

  let child: ChildProcess | null = null;
  try {
    child = spawn(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-Command",
        script,
      ],
      {
        windowsHide: true,
        stdio: ["ignore", "pipe", "ignore"],
      },
    );
  } catch {
    return null;
  }

  const proc = child;
  let buffer = "";
  proc.stdout?.setEncoding("utf8");
  proc.stdout?.on("data", (chunk: string) => {
    buffer += chunk;
    let idx: number;
    while ((idx = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);
      if (line === "GUIDE") onGuide();
    }
  });
  proc.on("error", () => {
    /* ignore spawn failures */
  });

  return {
    stop: () => {
      if (!child) return;
      try {
        child.kill();
      } catch {
        /* ignore */
      }
      child = null;
    },
  };
}

export function attachGuideOwnership(options: {
  getWindow: () => BrowserWindow | null;
  restoreShell: RestoreFn;
  openGuide: OpenGuideFn;
  /** When true, Guide should quit emulator first (handled by caller). */
  onGuideWhileEmulating?: () => void;
  isEmulatorRunning?: () => boolean;
}): GuideOwnershipController {
  let enabled = loadSettings().vexisOwnsGuide !== false;
  let ignoreMinimizeUntil = 0;
  let lastReclaimAt = 0;
  let disposed = false;
  let attachedWin: BrowserWindow | null = null;
  /** Guide edge seen recently (renderer or XInput) — allows soft blur reclaim. */
  let guideEdgeUntil = 0;

  const markGuideEdge = () => {
    guideEdgeUntil = Date.now() + GUIDE_EDGE_MS;
  };

  const reclaim = (_reason: string) => {
    if (!enabled || disposed) return;
    const now = Date.now();
    if (now - lastReclaimAt < RECLAIM_COOLDOWN_MS) return;
    lastReclaimAt = now;

    const win = options.getWindow();
    if (!win || win.isDestroyed()) return;

    if (options.isEmulatorRunning?.()) {
      options.onGuideWhileEmulating?.();
      return;
    }

    for (const ms of FOCUS_BURST_MS) {
      setTimeout(() => {
        if (disposed) return;
        options.restoreShell();
      }, ms);
    }
    options.openGuide();
  };

  const onMinimize = () => {
    if (!enabled || disposed) return;
    if (Date.now() < ignoreMinimizeUntil) return;
    // Steam BPM Guide path: previous app is minimized.
    reclaim("minimize");
  };

  const onBlur = () => {
    if (!enabled || disposed) return;
    // Only fight focus steals that follow a Guide edge — never Alt-Tab.
    if (Date.now() > guideEdgeUntil) return;
    if (Date.now() < ignoreMinimizeUntil) return;
    setTimeout(() => {
      if (disposed || !enabled) return;
      const win = options.getWindow();
      if (!win || win.isDestroyed()) return;
      if (win.isFocused()) return;
      reclaim("blur-after-guide");
    }, 100);
  };

  const bindWindow = (win: BrowserWindow | null) => {
    if (attachedWin && !attachedWin.isDestroyed()) {
      attachedWin.removeListener("minimize", onMinimize);
      attachedWin.removeListener("blur", onBlur);
    }
    attachedWin = win;
    if (!win || win.isDestroyed()) return;
    win.on("minimize", onMinimize);
    win.on("blur", onBlur);
  };

  const bindInterval = setInterval(() => {
    const win = options.getWindow();
    if (win !== attachedWin) bindWindow(win);
  }, 1000);
  bindWindow(options.getWindow());

  /**
   * Renderer already toggled System for buttons[16].
   * Only reclaim focus if Steam/Game Bar already stole it.
   */
  const onRendererGuide = () => {
    if (!enabled || disposed) return;
    markGuideEdge();
    const win = options.getWindow();
    if (!win || win.isDestroyed()) return;
    if (win.isMinimized() || !win.isFocused()) {
      reclaim("renderer-guide-stolen");
    }
  };

  ipcMain.on("guide:pressed", onRendererGuide);

  /**
   * XInput saw Guide. If the window still has focus, give the renderer a brief
   * grace period to handle the Gamepad API edge (avoids open-then-toggle-close).
   * If focus was already stolen, reclaim + open immediately.
   */
  const onXInputGuide = () => {
    if (!enabled || disposed) return;
    markGuideEdge();
    const win = options.getWindow();
    if (!win || win.isDestroyed()) {
      reclaim("xinput-guide");
      return;
    }
    if (win.isMinimized() || !win.isFocused()) {
      reclaim("xinput-guide");
      return;
    }
    setTimeout(() => {
      if (disposed || !enabled) return;
      const w = options.getWindow();
      if (!w || w.isDestroyed()) return;
      if (w.isMinimized() || !w.isFocused()) {
        reclaim("xinput-guide-delayed");
      }
      // Still focused → renderer Gamepad path owns the toggle.
    }, XINPUT_FOCUS_GRACE_MS);
  };

  const xinput = startXInputGuidePoller(onXInputGuide);

  return {
    setEnabled: (value: boolean) => {
      enabled = Boolean(value);
    },
    ignoreNextMinimize: (ms = 1500) => {
      const until = Date.now() + Math.max(0, ms);
      // Extend, don't shrink, if a longer suppress is already active.
      if (until > ignoreMinimizeUntil) ignoreMinimizeUntil = until;
    },
    dispose: () => {
      disposed = true;
      clearInterval(bindInterval);
      ipcMain.removeListener("guide:pressed", onRendererGuide);
      xinput?.stop();
      bindWindow(null);
    },
  };
}
