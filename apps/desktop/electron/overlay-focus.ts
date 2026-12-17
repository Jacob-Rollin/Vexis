/**
 * Steal OS foreground for the Guide overlay (Windows) so Chromium Gamepad
 * sees the pad. Avoid focusing the main Vexis shell — that leaked Start+Select
 * into shell LB/RB tab changes and other apps (often on another monitor).
 *
 * Multi-monitor: resolve the RetroArch HWND bounds so the overlay can sit on
 * the same display as the game, then return focus to that HWND on resume.
 */

import { BrowserWindow } from "electron";
import { spawn } from "node:child_process";
import type { Rect } from "./display-match";

/** Read Electron BrowserWindow native handle → decimal HWND string. */
export function hwndFromNativeHandle(buf: Buffer): string | null {
  try {
    if (buf.length >= 8) {
      return buf.readBigUInt64LE(0).toString();
    }
    if (buf.length >= 4) {
      return String(buf.readUInt32LE(0));
    }
  } catch {
    /* ignore */
  }
  return null;
}

function runPowerShell(script: string): Promise<string> {
  return new Promise((resolve) => {
    if (process.platform !== "win32") {
      resolve("");
      return;
    }
    let out = "";
    let settled = false;
    const finish = (value: string) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    try {
      const child = spawn(
        "powershell.exe",
        [
          "-NoProfile",
          "-NonInteractive",
          "-ExecutionPolicy",
          "Bypass",
          "-Command",
          script,
        ],
        { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] },
      );
      const timer = setTimeout(() => {
        try {
          child.kill();
        } catch {
          /* ignore */
        }
        finish(out);
      }, 1200);
      child.stdout?.setEncoding("utf8");
      child.stdout?.on("data", (chunk: string) => {
        out += chunk;
      });
      child.on("error", () => {
        clearTimeout(timer);
        finish("");
      });
      child.on("close", () => {
        clearTimeout(timer);
        finish(out);
      });
    } catch {
      finish("");
    }
  });
}

/**
 * Throttle Win32 PowerShell SetForegroundWindow — focus bursts + blur reclaim
 * used to spawn a new powershell.exe every tick and stall heavy N64 cores.
 */
const FG_PS_THROTTLE_MS = 180;
let lastFgPsAt = 0;
let lastFgPsHwnd: string | null = null;

/** Test helper. */
export function _resetForegroundThrottleForTests(): void {
  lastFgPsAt = 0;
  lastFgPsHwnd = null;
}

export type ForceForegroundOptions = {
  /**
   * Flash always-on-top (overlay / hard reclaim). Default true.
   * Shell Guide-from-Home must pass false — AOT clear flashes the taskbar
   * and kills Chromium Gamepad until a mouse click.
   */
  alwaysOnTop?: boolean;
  /**
   * When true (default), Win32 ShowWindow(SW_RESTORE) if iconic.
   * Shell Guide soft-hold must pass false — SW_RESTORE on a previously
   * exclusive-fullscreen HWND restores the windowed frame and flashes the
   * taskbar before Electron re-enters setFullScreen(true). Minimized recovery
   * stays on Electron restore() + setFullScreen first.
   */
  restoreIfMinimized?: boolean;
  /**
   * When true, skip Electron `win.show()` — already-visible exclusive FS
   * + show storms briefly yield the desktop (Firefox/taskbar flash under
   * living-room FS). Win32 SetForeground + webContents.focus still run.
   */
  skipElectronShow?: boolean;
  /**
   * Already-visible Guide overlay reclaim: no AOT / moveTop / BringWindowToTop.
   * Those Z-order flaps open Win11 Start/Search on the primary (other) monitor
   * while Guide sits on the game display (Jacob 0.2.128 dogfood).
   * Win32 SetForegroundWindow only (+ optional Electron focus).
   */
  quiet?: boolean;
};

/**
 * Best-effort Win32 SetForegroundWindow on an Electron BrowserWindow.
 * Uses AllowSetForegroundWindow so we can reclaim from RetroArch / Game Bar
 * without yanking unrelated apps on another monitor into the foreground.
 * No-op on non-Windows or if the HWND cannot be read.
 *
 * Electron show/focus always runs; the PowerShell AttachThreadInput path is
 * throttled per HWND so Guide open cannot fork dozens of shells.
 */
export function forceForegroundWindow(
  win: BrowserWindow | null | undefined,
  opts?: ForceForegroundOptions,
): void {
  if (!win || win.isDestroyed()) return;

  const quiet = opts?.quiet === true;
  const useAlwaysOnTop = !quiet && opts?.alwaysOnTop !== false;
  const restoreIfMinimized = !quiet && opts?.restoreIfMinimized !== false;
  const skipElectronShow = quiet || opts?.skipElectronShow === true;

  try {
    win.setIgnoreMouseEvents(false);
    win.setFocusable(true);
    // Caller may pass alwaysOnTop:false when AOT was already set on fresh
    // show — re-poking screen-saver AOT flaps transparent Guide (flash).
    if (useAlwaysOnTop) {
      win.setAlwaysOnTop(true, "screen-saver");
    }
    if (!quiet) {
      win.moveTop();
    }
    // Visible exclusive-FS shell: show() flaps the desktop under the shell.
    if (!skipElectronShow) {
      win.show(); // pragma: allowlist secret
    }
    // Always Electron-focus the overlay BrowserWindow + webContents.
    // Quiet skips Z-order (moveTop/AOT/BringWindowToTop) to avoid Start on
    // mon2, but must still focus the renderer — AOT can paint Guide while
    // Chromium Gamepad stays dead until a click on the overlay (Jacob
    // 0.2.129: visible blade, pad dead until overlay click).
    try {
      win.focus();
    } catch {
      /* ignore */
    }
    if (!win.webContents.isDestroyed()) {
      try {
        win.webContents.focus();
      } catch {
        /* ignore */
      }
    }
  } catch {
    /* best-effort */
  }

  if (process.platform !== "win32") return;

  let hwnd: string | null = null;
  try {
    hwnd = hwndFromNativeHandle(win.getNativeWindowHandle());
  } catch {
    hwnd = null;
  }
  if (!hwnd || hwnd === "0") return;

  const now = Date.now();
  if (hwnd === lastFgPsHwnd && now - lastFgPsAt < FG_PS_THROTTLE_MS) {
    return;
  }
  lastFgPsHwnd = hwnd;
  lastFgPsAt = now;

  // Unique type name when skipping SW_RESTORE / quiet so Add-Type does not
  // collide with a prior FG helper definition in a reused PowerShell process.
  const typeName = quiet
    ? "RgOverlayFgQuiet"
    : restoreIfMinimized
      ? "RgOverlayFg"
      : "RgOverlayFgNoRestore";
  const restoreLine = quiet
    ? "    // Quiet overlay: never SW_RESTORE / BringWindowToTop (Start leak)."
    : restoreIfMinimized
      ? "    if (IsIconic(h)) ShowWindow(h, SW_RESTORE);"
      : "    // Shell soft-hold: never SW_RESTORE — Electron owns FS restore.";
  const bringLine = quiet
    ? "    // skip BringWindowToTop — dual-mon Start/Search on primary."
    : "    BringWindowToTop(h);";

  const script = `
$ErrorActionPreference = 'SilentlyContinue'
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class ${typeName} {
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);
  [DllImport("user32.dll")] public static extern bool AllowSetForegroundWindow(int dwProcessId);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  const int SW_RESTORE = 9;
  const int ASFW_ANY = -1;
  public static void Focus(IntPtr h) {
    AllowSetForegroundWindow(ASFW_ANY);
${restoreLine}
    IntPtr fg = GetForegroundWindow();
    uint fgPid; uint fgTid = GetWindowThreadProcessId(fg, out fgPid);
    uint our = GetCurrentThreadId();
    if (fgTid != our) AttachThreadInput(our, fgTid, true);
${bringLine}
    SetForegroundWindow(h);
    if (fgTid != our) AttachThreadInput(our, fgTid, false);
  }
}
"@
[${typeName}]::Focus([IntPtr]${hwnd})
`;

  try {
    const child = spawn(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-Command",
        script,
      ],
      { windowsHide: true, stdio: "ignore" },
    );
    child.unref();
  } catch {
    /* ignore */
  }
}

/**
 * Focus a known RetroArch HWND (decimal string) after Guide close.
 * Prefer this over EnumWindows-by-PID when the cache is warm — faster and
 * avoids picking a wrong child/tool window.
 */
export function forceForegroundHwnd(hwnd: string | null | undefined): void {
  if (process.platform !== "win32") return;
  const id = typeof hwnd === "string" ? hwnd.trim() : "";
  if (!id || !/^\d+$/.test(id) || id === "0") return;

  const now = Date.now();
  if (id === lastFgPsHwnd && now - lastFgPsAt < FG_PS_THROTTLE_MS) {
    return;
  }
  lastFgPsHwnd = id;
  lastFgPsAt = now;

  const script = `
$ErrorActionPreference = 'SilentlyContinue'
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class RgFgHwnd {
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);
  [DllImport("user32.dll")] public static extern bool AllowSetForegroundWindow(int dwProcessId);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  const int SW_RESTORE = 9;
  const int ASFW_ANY = -1;
  public static void Focus(IntPtr h) {
    AllowSetForegroundWindow(ASFW_ANY);
    if (IsIconic(h)) ShowWindow(h, SW_RESTORE);
    IntPtr fg = GetForegroundWindow();
    uint fgPid; uint fgTid = GetWindowThreadProcessId(fg, out fgPid);
    uint our = GetCurrentThreadId();
    if (fgTid != 0 && fgTid != our) AttachThreadInput(our, fgTid, true);
    BringWindowToTop(h);
    SetForegroundWindow(h);
    if (fgTid != 0 && fgTid != our) AttachThreadInput(our, fgTid, false);
  }
}
"@
[RgFgHwnd]::Focus([IntPtr]${id})
`;

  try {
    const child = spawn(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-Command",
        script,
      ],
      { windowsHide: true, stdio: "ignore" },
    );
    child.unref();
  } catch {
    /* ignore */
  }
}

/**
 * Focus RetroArch (or any tracked PID) so pad returns to the game after
 * overlay resume — without raising the Vexis shell or other-monitor apps.
 */
export function focusProcessWindows(pid: number): void {
  if (process.platform !== "win32" || !pid) return;

  const script = `
$ErrorActionPreference = 'SilentlyContinue'
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class VexisFocusPid {
  public delegate bool EnumProc(IntPtr hWnd, IntPtr lParam);
  [StructLayout(LayoutKind.Sequential)]
  public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr l);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT r);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool AllowSetForegroundWindow(int dwProcessId);
  const int SW_RESTORE = 9;
  const int ASFW_ANY = -1;
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  public static bool Focus(uint pid) {
    IntPtr found = IntPtr.Zero;
    int bestArea = -1;
    EnumWindows((h, l) => {
      uint wpid;
      GetWindowThreadProcessId(h, out wpid);
      if (wpid != pid || !IsWindowVisible(h)) return true;
      RECT r;
      if (!GetWindowRect(h, out r)) return true;
      int area = (r.Right - r.Left) * (r.Bottom - r.Top);
      if (area > bestArea) { bestArea = area; found = h; }
      return true;
    }, IntPtr.Zero);
    if (found == IntPtr.Zero) return false;
    // Survive focus steal from taskbar blinks / notifications / other apps
    // (Cursor Cloud Agent, toast centers) — AttachThreadInput + ASFW_ANY.
    AllowSetForegroundWindow(ASFW_ANY);
    if (IsIconic(found)) ShowWindow(found, SW_RESTORE);
    IntPtr fg = GetForegroundWindow();
    uint fgPid; uint fgTid = GetWindowThreadProcessId(fg, out fgPid);
    uint our = GetCurrentThreadId();
    if (fgTid != 0 && fgTid != our) AttachThreadInput(our, fgTid, true);
    BringWindowToTop(found);
    bool ok = SetForegroundWindow(found);
    if (fgTid != 0 && fgTid != our) AttachThreadInput(our, fgTid, false);
    return ok;
  }
}
"@
[void][VexisFocusPid]::Focus([uint32]${pid})
`;

  try {
    const child = spawn(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-Command",
        script,
      ],
      { windowsHide: true, stdio: "ignore" },
    );
    child.unref();
  } catch {
    /* ignore */
  }
}

export type ProcessWindowInfo = {
  bounds: Rect;
  hwnd: string;
};

/**
 * True when the foreground top-level window belongs to `pid` (RetroArch focused).
 * Non-Windows: assume focused while emulating (no HWND probe).
 */
export async function isProcessForeground(pid: number): Promise<boolean> {
  if (!pid) return false;
  if (process.platform !== "win32") return true;

  const script = `
$ErrorActionPreference = 'SilentlyContinue'
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class RaFgProbe {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  public static uint FgPid() {
    IntPtr h = GetForegroundWindow();
    if (h == IntPtr.Zero) return 0;
    uint pid;
    GetWindowThreadProcessId(h, out pid);
    return pid;
  }
}
"@
[RaFgProbe]::FgPid()
`;
  const raw = (await runPowerShell(script)).trim();
  const fg = Number(raw);
  return Number.isFinite(fg) && fg > 0 && fg === pid;
}

export type ForegroundProcessInfo = {
  pid: number;
  processName: string | null;
};

/**
 * Foreground top-level window PID + process name (Win32).
 * Used by Guide overlay blur policy to honor intentional second-monitor apps.
 */
export async function getForegroundProcessInfo(): Promise<ForegroundProcessInfo | null> {
  if (process.platform !== "win32") return null;

  const script = `
$ErrorActionPreference = 'SilentlyContinue'
Add-Type @"
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
public static class RgOverlayFgInfo {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  public static string Info() {
    IntPtr h = GetForegroundWindow();
    if (h == IntPtr.Zero) return "";
    uint pid;
    GetWindowThreadProcessId(h, out pid);
    if (pid == 0) return "";
    string name = "";
    try {
      var p = Process.GetProcessById((int)pid);
      name = p.ProcessName ?? "";
    } catch { }
    return string.Format("{0}|{1}", pid, name);
  }
}
"@
[RgOverlayFgInfo]::Info()
`;
  const raw = (await runPowerShell(script)).trim();
  if (!raw) return null;
  const pipe = raw.indexOf("|");
  const pidPart = pipe >= 0 ? raw.slice(0, pipe) : raw;
  const namePart = pipe >= 0 ? raw.slice(pipe + 1) : "";
  const pid = Number(pidPart);
  if (!Number.isFinite(pid) || pid <= 0) return null;
  return {
    pid: Math.floor(pid),
    processName: namePart.trim() ? namePart.trim() : null,
  };
}

/**
 * Resolve the largest visible top-level window for a PID (RetroArch game surface).
 * Used to place the Guide overlay on the correct multi-monitor display.
 */
export async function getProcessWindowBounds(
  pid: number,
): Promise<ProcessWindowInfo | null> {
  if (process.platform !== "win32" || !pid) return null;

  const script = `
$ErrorActionPreference = 'SilentlyContinue'
Add-Type @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class VexisWinBounds {
  public delegate bool EnumProc(IntPtr hWnd, IntPtr lParam);
  [StructLayout(LayoutKind.Sequential)]
  public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr l);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT r);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  public static string Largest(uint pid) {
    IntPtr best = IntPtr.Zero;
    int bestArea = -1;
    RECT bestR = new RECT();
    EnumWindows((h, l) => {
      uint wpid;
      GetWindowThreadProcessId(h, out wpid);
      if (wpid != pid || !IsWindowVisible(h) || IsIconic(h)) return true;
      RECT r;
      if (!GetWindowRect(h, out r)) return true;
      int w = r.Right - r.Left;
      int ht = r.Bottom - r.Top;
      if (w < 64 || ht < 64) return true;
      int area = w * ht;
      if (area > bestArea) {
        bestArea = area;
        best = h;
        bestR = r;
      }
      return true;
    }, IntPtr.Zero);
    if (best == IntPtr.Zero) return "";
    return string.Format("{0}|{1}|{2}|{3}|{4}",
      best.ToInt64(), bestR.Left, bestR.Top,
      bestR.Right - bestR.Left, bestR.Bottom - bestR.Top);
  }
}
"@
[VexisWinBounds]::Largest([uint32]${pid})
`;

  const raw = (await runPowerShell(script)).trim();
  if (!raw) return null;
  const parts = raw.split("|");
  if (parts.length < 5) return null;
  const hwnd = parts[0]!;
  const x = Number(parts[1]);
  const y = Number(parts[2]);
  const width = Number(parts[3]);
  const height = Number(parts[4]);
  if (![x, y, width, height].every((n) => Number.isFinite(n)) || width < 64 || height < 64) {
    return null;
  }
  return { hwnd, bounds: { x, y, width, height } };
}
