/**
 * Menu ambient presets — three distinct soft UI beds + Off.
 * Recipes live in AmbientAudio.ts; this module owns ids / labels / persistence.
 *
 * No game-track melodies. Light 8-bit/tape texture only where it fits.
 */

export const AMBIENT_PAD_PACK_IDS = [
  "cartridge-wave",
  "glass-pad",
  "chip-hush",
  "off",
] as const;

export type AmbientPadPackId = (typeof AMBIENT_PAD_PACK_IDS)[number];

export type AmbientPadPackDef = {
  id: AmbientPadPackId;
  label: string;
  description: string;
};

/** Prior pack ids (warm 4-pack + Obsidian/Midnight) → Cartridge Wave. */
const LEGACY_TO_DEFAULT = new Set([
  "hearth",
  "plaza",
  "arcade-glow",
  "crt-hum",
  "obsidian-drift",
  "midnight-cartridge",
]);

export const AMBIENT_PAD_PACKS: readonly AmbientPadPackDef[] = [
  {
    id: "cartridge-wave",
    label: "Cartridge Wave",
    description: "Warm multi-voice cart bed · wavy motion · soft tape.",
  },
  {
    id: "glass-pad",
    label: "Glass Pad",
    description: "Glassy PS-style pad wash · seamless morph · airy.",
  },
  {
    id: "chip-hush",
    label: "Chip Hush",
    description: "Soft chiptune-noise bed · hush texture · no lead.",
  },
  {
    id: "off",
    label: "Off",
    description: "Silence the menu ambient bed.",
  },
] as const;

/** Default = warm cartridge wave (closest to Jacob’s Midnight direction). */
export const DEFAULT_AMBIENT_PAD_PACK: AmbientPadPackId = "cartridge-wave";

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
  if (typeof value === "string" && LEGACY_TO_DEFAULT.has(value.trim())) {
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
