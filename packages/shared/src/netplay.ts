/**
 * RetroArch netplay allowlist + relay defaults for living-room party invites.
 * BYO ROMs only — never download or bundle copyrighted game files.
 */

import type { NetplayMode } from "./types";

/**
 * Systems enabled for party netplay host/invite.
 *
 * In: NES / SNES / Genesis (stable delay netplay); Game Boy / Game Boy Color /
 * GBA (mgba / gambatte — reasonably delay-friendly); N64 (mupen64plus_next —
 * allowlisted with a locked netplay core-options preset; still flakier than
 * 8/16-bit).
 *
 * Out (do not add without a dedicated stability pass):
 * - PSP / PS1 — high desync risk, BIOS/core variance, heavy cores
 * - DS — optional later (melonDS); dual-screen / firmware edge cases
 */
export const NETPLAY_ALLOWLIST_SYSTEMS = [
  "NES",
  "SNES",
  "Genesis",
  "N64",
  "Game Boy",
  "Game Boy Color",
  "GBA",
] as const;

export type NetplayAllowlistSystem =
  (typeof NETPLAY_ALLOWLIST_SYSTEMS)[number];

const ALLOWLIST_SET = new Set<string>(NETPLAY_ALLOWLIST_SYSTEMS);

/** Short / alternate labels → library consoleSystem strings. */
const ALLOWLIST_ALIASES: Record<string, NetplayAllowlistSystem> = {
  GB: "Game Boy",
  GBC: "Game Boy Color",
  "Game Boy Advance": "GBA",
};

/** Default RetroArch public MITM preset — guests need no port-forward. */
export const DEFAULT_NETPLAY_RELAY = "nyc" as const;

/** Default RetroArch netplay port. */
export const DEFAULT_NETPLAY_PORT = 55435;

/** Map MITM preset ids to connect hostnames when guests join via relay. */
export const NETPLAY_RELAY_HOSTS: Record<string, string> = {
  nyc: "nyc.retroarch.com",
  madrid: "madrid.retroarch.com",
  sao_paulo: "saopaulo.retroarch.com",
  singapore: "singapore.retroarch.com",
};

export function isNetplayAllowlistedSystem(
  consoleSystem: string | null | undefined,
): boolean {
  if (!consoleSystem) return false;
  const key = consoleSystem.trim();
  if (!key) return false;
  if (ALLOWLIST_SET.has(key)) return true;
  const aliased = ALLOWLIST_ALIASES[key];
  return Boolean(aliased && ALLOWLIST_SET.has(aliased));
}

export function resolveRelayConnectHost(
  relayServer: string | null | undefined,
): string {
  const key = (relayServer ?? DEFAULT_NETPLAY_RELAY).trim().toLowerCase();
  if (!key) return NETPLAY_RELAY_HOSTS[DEFAULT_NETPLAY_RELAY]!;
  if (key.includes(".")) return key;
  return NETPLAY_RELAY_HOSTS[key] ?? NETPLAY_RELAY_HOSTS[DEFAULT_NETPLAY_RELAY]!;
}

export function defaultNetplayMode(): NetplayMode {
  return "relay";
}

/** Sanitize a RetroArch nickname (alphanumeric + underscore, max 32). */
export function sanitizeNetplayNick(raw: string | null | undefined): string {
  const cleaned = (raw ?? "Player")
    .replace(/[^a-zA-Z0-9_]/g, "")
    .slice(0, 32);
  return cleaned || "Player";
}

/** Short random room password for MITM matching (invitee-only). */
export function generateNetplayPassword(length = 8): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  let out = "";
  const bytes = new Uint8Array(length);
  if (typeof globalThis.crypto?.getRandomValues === "function") {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  for (let i = 0; i < length; i++) {
    out += alphabet[bytes[i]! % alphabet.length];
  }
  return out;
}
