/**
 * RetroArch netplay launch helpers — MITM/relay preferred (no guest port-forward).
 * BYO ROMs only — never download or bundle copyrighted game files.
 */

export type NetplayLaunchRole = "host" | "client";

export type NetplayLaunchOptions = {
  role: NetplayLaunchRole;
  /** RetroArch nickname (sanitized). */
  nick: string;
  /** Room password for MITM matching (optional). */
  password?: string | null;
  /** Netplay UDP/TCP port. */
  port?: number | null;
  /**
   * `relay` → enable MITM; `host` → direct (host must port-forward).
   * Default relay for living-room.
   */
  mode?: "host" | "relay" | null;
  /** MITM preset id (`nyc`) or hostname. */
  relayServer?: string | null;
  /**
   * Client connect target — direct IP, or relay hostname when mode=relay.
   * Required for role=client.
   */
  connectHost?: string | null;
};

const RELAY_HOSTS: Record<string, string> = {
  nyc: "nyc.retroarch.com",
  madrid: "madrid.retroarch.com",
  sao_paulo: "saopaulo.retroarch.com",
  singapore: "singapore.retroarch.com",
};

export const DEFAULT_RELAY = "nyc";
export const DEFAULT_NETPLAY_PORT = 55435;

export function resolveRelayHostname(
  relayServer: string | null | undefined,
): string {
  const key = (relayServer ?? DEFAULT_RELAY).trim().toLowerCase();
  if (!key) return RELAY_HOSTS[DEFAULT_RELAY]!;
  if (key.includes(".")) return key;
  return RELAY_HOSTS[key] ?? RELAY_HOSTS[DEFAULT_RELAY]!;
}

export function resolveRelayPresetId(
  relayServer: string | null | undefined,
): string {
  const key = (relayServer ?? DEFAULT_RELAY).trim().toLowerCase();
  if (!key) return DEFAULT_RELAY;
  if (!key.includes(".")) return key;
  for (const [id, host] of Object.entries(RELAY_HOSTS)) {
    if (host === key) return id;
  }
  return DEFAULT_RELAY;
}

/**
 * Systems enabled for party netplay host/invite.
 * Keep in sync with packages/shared NETPLAY_ALLOWLIST_SYSTEMS.
 * N64 uses mupen64plus_next + a locked netplay core-options preset (see
 * n64-netplay-preset.ts). Game Boy / GBC / GBA use existing core map.
 * PSP / PS1 stay out (high desync / BIOS / heavy cores).
 */
export const NETPLAY_ALLOWLIST = new Set([
  "NES",
  "SNES",
  "Genesis",
  "N64",
  "Game Boy",
  "Game Boy Color",
  "GBA",
]);

const NETPLAY_ALLOWLIST_ALIASES: Record<string, string> = {
  GB: "Game Boy",
  GBC: "Game Boy Color",
  "Game Boy Advance": "GBA",
};

export function isNetplayAllowlisted(
  consoleSystem: string | null | undefined,
): boolean {
  if (!consoleSystem) return false;
  const key = consoleSystem.trim();
  if (!key) return false;
  if (NETPLAY_ALLOWLIST.has(key)) return true;
  const aliased = NETPLAY_ALLOWLIST_ALIASES[key];
  return Boolean(aliased && NETPLAY_ALLOWLIST.has(aliased));
}

/**
 * Extra argv for RetroArch netplay host/client.
 * Core + ROM stay in the base argv (`-L core rom`).
 *
 * Password is **not** a RetroArch CLI flag (never was — GitHub #6964 still
 * open). Unknown `--password=` makes getopt print help and exit(1). Room
 * password lives only in session appendconfig (`netplay_password`).
 */
export function buildNetplayArgv(opts: NetplayLaunchOptions): string[] {
  const port = opts.port && opts.port > 0 ? opts.port : DEFAULT_NETPLAY_PORT;
  const nick = (opts.nick || "Player").replace(/[^a-zA-Z0-9_]/g, "").slice(0, 32) || "Player";
  const args: string[] = [`--nick=${nick}`, `--port=${port}`];

  if (opts.role === "host") {
    args.push("--host");
  } else {
    const target = (opts.connectHost ?? "").trim();
    if (!target) {
      throw new Error("Netplay client requires a connect host (relay or IP).");
    }
    args.push(`--connect=${target}`);
  }

  return args;
}

/**
 * Appendconfig snippet for MITM/relay + nick/password.
 * Merged into the seamless session cfg (does not rewrite user retroarch.cfg).
 */
export function netplayAppendConfigBody(opts: NetplayLaunchOptions): string {
  const useRelay = (opts.mode ?? "relay") !== "host";
  const preset = resolveRelayPresetId(opts.relayServer);
  const nick = (opts.nick || "Player").replace(/[^a-zA-Z0-9_]/g, "").slice(0, 32) || "Player";
  const port = opts.port && opts.port > 0 ? opts.port : DEFAULT_NETPLAY_PORT;
  const password = opts.password?.trim() ?? "";

  const lines = [
    "",
    "# Vexis netplay (session appendconfig)",
    `netplay_nickname = "${nick}"`,
    `netplay_ip_port = "${port}"`,
    `netplay_public_announce = "false"`,
    // Shared freezes for all netplay sessions (safe; single-player unaffected).
    'rewind_enable = "false"',
    'run_ahead_enabled = "false"',
    'video_frame_delay = "0"',
    'video_threaded = "false"',
    // RA defaults netplay_allow_pausing=false — Guide NCI PAUSE_TOGGLE then
    // cannot freeze Host Co-Op (pad dual-drives overlay + in-game). Solo Play
    // is unaffected (no netplay). Enable so Guide pause/isolate matches solo.
    'netplay_allow_pausing = "true"',
    // Party turn-taking: Guide → Pass controller injects F9 (play ↔ spectate).
    'input_netplay_game_watch = "f9"',
    'input_netplay_game_watch_btn = "nul"',
    'input_netplay_game_watch_axis = "nul"',
  ];

  if (password) {
    lines.push(`netplay_password = "${password}"`);
  }

  if (useRelay) {
    lines.push(`netplay_use_mitm_server = "true"`);
    lines.push(`netplay_mitm_server = "${preset}"`);
  } else {
    lines.push(`netplay_use_mitm_server = "false"`);
  }

  return lines.join("\n") + "\n";
}
