/**
 * Hard-kill helpers for the active emulator process tree.
 * Soft close (NCI / SIGTERM alone) is not enough for detached RetroArch —
 * survivors leave sticky Now Playing + a dead shell pad.
 *
 * Pure Node (no Electron) so unit tests can import freely.
 */

import { spawn, type ChildProcess } from "node:child_process";

/** True when the OS still has a live process for `pid` (signal 0 probe). */
export function isPidAlive(pid: number): boolean {
  if (!Number.isFinite(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export function runTaskkill(args: string[], timeoutMs = 4000): Promise<number> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (code: number) => {
      if (settled) return;
      settled = true;
      resolve(code);
    };
    try {
      const killer = spawn("taskkill", args, {
        stdio: "ignore",
        windowsHide: true,
        shell: false,
      });
      killer.once("exit", (code) => finish(code ?? 1));
      killer.once("error", () => finish(1));
      setTimeout(() => finish(1), timeoutMs);
    } catch {
      finish(1);
    }
  });
}

export async function waitUntilPidDead(
  pid: number,
  timeoutMs: number,
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!isPidAlive(pid)) return true;
    await new Promise((r) => setTimeout(r, 80));
  }
  return !isPidAlive(pid);
}

export type KillTarget = {
  pid: number;
  child: ChildProcess;
  /** Basename e.g. retroarch.exe — taskkill /IM escalation. */
  exeName: string;
};

/** Image names always nuked on Close/Quit (Windows taskkill /IM). */
export const RETROARCH_KILL_IMAGES = [
  "retroarch.exe",
  "retroarch_debug.exe",
] as const;

/**
 * Unconditional image-name kill — used when PID tracking was lost but RA
 * is still in the taskbar (sticky Now Playing / dead shell pad).
 */
export async function forceKillRetroArchByImage(): Promise<void> {
  if (process.platform === "win32") {
    for (const image of RETROARCH_KILL_IMAGES) {
      await runTaskkill(["/IM", image, "/T", "/F"]);
    }
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const killer = spawn("killall", ["-9", "retroarch"], {
        stdio: "ignore",
        shell: false,
      });
      killer.once("exit", () => resolve());
      killer.once("error", () => resolve());
      setTimeout(() => resolve(), 2000);
    } catch {
      resolve();
    }
  });
}

/**
 * Hard-kill the emulator process tree.
 * Windows: taskkill /T /F by PID, then ALWAYS /IM retroarch.exe (and exe name).
 * Never skip image-name kill just because the tracked PID already looks dead —
 * survivors after detach / false exit leave RA in the taskbar.
 * Unix: SIGKILL the process group (detached spawn) + killall retroarch.
 */
export async function forceKillEmulatorTree(target: KillTarget): Promise<void> {
  const { pid, child, exeName } = target;

  if (process.platform === "win32") {
    if (Number.isFinite(pid) && pid > 0) {
      await runTaskkill(["/PID", String(pid), "/T", "/F"]);
    }
    // Always escalate by image — even when PID probe already says dead.
    if (exeName && !/^retroarch(\_debug)?\.exe$/i.test(exeName)) {
      await runTaskkill(["/IM", exeName, "/T", "/F"]);
    }
    await forceKillRetroArchByImage();
    if (Number.isFinite(pid) && pid > 0) {
      await waitUntilPidDead(pid, 2500);
      if (isPidAlive(pid)) {
        try {
          child.kill();
        } catch {
          /* ignore */
        }
        await waitUntilPidDead(pid, 800);
      }
    }
    return;
  }

  try {
    process.kill(-pid, "SIGKILL");
  } catch {
    try {
      process.kill(pid, "SIGKILL");
    } catch {
      try {
        child.kill("SIGKILL");
      } catch {
        /* ignore */
      }
    }
  }
  await forceKillRetroArchByImage();
  await waitUntilPidDead(pid, 2000);
}
