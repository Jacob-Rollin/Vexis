/**
 * Best-effort Xbox Guide + Start+Select ownership while Vexis is the shell.
 *
 * Reality check (Windows):
 * - Steam Big Picture and Windows Game Bar often receive the Xbox Guide button
 *   before any app. There is no supported exclusive Guide capture API for
 *   ordinary Electron / Win32 apps (Steam hooks XInput inside the game).
 * - Start+Select (Back+Start) is the reliable chord Vexis can own without
 *   leaking into shell LB/RB tabs or other apps — as long as we never focus
 *   the main shell while a game session is alive.
 *
 * Stack (when `vexisOwnsGuide` is on):
 * 1. Renderer Gamepad `buttons[16]` → System (shell) or overlay (in-game)
 * 2. Main-process minimize while focused shell → restore + open System
 * 3. Win32 XInput poll: Guide (0x0400) and Back+Start (0x0020|0x0010)
 * 4. While emulating: chords open/close Guide overlay ONLY (no shell reclaim)
 * 5. Ctrl+Shift+G / F12 remain documented fallbacks
 *
 * Tips: disable Steam “Xbox button opens Big Picture”, turn off Xbox Game Bar.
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

type ChordKind = "GUIDE" | "SELECT_START";

/**
 * Long-lived PowerShell helper that polls XInput for:
 * - Guide bit (0x0400)
 * - Back (Select) + Start together (0x0020 | 0x0010)
 * No native npm addon — loads xinput1_4.dll via Add-Type. Windows only.
 */
function startXInputChordPoller(
  onChord: (kind: ChordKind) => void,
): XInputPoller | null {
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
  public static ushort Buttons() {
    XINPUT_STATE st = new XINPUT_STATE();
    for (uint i = 0; i < 4; i++) {
      uint r = 0xFFFFFFFF;
      try { r = XInputGetState4(i, ref st); } catch { }
      if (r != 0) {
        try { r = XInputGetState3(i, ref st); } catch { }
      }
      if (r == 0) return st.Gamepad.wButtons;
    }
    return 0;
  }
}
"@
$prevGuide = $false
$prevCombo = $false
while ($true) {
  $btn = [VexisXInput]::Buttons()
  $guide = ($btn -band 0x0400) -ne 0
  $combo = (($btn -band 0x0020) -ne 0) -and (($btn -band 0x0010) -ne 0)
  if ($guide -and -not $prevGuide) { Write-Output 'GUIDE' }
  if ($combo -and -not $prevCombo) { Write-Output 'SELECT_START' }
  $prevGuide = $guide
  $prevCombo = $combo
  Start-Sleep -Milliseconds 24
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
      if (line === "GUIDE" || line === "SELECT_START") {
        onChord(line);
      }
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
  /**
   * In-game: toggle Guide overlay only — must NOT focus the shell or other apps.
   */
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

  /** Shell-only reclaim. Never used while RetroArch is running. */
  const reclaimShell = (_reason: string) => {
    if (!enabled || disposed) return;
    if (options.isEmulatorRunning?.()) {
      options.onGuideWhileEmulating?.();
      return;
    }
    const now = Date.now();
    if (now - lastReclaimAt < RECLAIM_COOLDOWN_MS) return;
    lastReclaimAt = now;

    const win = options.getWindow();
    if (!win || win.isDestroyed()) return;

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
    // While emulating: Steam BPM minimize must open overlay, not shell tabs.
    if (options.isEmulatorRunning?.()) {
      markGuideEdge();
      options.onGuideWhileEmulating?.();
      return;
    }
    reclaimShell("minimize");
  };

  const onBlur = () => {
    if (!enabled || disposed) return;
    // Only fight focus steals that follow a Guide edge — never Alt-Tab.
    if (Date.now() > guideEdgeUntil) return;
    if (Date.now() < ignoreMinimizeUntil) return;
    // Never yank focus to the shell during a game — that leaks to other apps.
    if (options.isEmulatorRunning?.()) {
      options.onGuideWhileEmulating?.();
      return;
    }
    setTimeout(() => {
      if (disposed || !enabled) return;
      const win = options.getWindow();
      if (!win || win.isDestroyed()) return;
      if (win.isFocused()) return;
      reclaimShell("blur-after-guide");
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
   * Renderer already toggled System for buttons[16] (shell only).
   * Only reclaim focus if Steam/Game Bar already stole it — never during play.
   */
  const onRendererGuide = () => {
    if (!enabled || disposed) return;
    markGuideEdge();
    if (options.isEmulatorRunning?.()) {
      options.onGuideWhileEmulating?.();
      return;
    }
    const win = options.getWindow();
    if (!win || win.isDestroyed()) return;
    if (win.isMinimized() || !win.isFocused()) {
      reclaimShell("renderer-guide-stolen");
    }
  };

  ipcMain.on("guide:pressed", onRendererGuide);

  const onXInputChord = (kind: ChordKind) => {
    if (!enabled || disposed) return;
    markGuideEdge();

    // In-game: exclusive overlay path — Start+Select and Guide never touch shell.
    if (options.isEmulatorRunning?.()) {
      options.onGuideWhileEmulating?.();
      return;
    }

    // Shell path: Select+Start opens System like Guide.
    if (kind === "SELECT_START") {
      reclaimShell("xinput-select-start");
      return;
    }

    const win = options.getWindow();
    if (!win || win.isDestroyed()) {
      reclaimShell("xinput-guide");
      return;
    }
    if (win.isMinimized() || !win.isFocused()) {
      reclaimShell("xinput-guide");
      return;
    }
    setTimeout(() => {
      if (disposed || !enabled) return;
      if (options.isEmulatorRunning?.()) {
        options.onGuideWhileEmulating?.();
        return;
      }
      const w = options.getWindow();
      if (!w || w.isDestroyed()) return;
      if (w.isMinimized() || !w.isFocused()) {
        reclaimShell("xinput-guide-delayed");
      }
      // Still focused → renderer Gamepad path owns the toggle.
    }, XINPUT_FOCUS_GRACE_MS);
  };

  const xinput = startXInputChordPoller(onXInputChord);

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
