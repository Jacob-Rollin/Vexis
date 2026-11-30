/**
 * Party “Pass controller” — toggle RetroArch netplay play ↔ spectate.
 *
 * Overlay-over-fullscreen RA is unreliable on Windows (Game Bar / Steam), so
 * Vexis uses the existing Guide minimize-reclaim pattern: Guide brings the
 * shell forward → System → Pass controller → focus RetroArch → inject the
 * session hotkey (`input_netplay_game_watch` = F9) → leave RA in the foreground.
 *
 * Peer must also Pass controller (or press F9 in-game) to take / release P1.
 */

import { spawn } from "node:child_process";
import { getActiveEmulatorSession } from "./launcher";

/** Matches `input_netplay_game_watch` in netplay appendconfig. */
export const PASS_CONTROLLER_HOTKEY = "f9" as const;
export const PASS_CONTROLLER_HOTKEY_LABEL = "F9";

export type PassControllerResult = {
  ok: boolean;
  message: string;
};

function focusAndSendF9Windows(pid: number): Promise<PassControllerResult> {
  const script = `
$ErrorActionPreference = 'Stop'
Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Collections.Generic;
public static class VexisPass {
  public delegate bool EnumProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc lpEnumFunc, IntPtr lParam);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
  const uint KEYEVENTF_KEYUP = 0x0002;
  const byte VK_F9 = 0x78;
  const int SW_RESTORE = 9;
  public static bool FocusPid(uint pid) {
    IntPtr found = IntPtr.Zero;
    EnumWindows((hWnd, lParam) => {
      uint wpid;
      GetWindowThreadProcessId(hWnd, out wpid);
      if (wpid == pid && IsWindowVisible(hWnd)) { found = hWnd; return false; }
      return true;
    }, IntPtr.Zero);
    if (found == IntPtr.Zero) return false;
    if (IsIconic(found)) ShowWindow(found, SW_RESTORE);
    return SetForegroundWindow(found);
  }
  public static void TapF9() {
    keybd_event(VK_F9, 0, 0, UIntPtr.Zero);
    keybd_event(VK_F9, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
  }
}
"@
$pidTarget = ${pid}
if (-not [VexisPass]::FocusPid([uint32]$pidTarget)) {
  Write-Output 'NO_WINDOW'
  exit 2
}
Start-Sleep -Milliseconds 180
[VexisPass]::TapF9()
Write-Output 'OK'
`;

  return new Promise((resolve) => {
    let settled = false;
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
      { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
    );
    let out = "";
    child.stdout?.on("data", (chunk: Buffer) => {
      out += chunk.toString("utf8");
    });
    const finish = (ok: boolean, message: string) => {
      if (settled) return;
      settled = true;
      resolve({ ok, message });
    };
    child.once("error", () =>
      finish(false, "Could not focus RetroArch to pass the controller."),
    );
    child.once("exit", (code) => {
      if (code === 0 && /OK/.test(out)) {
        finish(
          true,
          "Passed controller (play ↔ spectate). Friend: Guide → Pass controller to take over.",
        );
        return;
      }
      if (/NO_WINDOW/.test(out)) {
        finish(
          false,
          "Could not find the RetroArch window. Press F9 in-game to toggle play/spectate.",
        );
        return;
      }
      finish(
        false,
        "Pass controller failed. Press F9 in RetroArch to toggle play/spectate.",
      );
    });
    setTimeout(() => {
      try {
        child.kill();
      } catch {
        // ignore
      }
      finish(
        false,
        "Pass controller timed out. Press F9 in RetroArch to toggle play/spectate.",
      );
    }, 4000);
  });
}

/**
 * Focus the active RetroArch process and tap the netplay game-watch hotkey.
 * Windows: Win32 SetForegroundWindow + keybd_event F9.
 * Other platforms: return a clear fallback message (hotkey still bound in cfg).
 */
export async function passControllerToPeer(): Promise<PassControllerResult> {
  const session = getActiveEmulatorSession();
  if (!session) {
    return {
      ok: false,
      message: "No game running. Start a netplay session first.",
    };
  }
  if (!session.netplay) {
    return {
      ok: false,
      message: "Pass controller is only available during RetroArch netplay.",
    };
  }

  if (process.platform === "win32") {
    return focusAndSendF9Windows(session.pid);
  }

  return {
    ok: false,
    message: `Press ${PASS_CONTROLLER_HOTKEY_LABEL} in RetroArch to toggle play/spectate (desktop inject is Windows-only for now).`,
  };
}
