/**
 * Windows Task Manager cosmetic process titles (RGU-341).
 *
 * Main stays the product name (see WINDOWS_MAIN_PROCESS_TITLE) via existing
 * `app.setName` + FileDescription. Helper metrics map to GPU / Renderer /
 * Utility. Never call `app.setName` with helper labels — that would retarget
 * `%APPDATA%` / userData. Windows-only;
 * other platforms no-op. Best-effort ProcessNameInformation; silent on failure.
 *
 * Pure mapping stays free of `electron` so unit tests run without the native
 * package installed in this environment.
 */

import { spawn } from "node:child_process";

/** Product title for the browser/main process (must match `app.setName`). */
export const WINDOWS_MAIN_PROCESS_TITLE = "Vexis"; // pragma: allowlist secret

export type WindowsProcessMetricType =
  | "Browser"
  | "GPU"
  | "Tab"
  | "Utility"
  | string;

/**
 * Map Electron `app.getAppMetrics()[].type` → Task Manager display title.
 * Returns null for types we leave alone (Pepper, Zygote, Unknown, …).
 */
export function titleForMetricType(
  type: WindowsProcessMetricType,
): string | null {
  switch (type) {
    case "Browser":
      return WINDOWS_MAIN_PROCESS_TITLE;
    case "GPU":
      return "GPU";
    case "Tab":
      return "Renderer";
    case "Utility":
      return "Utility";
    default:
      return null;
  }
}

export type ProcessTitlePair = { pid: number; title: string };

/** Build pid→title pairs from Electron app metrics (pure; testable). */
export function processTitlePairsFromMetrics(
  metrics: ReadonlyArray<{ pid: number; type: string }>,
): ProcessTitlePair[] {
  const out: ProcessTitlePair[] = [];
  for (const m of metrics) {
    const title = titleForMetricType(m.type);
    if (!title || !Number.isFinite(m.pid) || m.pid <= 0) continue;
    out.push({ pid: m.pid, title });
  }
  return out;
}

function psSingleQuote(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

/**
 * Best-effort Win32 ProcessNameInformation for Task Manager Processes names.
 * Fire-and-forget; never throws into app startup.
 */
function applyProcessNameInformation(pairs: ProcessTitlePair[]): void {
  if (pairs.length === 0) return;

  const rows = pairs
    .map((p) => `[pscustomobject]@{Pid=${p.pid};Title=${psSingleQuote(p.title)}}`)
    .join(",");

  // ProcessNameInformation (class 6) is what Chromium used so Win10+ Task Manager
  // can show GPU/Renderer/Utility instead of repeating the exe FileDescription.
  const script = [
    "$ErrorActionPreference='SilentlyContinue'",
    'Add-Type -TypeDefinition @"',
    "using System;",
    "using System.Runtime.InteropServices;",
    "using System.Text;",
    "public static class WinProcTitle {", // pragma: allowlist secret
    "  [DllImport(\"kernel32.dll\", SetLastError=true)]",
    "  static extern IntPtr OpenProcess(uint a, bool i, int pid);",
    "  [DllImport(\"kernel32.dll\")] static extern IntPtr GetCurrentProcess();",
    "  [DllImport(\"kernel32.dll\", SetLastError=true)] static extern bool CloseHandle(IntPtr h);",
    "  [DllImport(\"kernel32.dll\", SetLastError=true)]",
    "  static extern bool SetProcessInformation(IntPtr h, int c, IntPtr p, uint n);",
    "  const int ProcessNameInformation = 6;",
    "  const uint ACCESS = 0x2000 | 0x1000;",
    "  public static void Set(int pid, string name) {",
    "    bool self = pid == System.Diagnostics.Process.GetCurrentProcess().Id;",
    "    IntPtr h = self ? GetCurrentProcess() : OpenProcess(ACCESS, false, pid);",
    "    if (h == IntPtr.Zero) return;",
    "    byte[] bytes = Encoding.Unicode.GetBytes(name + \"\\0\");",
    "    int hdr = IntPtr.Size == 8 ? 16 : 8;",
    "    IntPtr mem = Marshal.AllocHGlobal(hdr + bytes.Length);",
    "    try {",
    "      ushort len = (ushort)(bytes.Length - 2);",
    "      ushort max = (ushort)bytes.Length;",
    "      Marshal.WriteInt16(mem, 0, (short)len);",
    "      Marshal.WriteInt16(mem, 2, (short)max);",
    "      IntPtr buf = IntPtr.Add(mem, hdr);",
    "      if (IntPtr.Size == 8) { Marshal.WriteInt32(mem, 4, 0); Marshal.WriteIntPtr(mem, 8, buf); }",
    "      else { Marshal.WriteIntPtr(mem, 4, buf); }",
    "      Marshal.Copy(bytes, 0, buf, bytes.Length);",
    "      SetProcessInformation(h, ProcessNameInformation, mem, (uint)(hdr + bytes.Length));",
    "    } finally { Marshal.FreeHGlobal(mem); if (!self) CloseHandle(h); }",
    "  }",
    "}",
    '"@',
    `$pairs=@(${rows})`,
    "foreach($p in $pairs){ try { [WinProcTitle]::Set([int]$p.Pid,[string]$p.Title) } catch {} }",
  ].join("\n");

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
    child.unref?.();
  } catch {
    /* cosmetic only */
  }
}

export type WindowsProcessNamesApp = {
  isReady: () => boolean;
  whenReady: () => Promise<unknown>;
  getAppMetrics: () => ReadonlyArray<{ pid: number; type: string }>;
};

let scheduled = false;

/**
 * Apply Windows Task Manager cosmetic titles. Safe: never changes `app.setName`
 * or userData. Schedules a delayed refresh for late GPU/Utility spawn.
 */
export function applyWindowsProcessNames(
  electronApp?: WindowsProcessNamesApp,
): void {
  if (process.platform !== "win32") return;

  try {
    process.title = WINDOWS_MAIN_PROCESS_TITLE;
  } catch {
    /* ignore */
  }

  if (!electronApp) return;

  const run = () => {
    try {
      if (!electronApp.isReady()) return;
      applyProcessNameInformation(
        processTitlePairsFromMetrics(electronApp.getAppMetrics()),
      );
    } catch {
      /* ignore */
    }
  };

  const schedule = () => {
    run();
    setTimeout(run, 1200);
    setTimeout(run, 3500);
  };

  if (scheduled) {
    run();
    return;
  }

  if (electronApp.isReady()) {
    scheduled = true;
    schedule();
    return;
  }

  void electronApp.whenReady().then(() => {
    if (scheduled) return;
    scheduled = true;
    schedule();
  });
}

/** Test-only: reset schedule latch between cases. */
export function _resetWindowsProcessNamesScheduleForTests(): void {
  scheduled = false;
}
