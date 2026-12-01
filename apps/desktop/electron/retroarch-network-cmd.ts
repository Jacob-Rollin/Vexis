/**
 * RetroArch Network Control Interface helpers (UDP).
 *
 * Used so the Vexis Guide overlay can PAUSE the core while open and UNPAUSE
 * on resume — the practical stand-in for Steam's in-process XInput hook
 * (Electron cannot detour RetroArch's pad reads).
 *
 * Commands: https://docs.libretro.com/development/retroarch/network-control-interface/
 */

import dgram from "node:dgram";

/** Default RetroArch network_cmd port — mirrored in seamless session cfg. */
export const VEXIS_RA_CMD_PORT = 55355;

export type RetroArchRunState = "PLAYING" | "PAUSED" | "CONTENTLESS" | "UNKNOWN";

/** True when we paused RA for the Guide overlay (don't unpause a user pause). */
let pausedByOverlay = false;

/**
 * Send a UDP command to localhost RetroArch.
 * Returns the response string when the command replies; null on timeout/error.
 */
export function sendRetroArchCommand(
  command: string,
  opts?: { port?: number; host?: string; timeoutMs?: number },
): Promise<string | null> {
  const port = opts?.port ?? VEXIS_RA_CMD_PORT;
  const host = opts?.host ?? "127.0.0.1";
  const timeoutMs = opts?.timeoutMs ?? 350;
  const payload = Buffer.from(command, "utf8");

  return new Promise((resolve) => {
    let settled = false;
    const socket = dgram.createSocket("udp4");
    const finish = (value: string | null) => {
      if (settled) return;
      settled = true;
      try {
        socket.close();
      } catch {
        /* ignore */
      }
      resolve(value);
    };

    const timer = setTimeout(() => finish(null), timeoutMs);

    socket.on("error", () => {
      clearTimeout(timer);
      finish(null);
    });

    socket.on("message", (msg) => {
      clearTimeout(timer);
      finish(msg.toString("utf8").trim());
    });

    try {
      socket.send(payload, port, host, (err) => {
        if (err) {
          clearTimeout(timer);
          finish(null);
        }
        // Action commands (PAUSE_TOGGLE) often send no reply — resolve null after timeout.
      });
    } catch {
      clearTimeout(timer);
      finish(null);
    }
  });
}

/** Parse GET_STATUS reply → coarse run state. */
export function parseRetroArchStatus(reply: string | null): RetroArchRunState {
  if (!reply) return "UNKNOWN";
  const upper = reply.toUpperCase();
  if (upper.includes("CONTENTLESS")) return "CONTENTLESS";
  if (upper.includes("PAUSED")) return "PAUSED";
  if (upper.includes("PLAYING")) return "PLAYING";
  return "UNKNOWN";
}

export async function getRetroArchStatus(
  opts?: { port?: number },
): Promise<RetroArchRunState> {
  const reply = await sendRetroArchCommand("GET_STATUS", {
    port: opts?.port,
    timeoutMs: 400,
  });
  return parseRetroArchStatus(reply);
}

/**
 * Pause RetroArch for the Guide overlay.
 *
 * Always claims overlay pause ownership while the Guide UI is up so Resume
 * unpauses — even if RA was already PAUSED (e.g. Quick Menu side-effect from
 * a residual bind, or a prior user pause). Steam-like: dismiss Guide → play.
 * Menu dual-open is prevented by unbinding menu_toggle in session appendconfig.
 */
export async function pauseRetroArchForOverlay(): Promise<boolean> {
  const status = await getRetroArchStatus();
  if (status === "CONTENTLESS") {
    pausedByOverlay = false;
    return false;
  }
  if (status === "PLAYING" || status === "UNKNOWN") {
    await sendRetroArchCommand("PAUSE_TOGGLE");
    const after = await getRetroArchStatus();
    if (after !== "PAUSED" && status !== "UNKNOWN") {
      // Retry once — first packet can race session boot.
      await sendRetroArchCommand("PAUSE_TOGGLE");
    }
  }
  // Already PAUSED: still claim ownership so hide() will unpause.
  pausedByOverlay = true;
  return true;
}

/** Unpause only if the overlay claimed pause ownership. */
export async function resumeRetroArchAfterOverlay(): Promise<void> {
  if (!pausedByOverlay) return;
  const status = await getRetroArchStatus();
  if (status === "PAUSED" || status === "UNKNOWN") {
    await sendRetroArchCommand("PAUSE_TOGGLE");
  }
  pausedByOverlay = false;
}

/** Test/reset helper. */
export function resetOverlayPauseState(): void {
  pausedByOverlay = false;
}

export function wasPausedByOverlay(): boolean {
  return pausedByOverlay;
}
