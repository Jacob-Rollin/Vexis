/**
 * Guest join pipeline — load Convex session, match ROM, spawn RetroArch client.
 * BYO ROMs only; never download copyrighted game files.
 */

import type { ConvexReactClient } from "convex/react";
import {
  formatSocialError,
  sanitizeNetplayNick,
  type AuthSession,
  type GameSession,
  type JoinMethod,
  type NetplayMode,
} from "@retro-gaming/shared";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";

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

type ConvexSessionRow = {
  id: string;
  host_id: string;
  game_id: string | null;
  title: string;
  join_method: JoinMethod;
  is_active: boolean;
  max_players: number;
  netplay_mode: NetplayMode | null;
  netplay_nick: string | null;
  netplay_password?: string | null;
  netplay_port: number | null;
  host_address: string | null;
  relay_server: string | null;
  core_name: string | null;
  rom_crc: string | null;
  rom_sha1: string | null;
  rom_filename: string | null;
  console_system: string | null;
  created_at: string;
};

function toGameSession(row: ConvexSessionRow): GameSession {
  return {
    id: String(row.id),
    host_id: String(row.host_id),
    game_id: row.game_id,
    title: row.title,
    join_method: row.join_method,
    is_active: row.is_active,
    max_players: row.max_players,
    netplay_mode: row.netplay_mode,
    netplay_nick: row.netplay_nick,
    netplay_password: row.netplay_password ?? null,
    netplay_port: row.netplay_port,
    host_address: row.host_address,
    relay_server: row.relay_server,
    core_name: row.core_name,
    rom_crc: row.rom_crc,
    rom_sha1: row.rom_sha1,
    rom_filename: row.rom_filename,
    console_system: row.console_system,
    created_at: row.created_at,
  };
}

function guestNick(session: AuthSession): string {
  const raw =
    session.profile?.username ||
    session.profile?.display_name ||
    "Guest";
  return sanitizeNetplayNick(raw);
}

/**
 * Join an active `retroarch_netplay` session by id (Accept or deep link).
 */
export async function joinGameSession(
  convex: ConvexReactClient,
  auth: AuthSession,
  sessionId: string,
  opts?: { inviteId?: string | null },
): Promise<JoinOutcome> {
  if (opts?.inviteId) {
    try {
      await convex.mutation(api.sessions.respondInvite, {
        inviteId: opts.inviteId as Id<"session_invites">,
        status: "accepted",
      });
    } catch (err) {
      const message = formatSocialError(err, "Could not accept invite.");
      if (/ended|expired|no longer|inactive|cancelled/i.test(message)) {
        return { ok: false, code: "ended", message };
      }
      return { ok: false, code: "error", message };
    }
  }

  let row: ConvexSessionRow | null = null;
  try {
    row = (await convex.query(api.sessions.get, {
      sessionId: sessionId as Id<"game_sessions">,
    })) as ConvexSessionRow | null;
  } catch (err) {
    return {
      ok: false,
      code: "error",
      message: formatSocialError(err, "Could not load that party session."),
    };
  }

  if (!row || !row.is_active) {
    return {
      ok: false,
      code: "ended",
      message: "That session has ended. Ask your friend to host again.",
    };
  }
  return spawnClient(auth, toGameSession(row));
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
