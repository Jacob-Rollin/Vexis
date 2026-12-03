/**
 * Menu ambient pad packs — warm retro-console beds (not horror drone).
 * Procedural recipes are rendered in ambientPad.ts; this module owns ids /
 * labels / local persistence (same pattern as UI SFX packs).
 */

export const AMBIENT_PAD_PACK_IDS = [
  "hearth",
  "plaza",
  "arcade-glow",
  "crt-hum",
] as const;

export type AmbientPadPackId = (typeof AMBIENT_PAD_PACK_IDS)[number];

export type AmbientPadPackDef = {
  id: AmbientPadPackId;
  label: string;
  description: string;
  /** Lower = warmer / more “default living-room console”. */
  warmthRank: number;
};

export const AMBIENT_PAD_PACKS: readonly AmbientPadPackDef[] = [
  {
    id: "hearth",
    label: "Hearth",
    description: "Warmest — soft major-7th console hearth pad.",
    warmthRank: 0,
  },
  {
    id: "plaza",
    label: "Plaza",
    description: "Soft chime bed with gentle sparkle.",
    warmthRank: 1,
  },
  {
    id: "arcade-glow",
    label: "Arcade Glow",
    description: "Friendly neon major pad — no horror drone.",
    warmthRank: 2,
  },
  {
    id: "crt-hum",
    label: "CRT Hum",
    description: "Cozy low hum + open fifths, very soft.",
    warmthRank: 3,
  },
] as const;

/** Default = warmest pack. */
export const DEFAULT_AMBIENT_PAD_PACK: AmbientPadPackId = "hearth";

export function isAmbientPadPackId(
  value: unknown,
): value is AmbientPadPackId {
  return (
    typeof value === "string" &&
    (AMBIENT_PAD_PACK_IDS as readonly string[]).includes(value)
  );
}

export function normalizeAmbientPadPack(
  value: string | null | undefined,
): AmbientPadPackId {
  if (isAmbientPadPackId(value)) return value;
  return DEFAULT_AMBIENT_PAD_PACK;
}

export function ambientPadPackStorageKey(userId?: string | null): string {
  return userId ? `vexis.ambientPad.${userId}` : "vexis.ambientPad";
}

export function readLocalAmbientPadPack(
  userId?: string | null,
): AmbientPadPackId {
  if (typeof window === "undefined") return DEFAULT_AMBIENT_PAD_PACK;
  try {
    const raw = window.localStorage.getItem(ambientPadPackStorageKey(userId));
    return normalizeAmbientPadPack(raw);
  } catch {
    return DEFAULT_AMBIENT_PAD_PACK;
  }
}

export function writeLocalAmbientPadPack(
  packId: AmbientPadPackId,
  userId?: string | null,
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ambientPadPackStorageKey(userId), packId);
  } catch {
    /* quota */
  }
}
