/**
 * Suppress Windows Xbox Game Bar + Steam Guide stealers while Vexis owns Guide.
 *
 * Layers:
 * 1. `UseNexusForGameBarEnabled=0` — Settings → Gaming → Game Bar →
 *    "Allow your controller to open Game Bar".
 * 2. `bUseXboxGuideButton=0` under `HKCU\Software\Valve\Steam` — best-effort
 *    stop Steam from treating Guide as "open Big Picture" (same chord Vexis uses).
 * 3. Dismiss bursts — WM_CLOSE Game Bar hosts; minimize Steam BPM / overlay
 *    windows that still spawn, then optionally re-focus the Vexis overlay HWND
 *    so minimize does not hand OS focus to RetroArch under the overlay.
 *
 * Registry writes are best-effort HKCU only (no admin). Non-Windows → no-op.
 * Prior values are restored when ownership turns off or the app quits.
 */

import { spawn } from "node:child_process";

const GAME_BAR_KEY = "HKCU\\Software\\Microsoft\\GameBar";
const NEXUS_VALUE = "UseNexusForGameBarEnabled";

const STEAM_KEY = "HKCU\\Software\\Valve\\Steam";
const STEAM_GUIDE_VALUE = "bUseXboxGuideButton";

export type NexusRestore = {
  /** Prior DWORD, or null if the value was absent. */
  previous: number | null;
  /** True when we wrote 0 for this ownership session. */
  applied: boolean;
};

export type SteamGuideRestore = {
  previous: number | null;
  applied: boolean;
};

let restoreState: NexusRestore | null = null;
let steamGuideRestore: SteamGuideRestore | null = null;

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

/** Parse `reg query` DWORD for a named value → number, or null if missing. */
export function parseRegDword(
  stdout: string,
  valueName = NEXUS_VALUE,
): number | null {
  const escaped = valueName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(
    `${escaped}\\s+REG_DWORD\\s+0x([0-9a-fA-F]+)`,
    "i",
  ).exec(stdout);
  if (!match?.[1]) return null;
  return Number.parseInt(match[1], 16);
}

async function queryDword(
  key: string,
  valueName: string,
): Promise<number | null> {
  const { code, stdout } = await runReg(["query", key, "/v", valueName]);
  if (code !== 0) return null;
  return parseRegDword(stdout, valueName);
}

async function writeDword(
  key: string,
  valueName: string,
  value: number,
): Promise<boolean> {
  const { code } = await runReg([
    "add",
    key,
    "/v",
    valueName,
    "/t",
    "REG_DWORD",
    "/d",
    String(value >>> 0),
    "/f",
  ]);
  return code === 0;
}

async function deleteDword(key: string, valueName: string): Promise<boolean> {
  const { code } = await runReg(["delete", key, "/v", valueName, "/f"]);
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

  const previous = await queryDword(GAME_BAR_KEY, NEXUS_VALUE);
  // Already disabled — still mark applied so we don't clobber on restore
  // if the user had it off already (restore keeps 0 / absent).
  if (previous === 0) {
    restoreState = { previous: 0, applied: true };
    return restoreState;
  }

  const ok = await writeDword(GAME_BAR_KEY, NEXUS_VALUE, 0);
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
    await deleteDword(GAME_BAR_KEY, NEXUS_VALUE);
    return;
  }
  await writeDword(GAME_BAR_KEY, NEXUS_VALUE, state.previous);
}

/**
 * While Vexis owns Guide: best-effort disable Steam's Xbox Guide → Big Picture
 * hook (`bUseXboxGuideButton=0`). Idempotent; restores prior value on exit.
 * Steam may need a moment to notice — dismiss burst remains the reactive path.
 */
export async function applySteamGuideSuppress(): Promise<SteamGuideRestore> {
  if (process.platform !== "win32") {
    return { previous: null, applied: false };
  }
  if (steamGuideRestore?.applied) return steamGuideRestore;

  const previous = await queryDword(STEAM_KEY, STEAM_GUIDE_VALUE);
  if (previous === 0) {
    steamGuideRestore = { previous: 0, applied: true };
    return steamGuideRestore;
  }

  const ok = await writeDword(STEAM_KEY, STEAM_GUIDE_VALUE, 0);
  steamGuideRestore = { previous, applied: ok };
  return steamGuideRestore;
}

/** Restore Steam's prior Guide→BPM DWORD (or delete if it was absent). */
export async function restoreSteamGuideSuppress(): Promise<void> {
  if (process.platform !== "win32") return;
  const state = steamGuideRestore;
  steamGuideRestore = null;
  if (!state?.applied) return;

  if (state.previous == null) {
    await deleteDword(STEAM_KEY, STEAM_GUIDE_VALUE);
    return;
  }
  await writeDword(STEAM_KEY, STEAM_GUIDE_VALUE, state.previous);
}

/** Apply both Game Bar + Steam Guide suppressors for a ownership session. */
export async function applyOsGuideSuppressors(): Promise<void> {
  await Promise.all([applyGameBarNexusSuppress(), applySteamGuideSuppress()]);
}

/** Restore both Game Bar + Steam Guide suppressors. */
export async function restoreOsGuideSuppressors(): Promise<void> {
  await Promise.all([
    restoreGameBarNexusSuppress(),
    restoreSteamGuideSuppress(),
  ]);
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
 *
 * When `refocusHwnd` is set, immediately SetForegroundWindow that HWND after
 * minimize so Windows does not hand focus to RetroArch under the overlay.
 */
export function dismissSteamBigPictureWindows(opts?: {
  refocusHwnd?: string | null;
}): void {
  if (process.platform !== "win32") return;

  const refocus =
    opts?.refocusHwnd && /^\d+$/.test(opts.refocusHwnd)
      ? opts.refocusHwnd
      : "";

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
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool AllowSetForegroundWindow(int dwProcessId);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  const int SW_MINIMIZE = 6;
  const int SW_RESTORE = 9;
  const int ASFW_ANY = -1;
  static bool LooksLikeBigPicture(string title, int w, int h) {
    var t = title ?? "";
    if (t.IndexOf("Big Picture", StringComparison.OrdinalIgnoreCase) >= 0) return true;
    if (t.IndexOf("Steam Overlay", StringComparison.OrdinalIgnoreCase) >= 0) return true;
    // BPM / Guide-spawned Steam UI is usually a large top-level window.
    if (t.IndexOf("Steam", StringComparison.OrdinalIgnoreCase) >= 0 && w >= 800 && h >= 600)
      return true;
    return false;
  }
  public static void MinimizeMatching(long refocusHwnd) {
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
    if (refocusHwnd != 0) {
      IntPtr overlay = new IntPtr(refocusHwnd);
      AllowSetForegroundWindow(ASFW_ANY);
      if (IsIconic(overlay)) ShowWindow(overlay, SW_RESTORE);
      BringWindowToTop(overlay);
      SetForegroundWindow(overlay);
    }
  }
}
"@
[VexisSteamBp]::MinimizeMatching([int64](${refocus || "0"}))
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
export function dismissGameBarBurst(
  delaysMs: readonly number[] = [0, 80, 220, 500, 1100],
): void {
  for (const ms of delaysMs) {
    setTimeout(() => dismissGameBarWindows(), ms);
  }
}

export type DismissStealersOptions = {
  /**
   * Overlay HWND (decimal string) or live provider. Prefer a provider so
   * later burst passes still refocus after the overlay HWND appears
   * (first Guide used to capture `null` for the whole burst → Steam flash).
   */
  overlayHwnd?: string | null | (() => string | null);
  delaysMs?: readonly number[];
};

function resolveOverlayHwnd(
  value: DismissStealersOptions["overlayHwnd"],
): string | null {
  if (typeof value === "function") {
    try {
      return value() ?? null;
    } catch {
      return null;
    }
  }
  return value ?? null;
}

/**
 * Guide edge while Vexis owns the pad: dismiss Game Bar (WM_CLOSE) and
 * minimize Steam Big Picture so neither sits under / steals from the overlay.
 * Optionally re-focus the Vexis overlay HWND after each pass.
 */
export function dismissOsGuideStealersBurst(
  opts?: DismissStealersOptions,
): void {
  // Front-load early passes — Steam BPM often wins the first ~200ms beat.
  const delays = opts?.delaysMs ?? [0, 40, 100, 200, 450, 900, 1600, 2800];
  for (const ms of delays) {
    setTimeout(() => {
      dismissGameBarWindows();
      dismissSteamBigPictureWindows({
        refocusHwnd: resolveOverlayHwnd(opts?.overlayHwnd),
      });
    }, ms);
  }
}

/** Test helper — clear module restore memory. */
export function _resetGameBarSuppressForTests(): void {
  restoreState = null;
  steamGuideRestore = null;
}
