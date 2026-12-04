/**
 * Decorative avatar frames — Sync Level / Apex unlocks.
 * Keep in sync with packages/shared/src/profile/avatarFrames.ts
 * (Convex cannot import the shared package).
 */

export const AVATAR_FRAME_IDS = [
  "default",
  "indigo-pulse",
  "cobalt-grid",
  "16bit-gold",
  "apex-prism",
] as const;

export type AvatarFrameId = (typeof AVATAR_FRAME_IDS)[number];

type AvatarFrameDef = {
  id: AvatarFrameId;
  unlockSyncLevel: number;
  unlockViaApexMedal?: boolean;
};

const AVATAR_FRAMES: readonly AvatarFrameDef[] = [
  { id: "default", unlockSyncLevel: 1 },
  { id: "indigo-pulse", unlockSyncLevel: 2 },
  { id: "cobalt-grid", unlockSyncLevel: 3 },
  { id: "16bit-gold", unlockSyncLevel: 5 },
  { id: "apex-prism", unlockSyncLevel: 10, unlockViaApexMedal: true },
];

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
  return "default";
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

/** Persistable frame: unknown / locked → null (Default). */
export function resolvePersistedAvatarFrame(
  value: string | null | undefined,
  syncLevel: number,
  opts?: { hasApexMedal?: boolean },
): string | null {
  if (value === null) return null;
  const id = normalizeAvatarFrame(value);
  if (id === "default") return null;
  if (!avatarFrameUnlocked(id, syncLevel, opts)) return null;
  return id;
}
