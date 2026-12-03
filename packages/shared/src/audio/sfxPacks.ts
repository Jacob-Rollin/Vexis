/**
 * UI SFX pack ids — local preference (settings / localStorage).
 * Chiptune unlocks at Sync ≥ 2.
 */

export const UI_SFX_PACK_IDS = ["indigo", "chiptune", "off"] as const;

export type UiSfxPackId = (typeof UI_SFX_PACK_IDS)[number];

export type UiSfxPackDef = {
  id: UiSfxPackId;
  label: string;
  unlockSyncLevel: number;
  description: string;
};

export const UI_SFX_PACKS: readonly UiSfxPackDef[] = [
  {
    id: "indigo",
    label: "Vexis Indigo",
    unlockSyncLevel: 1,
    description: "Default console navigation cues.",
  },
  {
    id: "chiptune",
    label: "16-Bit Chiptune",
    unlockSyncLevel: 2,
    description: "Square-wave ticks and confirm chimes.",
  },
  {
    id: "off",
    label: "Off",
    unlockSyncLevel: 1,
    description: "Silence UI navigation sounds.",
  },
] as const;

export const DEFAULT_UI_SFX_PACK: UiSfxPackId = "indigo";

export function isUiSfxPackId(value: unknown): value is UiSfxPackId {
  return (
    typeof value === "string" &&
    (UI_SFX_PACK_IDS as readonly string[]).includes(value)
  );
}

export function normalizeUiSfxPack(
  value: string | null | undefined,
): UiSfxPackId {
  if (isUiSfxPackId(value)) return value;
  return DEFAULT_UI_SFX_PACK;
}

export function uiSfxPackUnlocked(
  packId: UiSfxPackId,
  syncLevel: number,
): boolean {
  const def = UI_SFX_PACKS.find((p) => p.id === packId);
  if (!def) return packId === "indigo" || packId === "off";
  return syncLevel >= def.unlockSyncLevel;
}

export function uiSfxPackStorageKey(userId?: string | null): string {
  return userId ? `vexis.uiSfxPack.${userId}` : "vexis.uiSfxPack";
}

export function readLocalUiSfxPack(userId?: string | null): UiSfxPackId {
  if (typeof window === "undefined") return DEFAULT_UI_SFX_PACK;
  try {
    const raw = window.localStorage.getItem(uiSfxPackStorageKey(userId));
    return normalizeUiSfxPack(raw);
  } catch {
    return DEFAULT_UI_SFX_PACK;
  }
}

export function writeLocalUiSfxPack(
  packId: UiSfxPackId,
  userId?: string | null,
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(uiSfxPackStorageKey(userId), packId);
  } catch {
    /* quota */
  }
}
