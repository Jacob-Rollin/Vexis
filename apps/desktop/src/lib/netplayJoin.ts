/**
 * Guest join pipeline — load session, match ROM, spawn RetroArch client.
 * BYO ROMs only; never download copyrighted game files.
 */

import {
  acceptSessionInvite,
  formatSocialError,
  getGameSession,
  sanitizeNetplayNick,
  type AppwriteClients,
  type AuthSession,
  type GameSession,
} from "@retro-gaming/shared";

export type JoinOutcome =
  | { ok: true; session: GameSession; gameTitle: string; message: string }
  | {
      ok: false;
      code:
        | "ended"
        | "missing_rom"
        | "needs_core"
        | "needs_setup"
        | "error";
      message: string;
    };

function guestNick(session: AuthSession): string {
  const raw =
    session.profile?.username ||
    session.profile?.display_name ||
    "Guest";
  return sanitizeNetplayNick(raw);
}

/**
 * Join an active `retroarch_netplay` session by id (Accept or vexis:// deep link).
 */
export async function joinGameSession(
  clients: AppwriteClients,
  auth: AuthSession,
  sessionId: string,
  opts?: { inviteId?: string | null },
): Promise<JoinOutcome> {
  if (opts?.inviteId) {
    try {
      const accepted = await acceptSessionInvite(
        clients,
        opts.inviteId,
        auth.user.$id,
      );
      return spawnClient(auth, accepted.session);
    } catch (err) {
      const message = formatSocialError(err, "Could not accept invite.");
      if (/ended|expired|no longer active/i.test(message)) {
        return { ok: false, code: "ended", message };
      }
      return { ok: false, code: "error", message };
    }
  }

  const session = await getGameSession(clients, sessionId);
  if (!session || !session.is_active) {
    return {
      ok: false,
      code: "ended",
      message: "That session has ended. Ask your friend to host again.",
    };
  }
  return spawnClient(auth, session);
}

async function spawnClient(
  auth: AuthSession,
  session: GameSession,
): Promise<JoinOutcome> {
  if (session.join_method !== "retroarch_netplay") {
    return {
      ok: false,
      code: "error",
      message:
        "This lobby is not a RetroArch netplay session. Open it from the host's invite on desktop.",
    };
  }

  const join = window.retroConsole?.library?.joinNetplay;
  if (!join) {
    return {
      ok: false,
      code: "error",
      message: "Netplay join requires the Vexis desktop app.",
    };
  }

  const result = await join({
    romSha1: session.rom_sha1,
    romCrc: session.rom_crc,
    consoleSystem: session.console_system,
    title: session.title,
    nick: guestNick(auth),
    password: session.netplay_password,
    port: session.netplay_port,
    mode: session.netplay_mode ?? "relay",
    relayServer: session.relay_server,
    connectHost: session.host_address,
  });

  if (!result.ok) {
    if (result.needsRom) {
      return { ok: false, code: "missing_rom", message: result.message };
    }
    if (result.needsCore) {
      return { ok: false, code: "needs_core", message: result.message };
    }
    if (result.needsSetup) {
      return { ok: false, code: "needs_setup", message: result.message };
    }
    return { ok: false, code: "error", message: result.message };
  }

  return {
    ok: true,
    session,
    gameTitle: result.game?.title ?? session.title,
    message: result.message,
  };
}
