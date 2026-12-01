/** Steam BPM–style Quick Chat — 8 radial slots, user-customizable. */

export const QUICK_CHAT_SLOT_COUNT = 8;

/** Defaults from Steam Big Picture / Deck Quick Chat. */
export const DEFAULT_QUICK_CHAT_SLOTS: readonly string[] = [
  "Yo!!",
  "Yes",
  "No",
  "Want to play?",
  "Ready up",
  "Need a few min",
  "Invite me",
  "Can't pause right now",
] as const;

const STORAGE_KEY = (userId: string) => `vexis.quickChat.slots.${userId}`;

function readRaw(userId: string): unknown {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY(userId));
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Normalized 8-slot list (falls back to defaults for missing/empty). */
export function loadQuickChatSlots(userId: string): string[] {
  const raw = readRaw(userId);
  const base = [...DEFAULT_QUICK_CHAT_SLOTS];
  if (!Array.isArray(raw)) return base;
  for (let i = 0; i < QUICK_CHAT_SLOT_COUNT; i++) {
    const v = raw[i];
    if (typeof v === "string" && v.trim()) {
      base[i] = v.trim().slice(0, 64);
    }
  }
  return base;
}

export function saveQuickChatSlots(userId: string, slots: string[]): void {
  const next = Array.from({ length: QUICK_CHAT_SLOT_COUNT }, (_, i) => {
    const v = slots[i];
    if (typeof v === "string" && v.trim()) return v.trim().slice(0, 64);
    return DEFAULT_QUICK_CHAT_SLOTS[i] ?? "";
  });
  try {
    window.localStorage.setItem(STORAGE_KEY(userId), JSON.stringify(next));
  } catch {
    // ignore quota
  }
}
