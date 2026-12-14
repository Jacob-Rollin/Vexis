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
 * True when Guide opened under netplay and we toggled NETPLAY_GAME_WATCH so
 * local pad stops driving the session (non-pause isolation). Resume toggles
 * back once — unless Pass controller clears the latch first (it owns F9).
 */
let spectatingByOverlay = false;

/**
 * Serialize pause/resume so open (main + onShown) cannot double-toggle
 * PLAYING→PAUSED→PLAYING and leave Resume stuck paused.
 */
let pauseGate: Promise<void> = Promise.resolve();

function enqueuePauseWork<T>(fn: () => Promise<T>): Promise<T> {
  const run = pauseGate.then(fn, fn);
  pauseGate = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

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
 * Best-effort: close Quick Menu if a residual bind / Steam race opened it.
 *
 * NCI has no "is menu alive" probe — only MENU_TOGGLE. Session appendconfig
 * sets `menu_driver=null` + `menu_enable=false`, so a toggle while the menu
 * is already closed is a no-op (will not open). Fire only while we own the
 * overlay pause latch — never mid-game.
 */
export async function closeRetroArchMenuIfOpen(): Promise<void> {
  if (!pausedByOverlay) return;
  await sendRetroArchCommand("MENU_TOGGLE");
}

/**
 * Drive RetroArch toward PLAYING with status-gated PAUSE_TOGGLE retries.
 * Used after closing any residual menu on Guide Resume.
 *
 * Never blindly toggle on UNKNOWN every attempt — 5+1 toggles from PAUSED
 * with UNKNOWN replies ends PAUSED again (Guide close stuck until re-toggle).
 */
export async function ensureRetroArchPlaying(
  opts?: { attempts?: number },
): Promise<RetroArchRunState> {
  const attempts = opts?.attempts ?? 5;
  let status = await getRetroArchStatus();
  if (status === "CONTENTLESS") return status;
  let unknownToggles = 0;
  for (let i = 0; i < attempts; i++) {
    if (status === "PLAYING") return status;
    if (status === "PAUSED") {
      await sendRetroArchCommand("PAUSE_TOGGLE");
      await new Promise((r) => setTimeout(r, 40));
      status = await getRetroArchStatus();
      continue;
    }
    // UNKNOWN: re-probe once, then at most one speculative toggle.
    await new Promise((r) => setTimeout(r, 60));
    status = await getRetroArchStatus();
    if (status === "PLAYING") return status;
    if (status === "PAUSED") {
      await sendRetroArchCommand("PAUSE_TOGGLE");
      await new Promise((r) => setTimeout(r, 40));
      status = await getRetroArchStatus();
      continue;
    }
    if (unknownToggles < 1) {
      unknownToggles += 1;
      await sendRetroArchCommand("PAUSE_TOGGLE");
      await new Promise((r) => setTimeout(r, 40));
      status = await getRetroArchStatus();
    }
  }
  // Last resort only when we still know we are paused.
  if (status === "PAUSED") {
    await sendRetroArchCommand("PAUSE_TOGGLE");
    await new Promise((r) => setTimeout(r, 40));
    status = await getRetroArchStatus();
  }
  return status;
}

/**
 * Pause RetroArch for the Guide overlay.
 *
 * Claims overlay pause ownership only when GET_STATUS is PAUSED (or UNKNOWN
 * after a toggle — status flakes under load/netplay). Never latch while
 * confirmed PLAYING — that left XInput dual-driving Guide + game until the
 * pause-hold watchdog healed it. Already-PAUSED sessions still claim so
 * Resume unpauses (Steam-like). Menu dual-open prevented by menu_driver=null.
 */
async function driveRetroArchTowardPaused(
  attempts = 3,
): Promise<RetroArchRunState> {
  let status = await getRetroArchStatus();
  if (status === "CONTENTLESS") return status;
  for (let i = 0; i < attempts; i++) {
    if (status === "PAUSED") return status;
    await sendRetroArchCommand("PAUSE_TOGGLE");
    await new Promise((r) => setTimeout(r, 45));
    status = await getRetroArchStatus();
  }
  return status;
}

export type OverlayIsolateOpts = {
  /** Host Co-Op / netplay — use spectate, not PAUSE_TOGGLE. */
  netplay?: boolean;
};

/**
 * Isolate RetroArch from Guide pad dual-drive.
 *
 * Solo: NCI pause (Steam-like freeze).
 * Netplay: NETPLAY_GAME_WATCH once (local pad stops; party keeps running).
 * Do not enable netplay_allow_pausing — Jacob prefers non-pause under Co-Op.
 */
export async function pauseRetroArchForOverlay(
  opts?: OverlayIsolateOpts,
): Promise<boolean> {
  return enqueuePauseWork(async () => {
    if (opts?.netplay) {
      // Already isolated this Guide open — hold-watchdog no-ops (never re-toggle).
      if (spectatingByOverlay) return true;
      await sendRetroArchCommand("NETPLAY_GAME_WATCH");
      spectatingByOverlay = true;
      // Do not claim pausedByOverlay — Resume must not PAUSE_TOGGLE netplay.
      return true;
    }

    // Solo / non-netplay — pause path.
    // Already owning the latch (e.g. onShown after openInGameGuide) — heal if
    // NCI bounced back to PLAYING.
    if (pausedByOverlay) {
      const status = await getRetroArchStatus();
      if (status === "PAUSED") return true;
      if (status === "CONTENTLESS") {
        pausedByOverlay = false;
        return false;
      }
      const after = await driveRetroArchTowardPaused(
        status === "PLAYING" ? 4 : 3,
      );
      if (after === "PAUSED" || after === "UNKNOWN") return true;
      // Still PLAYING — keep latch so hold-watchdog keeps trying.
      return false;
    }
    const status = await getRetroArchStatus();
    if (status === "CONTENTLESS") {
      pausedByOverlay = false;
      return false;
    }
    // Already PAUSED: claim ownership so hide() will unpause.
    // Do NOT MENU_TOGGLE here — with a live menu driver that would *open*
    // Quick Menu under the overlay. Session cfg uses menu_driver=null;
    // Resume closes any residual menu before unpausing.
    if (status === "PAUSED") {
      pausedByOverlay = true;
      return true;
    }
    if (status === "PLAYING" || status === "UNKNOWN") {
      const after = await driveRetroArchTowardPaused(
        status === "PLAYING" ? 4 : 3,
      );
      if (after === "PAUSED" || after === "UNKNOWN") {
        pausedByOverlay = true;
        return true;
      }
      // Confirmed still PLAYING — no latch; Guide pause-hold watchdog retries.
      pausedByOverlay = false;
      return false;
    }
    pausedByOverlay = false;
    return false;
  });
}

/**
 * Restore after Guide close: leave spectate if we entered it for Guide, then
 * unpause when we own the solo pause latch.
 */
export async function resumeRetroArchAfterOverlay(): Promise<void> {
  return enqueuePauseWork(async () => {
    if (spectatingByOverlay) {
      await sendRetroArchCommand("NETPLAY_GAME_WATCH");
      spectatingByOverlay = false;
    }

    const owned = pausedByOverlay;
    if (!owned) {
      const status = await getRetroArchStatus();
      if (status !== "PAUSED") return;
    }
    // Close residual Quick Menu BEFORE unpausing — otherwise PAUSE_TOGGLE can
    // leave the menu alive (classic "Resume opens RA Quick Menu").
    if (owned) await closeRetroArchMenuIfOpen();
    await ensureRetroArchPlaying({ attempts: 5 });
    const after = await getRetroArchStatus();
    if (after === "PAUSED") {
      await sendRetroArchCommand("PAUSE_TOGGLE");
      await new Promise((r) => setTimeout(r, 40));
    }
    pausedByOverlay = false;
  });
}

/**
 * Pass controller owns the next game-watch toggle (F9). Clear our latch so
 * Guide close does not send a second NETPLAY_GAME_WATCH.
 */
export function clearOverlaySpectateLatch(): void {
  spectatingByOverlay = false;
}

/** Test/reset helper. */
export function resetOverlayPauseState(): void {
  pausedByOverlay = false;
  spectatingByOverlay = false;
}

export function wasPausedByOverlay(): boolean {
  return pausedByOverlay;
}

export function wasSpectatingByOverlay(): boolean {
  return spectatingByOverlay;
}

export type SaveLoadStateResult = {
  ok: boolean;
  message: string;
  slot: number;
  reply: string | null;
};

/**
 * Older RetroArch builds lack SAVE_STATE_SLOT. Home the slot index with
 * STATE_SLOT_MINUS/PLUS (floor at auto/-1), then SAVE_STATE / LOAD_STATE.
 * Disk probe remains the source of truth for Save UI.
 */
export async function saveOrLoadViaSlotHoming(
  slot: number,
  action: "save" | "load",
  opts?: { port?: number },
): Promise<string | null> {
  const n = Math.max(0, Math.min(999, Math.floor(slot)));
  // Floor toward auto (-1): enough MINUS presses from any prior index.
  for (let i = 0; i < 32; i++) {
    await sendRetroArchCommand("STATE_SLOT_MINUS", {
      port: opts?.port,
      timeoutMs: 80,
    });
  }
  // auto(-1) → 0 → … → n : PLUS (n + 1) times.
  for (let i = 0; i < n + 1; i++) {
    await sendRetroArchCommand("STATE_SLOT_PLUS", {
      port: opts?.port,
      timeoutMs: 80,
    });
  }
  const cmd = action === "save" ? "SAVE_STATE" : "LOAD_STATE";
  // SAVE_STATE / LOAD_STATE typically send no reply — short wait then disk probe.
  const reply = await sendRetroArchCommand(cmd, {
    port: opts?.port,
    timeoutMs: action === "save" ? 200 : 400,
  });
  return reply ?? cmd;
}

function looksLikeUnknownCommand(reply: string): boolean {
  const upper = reply.toUpperCase();
  return (
    upper.includes("UNKNOWN") ||
    upper.includes("INVALID") ||
    upper.includes("NOT FOUND") ||
    upper.includes("NO SUCH")
  );
}

/**
 * Save to a specific RetroArch state slot via NCI (Guide overlay Save).
 * Prefers SAVE_STATE_SLOT (0–2). Null reply is NOT an immediate failure —
 * modern RA may still be writing; launcher disk-probe decides. Explicit
 * "unknown command" replies fall back to slot-homing + SAVE_STATE.
 */
export async function saveRetroArchStateSlot(
  slot: number,
  opts?: { port?: number; timeoutMs?: number },
): Promise<SaveLoadStateResult> {
  const n = Math.max(0, Math.min(2, Math.floor(slot)));
  let reply = await sendRetroArchCommand(`SAVE_STATE_SLOT ${n}`, {
    port: opts?.port,
    // Modern RA replies only after the save task completes (large cores need time).
    timeoutMs: opts?.timeoutMs ?? 10_000,
  });
  if (reply && looksLikeUnknownCommand(reply)) {
    reply = await saveOrLoadViaSlotHoming(n, "save", opts);
  }
  const upper = (reply ?? "").toUpperCase();
  if (
    reply &&
    (upper.includes("FAILED") ||
      (upper.includes("ERROR") && !looksLikeUnknownCommand(reply)))
  ) {
    return {
      ok: false,
      message: `Could not save slot ${n + 1}`,
      slot: n,
      reply,
    };
  }
  // Filesystem probe in launcher is the source of truth for UI "Saved".
  return {
    ok: true,
    message: `Saved to slot ${n + 1}`,
    slot: n,
    reply,
  };
}

/**
 * Load from a specific RetroArch state slot via NCI (Guide overlay Load).
 */
export async function loadRetroArchStateSlot(
  slot: number,
  opts?: { port?: number; timeoutMs?: number },
): Promise<SaveLoadStateResult> {
  const n = Math.max(0, Math.min(2, Math.floor(slot)));
  let reply = await sendRetroArchCommand(`LOAD_STATE_SLOT ${n}`, {
    port: opts?.port,
    timeoutMs: opts?.timeoutMs ?? 5_000,
  });
  if (reply && looksLikeUnknownCommand(reply)) {
    reply = await saveOrLoadViaSlotHoming(n, "load", opts);
  } else if (!reply) {
    // Older builds: no LOAD_STATE_SLOT — home + LOAD_STATE.
    reply = await saveOrLoadViaSlotHoming(n, "load", opts);
  }
  const upper = (reply ?? "").toUpperCase();
  // Some builds echo "LOAD_STATE_SLOT n" even on failure; keep optimistic —
  // caller verifies file existence before offering Load.
  if (
    reply &&
    (upper.includes("FAILED") ||
      (upper.includes("ERROR") && !looksLikeUnknownCommand(reply)))
  ) {
    return {
      ok: false,
      message: `Could not load slot ${n + 1}`,
      slot: n,
      reply,
    };
  }
  // Homing fallback returns the command name with no UDP ack — treat as sent;
  // caller already verified the slot file exists.
  if (!reply) {
    return {
      ok: false,
      message: `Could not load slot ${n + 1}`,
      slot: n,
      reply,
    };
  }
  return {
    ok: true,
    message: `Loaded slot ${n + 1}`,
    slot: n,
    reply,
  };
}
