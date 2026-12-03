/**
 * Menu ambient presets — PS5 / Switch-style beds (not samey major-pad loops).
 * Recipes live in AmbientAudio.ts; this module owns ids / labels / persistence.
 */

export const AMBIENT_PAD_PACK_IDS = [
  "obsidian-drift",
  "midnight-cartridge",
  "off",
] as const;

export type AmbientPadPackId = (typeof AMBIENT_PAD_PACK_IDS)[number];

export type AmbientPadPackDef = {
  id: AmbientPadPackId;
  label: string;
  description: string;
};

/** Legacy warm-pad ids from the previous 4-pack set → Obsidian Drift. */
const LEGACY_TO_DRIFT = new Set([
  "hearth",
  "plaza",
  "arcade-glow",
  "crt-hum",
]);

export const AMBIENT_PAD_PACKS: readonly AmbientPadPackDef[] = [
  {
    id: "obsidian-drift",
    label: "Obsidian Drift",
    description: "Cool glass pad · deep sub · sparse sparkles.",
  },
  {
    id: "midnight-cartridge",
    label: "Midnight Cartridge",
    description: "Warmer night-cart bed · softer sub · brighter glass.",
  },
  {
    id: "off",
    label: "Off",
    description: "Silence the menu ambient bed.",
  },
] as const;

/** Default = Obsidian Drift (not Off). */
export const DEFAULT_AMBIENT_PAD_PACK: AmbientPadPackId = "obsidian-drift";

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
  if (typeof value === "string" && LEGACY_TO_DRIFT.has(value.trim())) {
    return DEFAULT_AMBIENT_PAD_PACK;
  }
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
