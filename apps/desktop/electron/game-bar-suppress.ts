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

import { spawn, type ChildProcess } from "node:child_process";

const GAME_BAR_KEY = "HKCU\\Software\\Microsoft\\GameBar";
const NEXUS_VALUE = "UseNexusForGameBarEnabled";

const STEAM_KEY = "HKCU\\Software\\Valve\\Steam";
const STEAM_GUIDE_VALUE = "bUseXboxGuideButton";

/**
 * Long-lived PowerShell that keeps Add-Type JIT warm. First Guide used to pay
 * a cold EnumWindows + Add-Type spawn cost → Steam painted for ~1s; later
 * opens felt fine. Worker stdin: `DISMISS <hwnd>` / `QUIT`.
 */
let stealerWorker: ChildProcess | null = null;
let stealerWorkerReady = false;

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

  // Remember prior DWORD once for restore on ownership off. Always re-write 0
  // on every call — Steam relaunch rewrites bUseXboxGuideButton=1 and Guide
  // then opens the Store (Jacob 0.2.87 dogfood). Early-return-if-applied left
  // that race open after the first ownership apply.
  if (!steamGuideRestore) {
    const previous = await queryDword(STEAM_KEY, STEAM_GUIDE_VALUE);
    steamGuideRestore = { previous, applied: false };
  }

  const ok = await writeDword(STEAM_KEY, STEAM_GUIDE_VALUE, 0);
  steamGuideRestore = {
    previous: steamGuideRestore.previous,
    applied: steamGuideRestore.applied || ok,
  };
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
  await Promise.all([
    applyGameBarNexusSuppress(),
    applySteamGuideSuppress(),
    // Refresh Steam-running cache while ownership is on (Controllers + AOT gate).
    querySteamRunning(),
  ]);
}

/** Restore both Game Bar + Steam Guide suppressors. */
export async function restoreOsGuideSuppressors(): Promise<void> {
  await Promise.all([
    restoreGameBarNexusSuppress(),
    restoreSteamGuideSuppress(),
  ]);
}

/**
 * Live HKCU Game Bar nexus DWORD (null = missing / non-Windows).
 * `0` = controller cannot open Game Bar (claimed); `1` = Game Bar owns Guide.
 * Documented Win11 Settings → Gaming → Game Bar → "Allow your controller to open Game Bar"
 * ([MS reference](https://learn.microsoft.com/en-us/windows/apps/develop/settings/settings-windows-11)).
 */
export async function queryGameBarNexusValue(): Promise<number | null> {
  if (process.platform !== "win32") return null;
  return queryDword(GAME_BAR_KEY, NEXUS_VALUE);
}

/** True when this process currently applied nexus suppress (restore memory set). */
export function isGameBarNexusSessionApplied(): boolean {
  return Boolean(restoreState?.applied);
}

/** True when this process currently applied Steam Guide suppress. */
export function isSteamGuideSessionApplied(): boolean {
  return Boolean(steamGuideRestore?.applied);
}

export type GameBarGuideHookStatus = {
  /** Live UseNexusForGameBarEnabled, or null if absent / non-Windows. */
  useNexus: number | null;
  /** DWORD is 0 — controller→Game Bar nexus off. */
  claimed: boolean;
  /** This session wrote/held the suppressor. */
  sessionApplied: boolean;
  platform: NodeJS.Platform;
};

/** Status snapshot for Settings → Controllers live claim readout. */
export async function getGameBarGuideHookStatus(): Promise<GameBarGuideHookStatus> {
  const useNexus = await queryGameBarNexusValue();
  return {
    useNexus,
    claimed: useNexus === 0,
    sessionApplied: isGameBarNexusSessionApplied(),
    platform: process.platform,
  };
}

/**
 * Cached steam.exe presence for Controllers conflict badge + Guide-scoped AOT.
 * Avoids tasklist spam — TTL refresh only.
 */
const STEAM_RUNNING_TTL_MS = 8_000;
let steamRunningCache: { value: boolean; at: number } | null = null;
let steamRunningInFlight: Promise<boolean> | null = null;

function tasklistHasSteam(): Promise<boolean> {
  return new Promise((resolve) => {
    if (process.platform !== "win32") {
      resolve(false);
      return;
    }
    const child = spawn(
      "tasklist.exe",
      ["/FI", "IMAGENAME eq steam.exe", "/NH"],
      { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] },
    );
    let stdout = "";
    const finish = (value: boolean) => {
      steamRunningCache = { value, at: Date.now() };
      resolve(value);
    };
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        /* ignore */
      }
      finish(steamRunningCache?.value ?? false);
    }, 900);
    child.stdout?.setEncoding("utf8");
    child.stdout?.on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.on("error", () => {
      clearTimeout(timer);
      finish(false);
    });
    child.on("close", () => {
      clearTimeout(timer);
      finish(/steam\.exe/i.test(stdout));
    });
  });
}

/**
 * Best-effort: is steam.exe running? Cached ~8s. Sync peek uses last sample.
 */
export async function querySteamRunning(
  opts?: { force?: boolean },
): Promise<boolean> {
  if (process.platform !== "win32") return false;
  const now = Date.now();
  if (
    !opts?.force &&
    steamRunningCache &&
    now - steamRunningCache.at < STEAM_RUNNING_TTL_MS
  ) {
    return steamRunningCache.value;
  }
  if (!opts?.force && steamRunningInFlight) return steamRunningInFlight;
  steamRunningInFlight = tasklistHasSteam().finally(() => {
    steamRunningInFlight = null;
  });
  return steamRunningInFlight;
}

/** Last cached Steam-running sample (false if never checked). */
export function isSteamRunningCached(): boolean {
  return Boolean(steamRunningCache?.value);
}

/**
 * Controllers conflict probes — cheap filtered tasklist (same TTL as Steam).
 * `XboxPcApp.exe` is the taskbar Xbox app that dual-drove Guide→Select until
 * fully quit (Jacob 0.2.86). Overlay/GameBar still closed by stealer dismiss.
 */
const XBOX_PC_APP_IMAGE = "XboxPcApp.exe";
const XBOX_RUNNING_TTL_MS = 8_000;
let xboxPcAppRunningCache: { value: boolean; at: number } | null = null;
let xboxPcAppRunningInFlight: Promise<boolean> | null = null;

function tasklistHasImage(imageName: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (process.platform !== "win32") {
      resolve(false);
      return;
    }
    const child = spawn(
      "tasklist.exe",
      ["/FI", `IMAGENAME eq ${imageName}`, "/NH"],
      { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] },
    );
    let stdout = "";
    const finish = (value: boolean) => resolve(value);
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        /* ignore */
      }
      finish(false);
    }, 900);
    child.stdout?.setEncoding("utf8");
    child.stdout?.on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.on("error", () => {
      clearTimeout(timer);
      finish(false);
    });
    child.on("close", () => {
      clearTimeout(timer);
      finish(stdout.toLowerCase().includes(imageName.toLowerCase()));
    });
  });
}

/** Best-effort: XboxPcApp.exe running? Cached ~8s. */
export async function queryXboxPcAppRunning(
  opts?: { force?: boolean },
): Promise<boolean> {
  if (process.platform !== "win32") return false;
  const now = Date.now();
  if (
    !opts?.force &&
    xboxPcAppRunningCache &&
    now - xboxPcAppRunningCache.at < XBOX_RUNNING_TTL_MS
  ) {
    return xboxPcAppRunningCache.value;
  }
  if (!opts?.force && xboxPcAppRunningInFlight) return xboxPcAppRunningInFlight;
  xboxPcAppRunningInFlight = tasklistHasImage(XBOX_PC_APP_IMAGE)
    .then((value) => {
      xboxPcAppRunningCache = { value, at: Date.now() };
      return value;
    })
    .finally(() => {
      xboxPcAppRunningInFlight = null;
    });
  return xboxPcAppRunningInFlight;
}

/** @deprecated Prefer {@link queryXboxPcAppRunning}. */
export async function queryXboxStealerRunning(
  opts?: { force?: boolean },
): Promise<boolean> {
  return queryXboxPcAppRunning(opts);
}

/** Last cached XboxPcApp sample (false if never checked). */
export function isXboxStealerRunningCached(): boolean {
  return Boolean(xboxPcAppRunningCache?.value);
}

export type GuideConflictsStatus = {
  steamRunning: boolean;
  steamGuideSuppressApplied: boolean;
  /** Live bUseXboxGuideButton, or null if absent / non-Windows. */
  steamGuideDword: number | null;
  /** XboxPcApp.exe running (taskbar Xbox app). */
  xboxPcAppRunning: boolean;
  /** Alias of xboxPcAppRunning for older Controllers tips. */
  xboxStealerRunning: boolean;
  platform: NodeJS.Platform;
};

/**
 * Controllers conflict readout — steam.exe + XboxPcApp.exe (TTL-cached).
 */
export async function getGuideConflictsStatus(): Promise<GuideConflictsStatus> {
  const [steamRunning, steamGuideDword, xboxPcAppRunning] = await Promise.all([
    querySteamRunning(),
    process.platform === "win32"
      ? queryDword(STEAM_KEY, STEAM_GUIDE_VALUE)
      : Promise.resolve(null),
    queryXboxPcAppRunning(),
  ]);
  return {
    steamRunning,
    steamGuideSuppressApplied: isSteamGuideSessionApplied(),
    steamGuideDword,
    xboxPcAppRunning,
    xboxStealerRunning: xboxPcAppRunning,
    platform: process.platform,
  };
}

/** Combined Game Bar close + Steam BPM minimize C# (shared by worker + oneshot). */
const STEALER_CSHARP = `
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class VexisStealers {
  public delegate bool EnumProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc lpEnumFunc, IntPtr lParam);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr hWnd, uint Msg, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern int GetWindowText(IntPtr hWnd, StringBuilder lp, int max);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT r);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool AllowSetForegroundWindow(int dwProcessId);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  const uint WM_CLOSE = 0x0010;
  const int SW_SHOWMINNOACTIVE = 7;
  const int SW_HIDE = 0;
  const int SW_RESTORE = 9;
  const int ASFW_ANY = -1;
  static bool LooksLikeGuideSteal(string title, int w, int h) {
    var t = title ?? "";
    if (t.IndexOf("Big Picture", StringComparison.OrdinalIgnoreCase) >= 0) return true;
    if (t.IndexOf("Steam Overlay", StringComparison.OrdinalIgnoreCase) >= 0) return true;
    if (t.IndexOf("Steam Big Picture", StringComparison.OrdinalIgnoreCase) >= 0) return true;
    // Guide-focuses-Steam often restores a modest main client (not BPM chrome).
    if (w >= 320 && h >= 240) return true;
    if (t.IndexOf("Steam", StringComparison.OrdinalIgnoreCase) >= 0 && w >= 200 && h >= 160)
      return true;
    return false;
  }
  static bool IsSteamProcess(string pn) {
    return string.Equals(pn, "steam", StringComparison.OrdinalIgnoreCase)
        || string.Equals(pn, "steamwebhelper", StringComparison.OrdinalIgnoreCase);
  }
  static bool IsGameBarProcess(string pn) {
    return string.Equals(pn, "GameBar", StringComparison.OrdinalIgnoreCase)
        || string.Equals(pn, "XboxGameBar", StringComparison.OrdinalIgnoreCase)
        || string.Equals(pn, "XboxGamingOverlay", StringComparison.OrdinalIgnoreCase)
        || string.Equals(pn, "GameBarFTServer", StringComparison.OrdinalIgnoreCase)
        // Xbox PC app (taskbar) dual-drives pad after Guide — Jacob 0.2.86.
        || string.Equals(pn, "XboxApp", StringComparison.OrdinalIgnoreCase)
        || string.Equals(pn, "XboxPcApp", StringComparison.OrdinalIgnoreCase)
        || string.Equals(pn, "XboxPcAppFT", StringComparison.OrdinalIgnoreCase)
        || string.Equals(pn, "XboxAppX", StringComparison.OrdinalIgnoreCase);
  }
  static void MinimizeSteamHwnd(IntPtr h, string title, bool forceHide) {
    // Never Kill / WM_CLOSE Steam — only demote Z-order (Jacob: don't kill Steam).
    ShowWindow(h, SW_SHOWMINNOACTIVE);
    var t = title ?? "";
    bool bpm =
      t.IndexOf("Big Picture", StringComparison.OrdinalIgnoreCase) >= 0
      || t.IndexOf("Steam Overlay", StringComparison.OrdinalIgnoreCase) >= 0;
    // FG Steam Store / main client: hide so it cannot keep pad after Guide.
    // Tray / friends list still only minimized.
    if (bpm || forceHide) ShowWindow(h, SW_HIDE);
  }
  public static void CloseGameBar() {
    // StartMenuExperienceHost / SearchHost: when Game Bar nexus is off, Xbox
    // Guide often opens Win11 Start (esp. dual-monitor) and the pad drives
    // Start instead of shell System / Guide (Jacob 0.2.69 dogfood).
    // XboxApp / XboxPcApp: taskbar Xbox app kept Guide→Select pad dead until
    // fully quit (Jacob 0.2.86) — WM_CLOSE visible windows like Game Bar.
    string[] names = new string[] {
      "GameBar", "XboxGameBar", "XboxGamingOverlay", "GameBarFTServer",
      "XboxApp", "XboxPcApp", "XboxPcAppFT", "XboxAppX",
      "StartMenuExperienceHost", "SearchHost", "ShellExperienceHost"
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
  public static void MinimizeSteam(long refocusHwnd, bool noShow) {
    IntPtr fg = GetForegroundWindow();
    // Pass 1: any visible/iconic Steam HWND, or FG Steam — not only BPM-sized.
    // Dogfood 0.2.84: Guide still taskbar-activates Steam after bUseXboxGuideButton=0;
    // title/size heuristics alone missed the focused main client.
    EnumWindows((h, _) => {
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
        bool visible = IsWindowVisible(h);
        bool steal = LooksLikeGuideSteal(title, w, ht);
        if (!steal && h == fg) steal = true;
        // Guide-focuses-Steam: activate any visible Steam top-level (tray flash).
        if (!steal && visible) steal = true;
        if (!steal) return true;
        MinimizeSteamHwnd(h, title, h == fg);
      } catch { }
      return true;
    }, IntPtr.Zero);
    // Pass 2: if FG is still Steam/Game Bar after pass 1, minimize that HWND.
    fg = GetForegroundWindow();
    if (fg != IntPtr.Zero) {
      uint fgPid; GetWindowThreadProcessId(fg, out fgPid);
      try {
        var fp = System.Diagnostics.Process.GetProcessById((int)fgPid);
        var fpn = fp.ProcessName ?? "";
        if (IsSteamProcess(fpn)) {
          var sb = new StringBuilder(512);
          GetWindowText(fg, sb, sb.Capacity);
          MinimizeSteamHwnd(fg, sb.ToString(), true);
        } else if (IsGameBarProcess(fpn)) {
          PostMessage(fg, WM_CLOSE, IntPtr.Zero, IntPtr.Zero);
        }
      } catch { }
    }
    if (refocusHwnd != 0) {
      IntPtr overlay = new IntPtr(refocusHwnd);
      AllowSetForegroundWindow(ASFW_ANY);
      // Shell Guide soft-hold: never SW_RESTORE — that exits Chromium exclusive
      // fullscreen into a windowed frame (taskbar flash). Overlay/in-game may restore.
      if (!noShow && IsIconic(overlay)) ShowWindow(overlay, SW_RESTORE);
      BringWindowToTop(overlay);
      SetForegroundWindow(overlay);
    }
    // Pass 3: Steam Store can re-assert FG after minimize+refocus (0.2.87).
    fg = GetForegroundWindow();
    if (fg != IntPtr.Zero) {
      uint p3; GetWindowThreadProcessId(fg, out p3);
      try {
        var p = System.Diagnostics.Process.GetProcessById((int)p3);
        var pn = p.ProcessName ?? "";
        if (IsSteamProcess(pn)) {
          MinimizeSteamHwnd(fg, "", true);
          if (refocusHwnd != 0) {
            IntPtr overlay = new IntPtr(refocusHwnd);
            AllowSetForegroundWindow(ASFW_ANY);
            if (!noShow && IsIconic(overlay)) ShowWindow(overlay, SW_RESTORE);
            BringWindowToTop(overlay);
            SetForegroundWindow(overlay);
          }
        }
      } catch { }
    }
  }
  public static void Dismiss(long refocusHwnd) {
    DismissEx(refocusHwnd, false);
  }
  public static void DismissEx(long refocusHwnd, bool noShow) {
    CloseGameBar();
    MinimizeSteam(refocusHwnd, noShow);
  }
}
`;

function stealerWorkerScript(): string {
  return `
$ErrorActionPreference = 'SilentlyContinue'
Add-Type @"
${STEALER_CSHARP}
"@
[Console]::Out.WriteLine('READY')
[Console]::Out.Flush()
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  $line = $line.Trim()
  if ($line -eq 'QUIT') { break }
  if ($line.StartsWith('DISMISS')) {
    $hwnd = 0L
    $noShow = $false
    $parts = $line.Split(' ', [System.StringSplitOptions]::RemoveEmptyEntries)
    if ($parts.Length -gt 1) { [void][long]::TryParse($parts[1], [ref]$hwnd) }
    if ($parts -contains 'NOSHOW') { $noShow = $true }
    [VexisStealers]::DismissEx($hwnd, $noShow)
  }
}
`;
}

function clearStealerWorker(): void {
  stealerWorkerReady = false;
  const child = stealerWorker;
  stealerWorker = null;
  if (!child) return;
  try {
    child.stdin?.write("QUIT\n");
  } catch {
    /* ignore */
  }
  try {
    child.kill();
  } catch {
    /* ignore */
  }
}

/**
 * Start (or reuse) the warm stealer dismiss worker so first Guide does not
 * pay cold PowerShell Add-Type. Safe to call repeatedly; no-op off Windows.
 */
export function prewarmOsGuideStealers(): void {
  if (process.platform !== "win32") return;
  if (stealerWorker && !stealerWorker.killed) return;
  clearStealerWorker();
  try {
    const child = spawn(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-Command",
        stealerWorkerScript(),
      ],
      {
        windowsHide: true,
        stdio: ["pipe", "pipe", "ignore"],
      },
    );
    stealerWorker = child;
    stealerWorkerReady = false;
    let buf = "";
    child.stdout?.setEncoding("utf8");
    child.stdout?.on("data", (chunk: string) => {
      buf += chunk;
      if (buf.includes("READY")) stealerWorkerReady = true;
    });
    child.on("exit", () => {
      if (stealerWorker === child) {
        stealerWorker = null;
        stealerWorkerReady = false;
      }
    });
    child.on("error", () => {
      if (stealerWorker === child) {
        stealerWorker = null;
        stealerWorkerReady = false;
      }
    });
  } catch {
    stealerWorker = null;
    stealerWorkerReady = false;
  }
}

/** Tear down the warm stealer worker (session exit / tests). */
export function stopOsGuideStealersWorker(): void {
  clearStealerWorker();
}

function dismissViaWarmWorker(
  refocusHwnd: string | null,
  opts?: { noShow?: boolean },
): boolean {
  if (!stealerWorker || stealerWorker.killed || !stealerWorkerReady) {
    return false;
  }
  const hwnd =
    refocusHwnd && /^\d+$/.test(refocusHwnd) ? refocusHwnd : "0";
  const suffix = opts?.noShow ? " NOSHOW" : "";
  try {
    stealerWorker.stdin?.write(`DISMISS ${hwnd}${suffix}\n`);
    return true;
  } catch {
    clearStealerWorker();
    return false;
  }
}

function dismissStealersOneShot(
  refocusHwnd: string | null,
  opts?: { noShow?: boolean },
): void {
  if (process.platform !== "win32") return;
  const hwnd =
    refocusHwnd && /^\d+$/.test(refocusHwnd) ? refocusHwnd : "0";
  const noShow = Boolean(opts?.noShow);
  const script = `
$ErrorActionPreference = 'SilentlyContinue'
Add-Type @"
${STEALER_CSHARP}
"@
[VexisStealers]::DismissEx([int64](${hwnd}), $${noShow})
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
 * Best-effort: close Game Bar / Xbox Gaming Overlay windows that stole focus
 * after a Guide press. Does not uninstall packages — only posts WM_CLOSE.
 */
export function dismissGameBarWindows(): void {
  // Prefer warm combined pass; fall back keeps Game Bar-only oneshot semantics.
  if (dismissViaWarmWorker(null)) return;
  dismissStealersOneShot(null);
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
  /** Skip Win32 SW_RESTORE on refocus HWND (shell exclusive fullscreen hold). */
  noShow?: boolean;
}): void {
  const refocus = opts?.refocusHwnd ?? null;
  const noShow = Boolean(opts?.noShow);
  if (dismissViaWarmWorker(refocus, { noShow })) return;
  dismissStealersOneShot(refocus, { noShow });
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
   * Refocus HWND after dismiss (decimal string) or live provider.
   * In-game: Vexis Guide overlay. Shell: main window (never a hidden overlay —
   * that flashes the taskbar and kills pad on Guide-from-Home).
   * Prefer a provider so later burst passes still refocus after the target
   * HWND appears (first Guide used to capture `null` → Steam flash).
   */
  overlayHwnd?: string | null | (() => string | null);
  delaysMs?: readonly number[];
  /**
   * Skip Win32 SW_RESTORE when refocusing (shell Guide soft-hold).
   * Overlay / in-game keep default restore for iconic HWNDs.
   */
  noShow?: boolean;
};

/**
 * Coalesce overlapping Guide-edge bursts. A 12-tick × 2 PowerShell storm per
 * fightGuideStealers call (open + onShown + XInput) froze N64 cores.
 */
const STEALER_BURST_COALESCE_MS = 700;
/** Front-load early hits — first Steam paint is sub-frame if worker is warm. */
const DEFAULT_STEALER_BURST_MS = [0, 16, 48, 120, 320, 900] as const;
/** Steam Store often paints after the short burst — extend when steam.exe is up. */
const STEAM_STEALER_BURST_MS = [
  0, 16, 48, 100, 200, 400, 800, 1400, 2200,
] as const;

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
  opts?: Pick<DismissStealersOptions, "overlayHwnd" | "noShow">,
): void {
  const hwnd = resolveOverlayHwnd(opts?.overlayHwnd);
  const noShow = Boolean(opts?.noShow);
  // Single warm-worker pass (Game Bar + Steam). Avoid dual cold PS spawns.
  if (dismissViaWarmWorker(hwnd, { noShow })) return;
  // Ensure worker is warming for the next tick even if this oneshot is cold.
  prewarmOsGuideStealers();
  dismissStealersOneShot(hwnd, { noShow });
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
  const delays =
    opts?.delaysMs ??
    (isSteamRunningCached() ? STEAM_STEALER_BURST_MS : DEFAULT_STEALER_BURST_MS);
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
  steamRunningCache = null;
  steamRunningInFlight = null;
  xboxPcAppRunningCache = null;
  xboxPcAppRunningInFlight = null;
  clearStealerWorker();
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
