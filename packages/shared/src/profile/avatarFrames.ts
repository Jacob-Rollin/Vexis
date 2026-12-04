/**
 * Decorative avatar frames — Sync Level / Apex unlocks.
 * Equipped frame is optional `profiles.avatar_frame`.
 */

export const AVATAR_FRAME_IDS = [
  "default",
  "indigo-pulse",
  "cobalt-grid",
  "16bit-gold",
  "apex-prism",
] as const;

export type AvatarFrameId = (typeof AVATAR_FRAME_IDS)[number];

export type AvatarFrameDef = {
  id: AvatarFrameId;
  label: string;
  /** Minimum Sync Level to unlock (ignored when apexMedalUnlocked for apex-prism). */
  unlockSyncLevel: number;
  /** Apex-prism also unlocks via Vexis Pioneer medal. */
  unlockViaApexMedal?: boolean;
  description: string;
};

export const AVATAR_FRAMES: readonly AvatarFrameDef[] = [
  {
    id: "default",
    label: "Default",
    unlockSyncLevel: 1,
    description: "Clean ring — always available.",
  },
  {
    id: "indigo-pulse",
    label: "Indigo Pulse",
    unlockSyncLevel: 2,
    description: "Soft indigo pulse around your avatar.",
  },
  {
    id: "cobalt-grid",
    label: "Cobalt Grid",
    unlockSyncLevel: 3,
    description: "Geometric cobalt bezel.",
  },
  {
    id: "16bit-gold",
    label: "16-Bit Gold",
    unlockSyncLevel: 5,
    description: "Pixel-gold console trim.",
  },
  {
    id: "apex-prism",
    label: "Apex Prism",
    unlockSyncLevel: 10,
    unlockViaApexMedal: true,
    description: "Prism ring — Sync 10 or Apex Medal.",
  },
] as const;

export const DEFAULT_AVATAR_FRAME: AvatarFrameId = "default";

export function isAvatarFrameId(value: unknown): value is AvatarFrameId {
  return (
    typeof value === "string" &&
    (AVATAR_FRAME_IDS as readonly string[]).includes(value)
  );
}

export function normalizeAvatarFrame(
  value: string | null | undefined,
): AvatarFrameId {
  if (isAvatarFrameId(value)) return value;
  return DEFAULT_AVATAR_FRAME;
}

export function avatarFrameUnlocked(
  frameId: AvatarFrameId,
  syncLevel: number,
  opts?: { hasApexMedal?: boolean },
): boolean {
  const def = AVATAR_FRAMES.find((f) => f.id === frameId);
  if (!def) return frameId === "default";
  if (syncLevel >= def.unlockSyncLevel) return true;
  if (def.unlockViaApexMedal && opts?.hasApexMedal) return true;
  return false;
}

export function avatarFrameUnlockLabel(frame: AvatarFrameDef): string {
  if (frame.unlockViaApexMedal) {
    return `Unlocks at Sync Level ${frame.unlockSyncLevel} or Apex Medal`;
  }
  if (frame.unlockSyncLevel <= 1) return "Always unlocked";
  return `Unlocks at Sync Level ${frame.unlockSyncLevel}`;
}

/** Compact pad/card meta for locked frames (Sync N · Apex). */
export function avatarFrameUnlockShortLabel(frame: AvatarFrameDef): string {
  if (frame.unlockViaApexMedal) {
    return `Sync ${frame.unlockSyncLevel} · Apex`;
  }
  if (frame.unlockSyncLevel <= 1) return "Unlocked";
  return `Sync ${frame.unlockSyncLevel}`;
}

/**
 * Persistable frame value for remote writes.
 * Unknown / locked ids collapse to null (Default).
 */
export function resolvePersistedAvatarFrame(
  value: string | null | undefined,
  syncLevel: number,
  opts?: { hasApexMedal?: boolean },
): string | null {
  const id = normalizeAvatarFrame(value);
  if (id === "default") return null;
  if (!avatarFrameUnlocked(id, syncLevel, opts)) return null;
  return id;
}
