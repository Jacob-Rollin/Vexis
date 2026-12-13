/**
 * Decorative avatar chrome — keep in sync with
 * packages/shared/src/profile/avatarFrames.ts
 * (Convex cannot import the shared package).
 */

const AVATAR_COLOR_IDS = [
  "indigo",
  "cobalt",
  "cyan",
  "green",
  "violet",
  "red",
  "gold",
  "prism",
] as const;

type AvatarColorId = (typeof AVATAR_COLOR_IDS)[number];

const AVATAR_FX_IDS = ["pulse", "crt", "sparkle"] as const;
type AvatarFxId = (typeof AVATAR_FX_IDS)[number];

type EquippedAvatarChrome = {
  color: AvatarColorId | null;
  fx: AvatarFxId[];
};

const COLOR_UNLOCK: Record<AvatarColorId, { sync: number; apex?: boolean }> = {
  indigo: { sync: 2 },
  cobalt: { sync: 4 },
  cyan: { sync: 6 },
  green: { sync: 7 },
  violet: { sync: 8 },
  red: { sync: 9 },
  gold: { sync: 10 },
  prism: { sync: 10, apex: true },
};

const FX_UNLOCK: Record<AvatarFxId, number> = {
  pulse: 3,
  crt: 5,
  sparkle: 10,
};

const COLOR_SET = new Set<string>(AVATAR_COLOR_IDS);
const FX_SET = new Set<string>(AVATAR_FX_IDS);

const LEGACY: Record<string, EquippedAvatarChrome> = {
  default: { color: null, fx: [] },
  "indigo-pulse": { color: "indigo", fx: ["pulse"] },
  "cobalt-grid": { color: "cobalt", fx: [] },
  "16bit-gold": { color: "gold", fx: [] },
  "apex-prism": { color: "prism", fx: [] },
};

function isColor(v: string): v is AvatarColorId {
  return COLOR_SET.has(v);
}
function isFx(v: string): v is AvatarFxId {
  return FX_SET.has(v);
}

export function parseAvatarFrame(
  value: string | null | undefined,
): EquippedAvatarChrome {
  if (value == null) return { color: null, fx: [] };
  const raw = String(value).trim().toLowerCase();
  if (!raw || raw === "default" || raw === "none") {
    return { color: null, fx: [] };
  }
  const legacy = LEGACY[raw];
  if (legacy) return { color: legacy.color, fx: [...legacy.fx] };
  const tokens = raw.split("+").map((t) => t.trim()).filter(Boolean);
  let color: AvatarColorId | null = null;
  const fx: AvatarFxId[] = [];
  for (const t of tokens) {
    if (isColor(t) && color == null) {
      color = t;
      continue;
    }
    if (isFx(t) && !fx.includes(t)) fx.push(t);
  }
  return { color, fx };
}

function serialize(chrome: EquippedAvatarChrome): string | null {
  const fx = AVATAR_FX_IDS.filter((id) => chrome.fx.includes(id));
  if (!chrome.color && fx.length === 0) return null;
  const parts: string[] = [];
  if (chrome.color) parts.push(chrome.color);
  parts.push(...fx);
  return parts.join("+");
}

function colorUnlocked(
  id: AvatarColorId,
  syncLevel: number,
  hasApexMedal?: boolean,
): boolean {
  const def = COLOR_UNLOCK[id];
  if (syncLevel >= def.sync) return true;
  if (def.apex && hasApexMedal) return true;
  return false;
}

/** Persistable packed chrome. Unknown / locked parts drop. */
export function resolvePersistedAvatarFrame(
  value: string | null | undefined,
  syncLevel: number,
  opts?: { hasApexMedal?: boolean },
): string | null {
  const parsed = parseAvatarFrame(value);
  const color =
    parsed.color && colorUnlocked(parsed.color, syncLevel, opts?.hasApexMedal)
      ? parsed.color
      : null;
  const fx = parsed.fx.filter((id) => {
    if (syncLevel < FX_UNLOCK[id]) return false;
    if (id === "pulse" && !color) return false;
    return true;
  });
  return serialize({ color, fx });
}
