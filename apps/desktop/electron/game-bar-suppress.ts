/**
 * Suppress Windows Xbox Game Bar / System capture while Vexis owns Guide.
 *
 * `UseNexusForGameBarEnabled=0` maps to Settings → Gaming → Game Bar →
 * "Allow your controller to open Game Bar". Without this, Guide opens Vexis
 * then Game Bar steals focus and the pad dies.
 *
 * Registry writes are best-effort HKCU only (no admin). Non-Windows → no-op.
 * Previous value is restored when ownership turns off or the app quits.
 */

import { spawn } from "node:child_process";

const GAME_BAR_KEY = "HKCU\\Software\\Microsoft\\GameBar";
const NEXUS_VALUE = "UseNexusForGameBarEnabled";

export type NexusRestore = {
  /** Prior DWORD, or null if the value was absent. */
  previous: number | null;
  /** True when we wrote 0 for this ownership session. */
  applied: boolean;
};

let restoreState: NexusRestore | null = null;

function runReg(args: string[]): Promise<{ code: number; stdout: string }> {
  return new Promise((resolve) => {
    if (process.platform !== "win32") {
      resolve({ code: 1, stdout: "" });
      return;
    }
    const child = spawn("reg.exe", args, {
      windowsHide: true,
      stdio: ["ignore", "pipe", "ignore"],
    });
    let stdout = "";
    child.stdout?.setEncoding("utf8");
    child.stdout?.on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.on("error", () => resolve({ code: 1, stdout: "" }));
    child.on("close", (code) => resolve({ code: code ?? 1, stdout }));
  });
}

/** Parse `reg query` DWORD output → number, or null if missing. */
export function parseRegDword(stdout: string): number | null {
  const match = /UseNexusForGameBarEnabled\s+REG_DWORD\s+0x([0-9a-fA-F]+)/i.exec(
    stdout,
  );
  if (!match?.[1]) return null;
  return Number.parseInt(match[1], 16);
}

async function queryNexus(): Promise<number | null> {
  const { code, stdout } = await runReg([
    "query",
    GAME_BAR_KEY,
    "/v",
    NEXUS_VALUE,
  ]);
  if (code !== 0) return null;
  return parseRegDword(stdout);
}

async function writeNexus(value: number): Promise<boolean> {
  const { code } = await runReg([
    "add",
    GAME_BAR_KEY,
    "/v",
    NEXUS_VALUE,
    "/t",
    "REG_DWORD",
    "/d",
    String(value >>> 0),
    "/f",
  ]);
  return code === 0;
}

async function deleteNexus(): Promise<boolean> {
  const { code } = await runReg([
    "delete",
    GAME_BAR_KEY,
    "/v",
    NEXUS_VALUE,
    "/f",
  ]);
  return code === 0;
}

/**
 * While Vexis owns Guide: force controller→Game Bar nexus off.
 * Idempotent; remembers the first prior value for restore.
 */
export async function applyGameBarNexusSuppress(): Promise<NexusRestore> {
  if (process.platform !== "win32") {
    return { previous: null, applied: false };
  }
  if (restoreState?.applied) return restoreState;

  const previous = await queryNexus();
  // Already disabled — still mark applied so we don't clobber on restore
  // if the user had it off already (restore keeps 0 / absent).
  if (previous === 0) {
    restoreState = { previous: 0, applied: true };
    return restoreState;
  }

  const ok = await writeNexus(0);
  restoreState = { previous, applied: ok };
  return restoreState;
}

/** Restore the user's prior nexus setting (or delete if it was absent). */
export async function restoreGameBarNexusSuppress(): Promise<void> {
  if (process.platform !== "win32") return;
  const state = restoreState;
  restoreState = null;
  if (!state?.applied) return;

  if (state.previous == null) {
    await deleteNexus();
    return;
  }
  await writeNexus(state.previous);
}

/**
 * Best-effort: close Game Bar / Xbox Gaming Overlay windows that stole focus
 * after a Guide press. Does not uninstall packages — only posts WM_CLOSE.
 */
export function dismissGameBarWindows(): void {
  if (process.platform !== "win32") return;

  const script = `
$ErrorActionPreference = 'SilentlyContinue'
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class VexisGb {
  public delegate bool EnumProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc lpEnumFunc, IntPtr lParam);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr hWnd, uint Msg, IntPtr w, IntPtr l);
  const uint WM_CLOSE = 0x0010;
  public static void CloseMatching() {
    // Only known Game Bar / Xbox Gaming Overlay hosts — never Start,
    // Action Center, or Widget Board (ShellExperienceHost).
    string[] names = new string[] {
      "GameBar", "XboxGameBar", "XboxGamingOverlay", "GameBarFTServer"
    };
    EnumWindows((h, _) => {
      if (!IsWindowVisible(h)) return true;
      uint pid; GetWindowThreadProcessId(h, out pid);
      try {
        var p = System.Diagnostics.Process.GetProcessById((int)pid);
        var pn = p.ProcessName ?? "";
        foreach (var n in names) {
          if (string.Equals(pn, n, StringComparison.OrdinalIgnoreCase)) {
            PostMessage(h, WM_CLOSE, IntPtr.Zero, IntPtr.Zero);
            break;
          }
        }
      } catch { }
      return true;
    }, IntPtr.Zero);
  }
}
"@
[VexisGb]::CloseMatching()
`;

  try {
    spawn(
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
  } catch {
    /* ignore */
  }
}

/**
 * Best-effort: push Steam Big Picture / Guide-spawned Steam UI behind the
 * Vexis overlay without quitting Steam. Guide still opens BPM when Steam's
 * "Xbox button opens Big Picture" is on — we minimize those windows so RA
 * stays under the overlay and Resume doesn't land on Steam.
 */
export function dismissSteamBigPictureWindows(): void {
  if (process.platform !== "win32") return;

  const script = `
$ErrorActionPreference = 'SilentlyContinue'
Add-Type @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class VexisSteamBp {
  public delegate bool EnumProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc lpEnumFunc, IntPtr lParam);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern int GetWindowText(IntPtr hWnd, StringBuilder lp, int max);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT r);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  const int SW_MINIMIZE = 6;
  static bool LooksLikeBigPicture(string title, int w, int h) {
    var t = title ?? "";
    if (t.IndexOf("Big Picture", StringComparison.OrdinalIgnoreCase) >= 0) return true;
    if (t.IndexOf("Steam Overlay", StringComparison.OrdinalIgnoreCase) >= 0) return true;
    // BPM / Guide-spawned Steam UI is usually a large top-level window.
    if (t.IndexOf("Steam", StringComparison.OrdinalIgnoreCase) >= 0 && w >= 800 && h >= 600)
      return true;
    return false;
  }
  public static void MinimizeMatching() {
    string[] names = new string[] { "steam", "steamwebhelper" };
    EnumWindows((h, _) => {
      if (!IsWindowVisible(h)) return true;
      uint pid; GetWindowThreadProcessId(h, out pid);
      try {
        var p = System.Diagnostics.Process.GetProcessById((int)pid);
        var pn = p.ProcessName ?? "";
        bool steam = false;
        foreach (var n in names) {
          if (string.Equals(pn, n, StringComparison.OrdinalIgnoreCase)) { steam = true; break; }
        }
        if (!steam) return true;
        var sb = new StringBuilder(512);
        GetWindowText(h, sb, sb.Capacity);
        RECT r; GetWindowRect(h, out r);
        int w = Math.Abs(r.R - r.L);
        int ht = Math.Abs(r.B - r.T);
        if (LooksLikeBigPicture(sb.ToString(), w, ht)) {
          ShowWindow(h, SW_MINIMIZE);
        }
      } catch { }
      return true;
    }, IntPtr.Zero);
  }
}
"@
[VexisSteamBp]::MinimizeMatching()
`;

  try {
    spawn(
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
  } catch {
    /* ignore */
  }
}

/** Schedule a few dismiss passes — Game Bar often spawns a beat after Guide. */
export function dismissGameBarBurst(delaysMs: readonly number[] = [0, 80, 220, 500, 1100]): void {
  for (const ms of delaysMs) {
    setTimeout(() => dismissGameBarWindows(), ms);
  }
}

/**
 * Guide edge while Vexis owns the pad: dismiss Game Bar (WM_CLOSE) and
 * minimize Steam Big Picture so neither sits under / steals from the overlay.
 */
export function dismissOsGuideStealersBurst(
  delaysMs: readonly number[] = [0, 80, 220, 500, 1100, 1800],
): void {
  for (const ms of delaysMs) {
    setTimeout(() => {
      dismissGameBarWindows();
      dismissSteamBigPictureWindows();
    }, ms);
  }
}

/** Test helper — clear module restore memory. */
export function _resetGameBarSuppressForTests(): void {
  restoreState = null;
}
