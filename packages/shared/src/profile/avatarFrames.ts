/**
 * Avatar chrome: 3px color + optional overlays.
 * Packed into `profiles.avatar_frame` as `color+fx+fx` (e.g. `indigo+pulse+crt`).
 * Ringless default is null. Legacy preset ids map in {@link parseAvatarFrame}.
 */

export const AVATAR_COLOR_IDS = [
  "indigo",
  "cobalt",
  "cyan",
  "green",
  "violet",
  "red",
  "gold",
  "prism",
] as const;

export type AvatarColorId = (typeof AVATAR_COLOR_IDS)[number];

export const AVATAR_FX_IDS = ["pulse", "crt", "sparkle"] as const;
export type AvatarFxId = (typeof AVATAR_FX_IDS)[number];

export type EquippedAvatarChrome = {
  color: AvatarColorId | null;
  fx: AvatarFxId[];
};

export type AvatarColorDef = {
  id: AvatarColorId;
  label: string;
  hex: string;
  unlockSyncLevel: number;
  unlockViaApexMedal?: boolean;
  description: string;
};

export type AvatarFxDef = {
  id: AvatarFxId;
  label: string;
  unlockSyncLevel: number;
  description: string;
};

export const AVATAR_COLORS: readonly AvatarColorDef[] = [
  {
    id: "indigo",
    label: "Indigo",
    hex: "#6366F1",
    unlockSyncLevel: 2,
    description: "3px indigo — first color border.",
  },
  {
    id: "cobalt",
    label: "Cobalt",
    hex: "#38BDF8",
    unlockSyncLevel: 4,
    description: "3px cobalt.",
  },
  {
    id: "cyan",
    label: "Ion Cyan",
    hex: "#22D3EE",
    unlockSyncLevel: 6,
    description: "3px ion cyan.",
  },
  {
    id: "green",
    label: "Slime Green",
    hex: "#6CEB5F",
    unlockSyncLevel: 7,
    description: "3px slime green.",
  },
  {
    id: "violet",
    label: "Void Violet",
    hex: "#7C3AED",
    unlockSyncLevel: 8,
    description: "3px void violet.",
  },
  {
    id: "red",
    label: "Cabinet Red",
    hex: "#D11B37",
    unlockSyncLevel: 9,
    description: "3px cabinet red.",
  },
  {
    id: "gold",
    label: "16-Bit Gold",
    hex: "#FBBF24",
    unlockSyncLevel: 10,
    description: "3px pixel gold.",
  },
  {
    id: "prism",
    label: "Apex Prism",
    hex: "#A855F7",
    unlockSyncLevel: 10,
    unlockViaApexMedal: true,
    description: "3px prism — Sync 10 or Apex Medal.",
  },
] as const;

export const AVATAR_FX: readonly AvatarFxDef[] = [
  {
    id: "pulse",
    label: "Pulse",
    unlockSyncLevel: 3,
    description: "Breathe the 3px color (opacity only).",
  },
  {
    id: "crt",
    label: "CRT",
    unlockSyncLevel: 5,
    description: "Scanlines over the portrait.",
  },
  {
    id: "sparkle",
    label: "Sparkle",
    unlockSyncLevel: 10,
    description: "Twinkle overlay on the portrait.",
  },
] as const;

/** @deprecated Use AVATAR_COLORS / AVATAR_FX. Kept for old pickers during rollout. */
export const AVATAR_FRAME_IDS = [
  "default",
  "indigo",
  "cobalt",
  "cyan",
  "green",
  "violet",
  "red",
  "gold",
  "prism",
  "indigo-pulse",
  "cobalt-grid",
  "16bit-gold",
  "apex-prism",
] as const;

export type AvatarFrameId = (typeof AVATAR_FRAME_IDS)[number] | string;

export type AvatarFrameDef = {
  id: string;
  label: string;
  unlockSyncLevel: number;
  unlockViaApexMedal?: boolean;
  description: string;
};

/** Color row as frame-shaped defs (None is handled separately). */
export const AVATAR_FRAMES: readonly AvatarFrameDef[] = AVATAR_COLORS.map(
  (c) => ({
    id: c.id,
    label: c.label,
    unlockSyncLevel: c.unlockSyncLevel,
    unlockViaApexMedal: c.unlockViaApexMedal,
    description: c.description,
  }),
);

export const DEFAULT_AVATAR_FRAME = "default";

const COLOR_SET = new Set<string>(AVATAR_COLOR_IDS);
const FX_SET = new Set<string>(AVATAR_FX_IDS);

const LEGACY_PRESETS: Record<string, EquippedAvatarChrome> = {
  default: { color: null, fx: [] },
  "indigo-pulse": { color: "indigo", fx: ["pulse"] },
  "cobalt-grid": { color: "cobalt", fx: [] },
  "16bit-gold": { color: "gold", fx: [] },
  "apex-prism": { color: "prism", fx: [] },
};

export function isAvatarColorId(value: unknown): value is AvatarColorId {
  return typeof value === "string" && COLOR_SET.has(value);
}

export function isAvatarFxId(value: unknown): value is AvatarFxId {
  return typeof value === "string" && FX_SET.has(value);
}

export function isAvatarFrameId(value: unknown): value is string {
  if (typeof value !== "string" || !value.trim()) return false;
  return parseAvatarFrame(value).color !== undefined;
}

export function parseAvatarFrame(
  value: string | null | undefined,
): EquippedAvatarChrome {
  if (value == null) return { color: null, fx: [] };
  const raw = String(value).trim().toLowerCase();
  if (!raw || raw === "default" || raw === "none") {
    return { color: null, fx: [] };
  }
  const legacy = LEGACY_PRESETS[raw];
  if (legacy) return { color: legacy.color, fx: [...legacy.fx] };

  const tokens = raw.split("+").map((t) => t.trim()).filter(Boolean);
  let color: AvatarColorId | null = null;
  const fx: AvatarFxId[] = [];
  for (const t of tokens) {
    if (isAvatarColorId(t) && color == null) {
      color = t;
      continue;
    }
    if (isAvatarFxId(t) && !fx.includes(t)) fx.push(t);
  }
  return { color, fx };
}

export function serializeAvatarFrame(
  chrome: EquippedAvatarChrome,
): string | null {
  const fx = uniqueFx(chrome.fx);
  if (!chrome.color && fx.length === 0) return null;
  const parts: string[] = [];
  if (chrome.color) parts.push(chrome.color);
  parts.push(...fx);
  return parts.join("+");
}

function uniqueFx(fx: readonly AvatarFxId[]): AvatarFxId[] {
  const out: AvatarFxId[] = [];
  for (const id of AVATAR_FX_IDS) {
    if (fx.includes(id)) out.push(id);
  }
  return out;
}

/** Packed string or legacy id → canonical packed (or "default"). */
export function normalizeAvatarFrame(
  value: string | null | undefined,
): string {
  return serializeAvatarFrame(parseAvatarFrame(value)) ?? "default";
}

export function avatarColorUnlocked(
  colorId: AvatarColorId,
  syncLevel: number,
  opts?: { hasApexMedal?: boolean },
): boolean {
  const def = AVATAR_COLORS.find((c) => c.id === colorId);
  if (!def) return false;
  if (syncLevel >= def.unlockSyncLevel) return true;
  if (def.unlockViaApexMedal && opts?.hasApexMedal) return true;
  return false;
}

export function avatarFxUnlocked(fxId: AvatarFxId, syncLevel: number): boolean {
  const def = AVATAR_FX.find((f) => f.id === fxId);
  if (!def) return false;
  return syncLevel >= def.unlockSyncLevel;
}

/** Color/legacy id unlock check (Pulse/CRT/Sparkle use avatarFxUnlocked). */
export function avatarFrameUnlocked(
  frameId: string,
  syncLevel: number,
  opts?: { hasApexMedal?: boolean },
): boolean {
  const parsed = parseAvatarFrame(frameId);
  if (parsed.color && !avatarColorUnlocked(parsed.color, syncLevel, opts)) {
    return false;
  }
  for (const fx of parsed.fx) {
    if (!avatarFxUnlocked(fx, syncLevel)) return false;
  }
  return true;
}

export function avatarFrameUnlockLabel(frame: AvatarFrameDef): string {
  if (frame.unlockViaApexMedal) {
    return `Unlocks at Sync Level ${frame.unlockSyncLevel} or Apex Medal`;
  }
  if (frame.unlockSyncLevel <= 1) return "Always unlocked";
  return `Unlocks at Sync Level ${frame.unlockSyncLevel}`;
}

export function avatarFrameUnlockShortLabel(frame: {
  unlockSyncLevel: number;
  unlockViaApexMedal?: boolean;
}): string {
  if (frame.unlockViaApexMedal) {
    return `Sync ${frame.unlockSyncLevel} · Apex`;
  }
  if (frame.unlockSyncLevel <= 1) return "Unlocked";
  return `Sync ${frame.unlockSyncLevel}`;
}

export function equippedChromeLabel(chrome: EquippedAvatarChrome): string {
  const color = chrome.color
    ? (AVATAR_COLORS.find((c) => c.id === chrome.color)?.label ?? chrome.color)
    : "None";
  if (chrome.fx.length === 0) return color;
  const fx = chrome.fx
    .map((id) => AVATAR_FX.find((f) => f.id === id)?.label ?? id)
    .join(" + ");
  return color === "None" ? fx : `${color} + ${fx}`;
}

/**
 * Persistable packed chrome. Unknown / locked parts drop.
 * Pulse without a color is dropped (nothing to pulse).
 */
export function resolvePersistedAvatarFrame(
  value: string | null | undefined,
  syncLevel: number,
  opts?: { hasApexMedal?: boolean },
): string | null {
  const parsed = parseAvatarFrame(value);
  const color =
    parsed.color && avatarColorUnlocked(parsed.color, syncLevel, opts)
      ? parsed.color
      : null;
  const fx = parsed.fx.filter((id) => {
    if (!avatarFxUnlocked(id, syncLevel)) return false;
    if (id === "pulse" && !color) return false;
    return true;
  });
  return serializeAvatarFrame({ color, fx });
}
