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

/**
 * Hard-kill the emulator process tree.
 * Windows: taskkill /T /F by PID, then /IM by exe name.
 * Unix: SIGKILL the process group (detached spawn).
 */
export async function forceKillEmulatorTree(target: KillTarget): Promise<void> {
  const { pid, child, exeName } = target;

  if (process.platform === "win32") {
    await runTaskkill(["/PID", String(pid), "/T", "/F"]);
    if (isPidAlive(pid) && exeName) {
      await runTaskkill(["/IM", exeName, "/T", "/F"]);
    }
    if (isPidAlive(pid) && !/^retroarch\.exe$/i.test(exeName)) {
      await runTaskkill(["/IM", "retroarch.exe", "/T", "/F"]);
    }
    await waitUntilPidDead(pid, 2500);
    if (isPidAlive(pid)) {
      try {
        child.kill();
      } catch {
        /* ignore */
      }
      await waitUntilPidDead(pid, 800);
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
  await waitUntilPidDead(pid, 2000);
}
