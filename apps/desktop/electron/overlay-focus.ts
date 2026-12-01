/**
 * Steal OS foreground for the Guide overlay (Windows) so Chromium Gamepad
 * sees the pad. Avoid focusing the main Vexis shell — that leaked Start+Select
 * into shell LB/RB tab changes and other apps.
 */

import { BrowserWindow } from "electron";
import { spawn } from "node:child_process";

function hwndFromNativeHandle(buf: Buffer): string | null {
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

/**
 * Best-effort Win32 SetForegroundWindow on an Electron BrowserWindow.
 * No-op on non-Windows or if the HWND cannot be read.
 */
export function forceForegroundWindow(win: BrowserWindow | null | undefined): void {
  if (!win || win.isDestroyed()) return;

  try {
    win.setIgnoreMouseEvents(false);
    win.setFocusable(true);
    win.setAlwaysOnTop(true, "screen-saver");
    win.moveTop();
    win.show();
    win.focus();
    if (!win.webContents.isDestroyed()) {
      win.webContents.focus();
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

  const script = `
$ErrorActionPreference = 'SilentlyContinue'
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class VexisFg {
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  const int SW_RESTORE = 9;
  public static void Focus(IntPtr h) {
    if (IsIconic(h)) ShowWindow(h, SW_RESTORE);
    IntPtr fg = GetForegroundWindow();
    uint fgPid; uint fgTid = GetWindowThreadProcessId(fg, out fgPid);
    uint our = GetCurrentThreadId();
    if (fgTid != our) AttachThreadInput(our, fgTid, true);
    BringWindowToTop(h);
    SetForegroundWindow(h);
    if (fgTid != our) AttachThreadInput(our, fgTid, false);
  }
}
"@
[VexisFg]::Focus([IntPtr]${hwnd})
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
 * overlay resume — without raising the Vexis shell.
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
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr l);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr hWnd);
  const int SW_RESTORE = 9;
  public static bool Focus(uint pid) {
    IntPtr found = IntPtr.Zero;
    EnumWindows((h, l) => {
      uint wpid;
      GetWindowThreadProcessId(h, out wpid);
      if (wpid == pid && IsWindowVisible(h)) { found = h; return false; }
      return true;
    }, IntPtr.Zero);
    if (found == IntPtr.Zero) return false;
    if (IsIconic(found)) ShowWindow(found, SW_RESTORE);
    BringWindowToTop(found);
    return SetForegroundWindow(found);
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
