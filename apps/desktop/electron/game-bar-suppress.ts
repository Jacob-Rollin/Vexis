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
 * "Xbox button opens Big Picture" is on — we hide/minimize those windows so
 * RA stays under the overlay and Resume doesn't land on Steam.
 *
 * Uses SW_SHOWMINNOACTIVE (not SW_MINIMIZE) so Windows does not activate the
 * next Z-order window mid-flash, and never SetForegroundWindow on Steam HWND.
 * When `refocusHwnd` is set, immediately SetForegroundWindow that HWND after
 * dismiss so focus stays on the overlay (not RetroArch / Steam).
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
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  // Minimize WITHOUT activating the next window (avoids Steam flash → RA).
  const int SW_SHOWMINNOACTIVE = 7;
  const int SW_HIDE = 0;
  const int SW_RESTORE = 9;
  const int ASFW_ANY = -1;
  static bool LooksLikeGuideSteal(string title, int w, int h) {
    var t = title ?? "";
    if (t.IndexOf("Big Picture", StringComparison.OrdinalIgnoreCase) >= 0) return true;
    if (t.IndexOf("Steam Overlay", StringComparison.OrdinalIgnoreCase) >= 0) return true;
    if (t.IndexOf("Steam Big Picture", StringComparison.OrdinalIgnoreCase) >= 0) return true;
    // Guide-spawned Steam UI is usually a large top-level window (incl. blank title).
    if (w >= 640 && h >= 480) return true;
    if (t.IndexOf("Steam", StringComparison.OrdinalIgnoreCase) >= 0 && w >= 400 && h >= 300)
      return true;
    return false;
  }
  static bool IsSteamProcess(string pn) {
    return string.Equals(pn, "steam", StringComparison.OrdinalIgnoreCase)
        || string.Equals(pn, "steamwebhelper", StringComparison.OrdinalIgnoreCase);
  }
  public static void MinimizeMatching(long refocusHwnd) {
    IntPtr fg = GetForegroundWindow();
    EnumWindows((h, _) => {
      // Include iconic? No — already minimized. Include invisible that just
      // flashed: still catch IsWindowVisible so we act on the flash frame.
      if (!IsWindowVisible(h) && !IsIconic(h)) return true;
      uint pid; GetWindowThreadProcessId(h, out pid);
      try {
        var p = System.Diagnostics.Process.GetProcessById((int)pid);
        var pn = p.ProcessName ?? "";
        if (!IsSteamProcess(pn)) return true;
        var sb = new StringBuilder(512);
        GetWindowText(h, sb, sb.Capacity);
        RECT r; GetWindowRect(h, out r);
        int w = Math.Abs(r.R - r.L);
        int ht = Math.Abs(r.B - r.T);
        var title = sb.ToString();
        bool steal = LooksLikeGuideSteal(title, w, ht);
        // Always suppress whatever Steam window currently owns foreground.
        if (!steal && h == fg) steal = true;
        if (!steal) return true;
        // Prefer no-activate minimize (avoids focus handoff flash).
        ShowWindow(h, SW_SHOWMINNOACTIVE);
        // Hide only clear Guide stealers — never the everyday Steam client.
        bool bpm =
          title.IndexOf("Big Picture", StringComparison.OrdinalIgnoreCase) >= 0
          || title.IndexOf("Steam Overlay", StringComparison.OrdinalIgnoreCase) >= 0
          || h == fg;
        if (bpm) ShowWindow(h, SW_HIDE);
      } catch { }
      return true;
    }, IntPtr.Zero);
    if (refocusHwnd != 0) {
      IntPtr overlay = new IntPtr(refocusHwnd);
      // Never focus Steam — only the Vexis overlay HWND.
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

/**
 * Coalesce overlapping Guide-edge bursts. A 12-tick × 2 PowerShell storm per
 * fightGuideStealers call (open + onShown + XInput) froze N64 cores.
 */
const STEALER_BURST_COALESCE_MS = 700;
/** Shorter than pre-0.2.36 — early hits matter; long tail is the watchdog. */
const DEFAULT_STEALER_BURST_MS = [0, 40, 120, 320, 900] as const;

let stealerBurstGeneration = 0;
let lastStealerBurstAt = 0;
let stealerBurstTimerCount = 0;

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

/** One Game Bar + Steam dismiss pass (watchdog / coalesce tail). */
export function dismissOsGuideStealersOnce(
  opts?: Pick<DismissStealersOptions, "overlayHwnd">,
): void {
  dismissGameBarWindows();
  dismissSteamBigPictureWindows({
    refocusHwnd: resolveOverlayHwnd(opts?.overlayHwnd),
  });
}

/**
 * Guide edge while Vexis owns the pad: dismiss Game Bar (WM_CLOSE) and
 * minimize Steam Big Picture so neither sits under / steals from the overlay.
 * Optionally re-focus the Vexis overlay HWND after each pass.
 *
 * Overlapping calls within {@link STEALER_BURST_COALESCE_MS} collapse to a
 * single immediate pass — avoids PowerShell process storms on N64.
 */
export function dismissOsGuideStealersBurst(
  opts?: DismissStealersOptions,
): void {
  const now = Date.now();
  if (now - lastStealerBurstAt < STEALER_BURST_COALESCE_MS) {
    // Late duplicate edge (XInput + onShown + open) — one pass only.
    dismissOsGuideStealersOnce(opts);
    return;
  }
  lastStealerBurstAt = now;
  const generation = ++stealerBurstGeneration;
  const delays = opts?.delaysMs ?? DEFAULT_STEALER_BURST_MS;
  // Fire the first pass synchronously (same tick as Guide edge) before any
  // await/pause work can let Steam paint.
  dismissOsGuideStealersOnce(opts);
  for (const ms of delays) {
    if (ms === 0) continue;
    stealerBurstTimerCount += 1;
    setTimeout(() => {
      stealerBurstTimerCount = Math.max(0, stealerBurstTimerCount - 1);
      if (generation !== stealerBurstGeneration) return;
      dismissOsGuideStealersOnce(opts);
    }, ms);
  }
}

/** Test helper — clear module restore memory + burst coalesce state. */
export function _resetGameBarSuppressForTests(): void {
  restoreState = null;
  steamGuideRestore = null;
  stealerBurstGeneration = 0;
  lastStealerBurstAt = 0;
  stealerBurstTimerCount = 0;
}

/** Test helper — inspect coalesce bookkeeping. */
export function _stealerBurstTestState(): {
  generation: number;
  lastAt: number;
  pendingTimers: number;
  coalesceMs: number;
} {
  return {
    generation: stealerBurstGeneration,
    lastAt: lastStealerBurstAt,
    pendingTimers: stealerBurstTimerCount,
    coalesceMs: STEALER_BURST_COALESCE_MS,
  };
}
