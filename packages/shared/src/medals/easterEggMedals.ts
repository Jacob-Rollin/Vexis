/**
 * Easter-egg system medals — client session detectors (Code Breaker pattern).
 * Counters stay in memory / sessionStorage; call unlockMedal only when earned.
 */

export const CARTRIDGE_BLOW_MEDAL_ID = "sys_cartridge_blow" as const;
export const MEMORY_CARD_FULL_MEDAL_ID = "sys_memory_card_full" as const;
export const WINDOW_SHOPPER_MEDAL_ID = "sys_window_shopper" as const;
export const FRIDAY_NIGHT_COUCH_MEDAL_ID = "sys_friday_night_couch" as const;

/** Launch → exit → relaunch same game 3× within this window. */
export const CARTRIDGE_BLOW_WINDOW_MS = 2 * 60 * 1000;

/** Store console filter tabs that must all be visited (incl. All). */
export const WINDOW_SHOPPER_FILTER_IDS = [
  "all",
  "nes",
  "gbc",
  "gba",
] as const;

export type WindowShopperFilterId =
  (typeof WINDOW_SHOPPER_FILTER_IDS)[number];

export const WINDOW_SHOPPER_PREVIEW_TARGET = 3;

export type CartridgeBlowPhase = "idle" | "playing" | "exited";

export type CartridgeBlowState = {
  gameId: string | null;
  windowStartMs: number;
  relaunchCount: number;
  phase: CartridgeBlowPhase;
};

export const EMPTY_CARTRIDGE_BLOW: CartridgeBlowState = {
  gameId: null,
  windowStartMs: 0,
  relaunchCount: 0,
  phase: "idle",
};

export type CartridgeBlowStep = {
  state: CartridgeBlowState;
  complete: boolean;
};

function withinCartridgeWindow(
  state: CartridgeBlowState,
  nowMs: number,
): boolean {
  if (!state.gameId || state.windowStartMs <= 0) return false;
  return nowMs - state.windowStartMs <= CARTRIDGE_BLOW_WINDOW_MS;
}

/**
 * Record a successful game launch. Awards after the 3rd same-game relaunch
 * (launch → exit → relaunch ×3) inside the 2-minute window.
 *
 * Open count: first launch starts the streak (relaunchCount 0); each later
 * same-game launch after an exit increments. Complete on the 4th open
 * (3 relaunches), matching catalog copy “relaunch … 3×”.
 */
export function stepCartridgeBlowLaunch(
  state: CartridgeBlowState,
  gameId: string,
  nowMs: number = Date.now(),
): CartridgeBlowStep {
  const id = String(gameId || "").trim();
  if (!id) {
    return { state: EMPTY_CARTRIDGE_BLOW, complete: false };
  }

  if (
    state.phase === "exited" &&
    state.gameId === id &&
    withinCartridgeWindow(state, nowMs)
  ) {
    const relaunchCount = state.relaunchCount + 1;
    const next: CartridgeBlowState = {
      gameId: id,
      windowStartMs: state.windowStartMs,
      relaunchCount,
      phase: "playing",
    };
    return { state: next, complete: relaunchCount >= 3 };
  }

  // Fresh streak (or different game / expired window).
  return {
    state: {
      gameId: id,
      windowStartMs: nowMs,
      relaunchCount: 0,
      phase: "playing",
    },
    complete: false,
  };
}

/** Record emulator / session exit after a tracked launch. */
export function stepCartridgeBlowExit(
  state: CartridgeBlowState,
  nowMs: number = Date.now(),
): CartridgeBlowStep {
  if (state.phase !== "playing" || !state.gameId) {
    return { state, complete: false };
  }
  if (!withinCartridgeWindow(state, nowMs)) {
    return { state: EMPTY_CARTRIDGE_BLOW, complete: false };
  }
  return {
    state: { ...state, phase: "exited" },
    complete: false,
  };
}

/** True when Quick-Resume slots 0–2 all exist for one game. */
export function isMemoryCardFull(
  slots: readonly { slot: number; exists: boolean }[],
): boolean {
  const filled = new Set<number>();
  for (const s of slots) {
    if (s.exists && s.slot >= 0 && s.slot <= 2) filled.add(s.slot);
  }
  return filled.has(0) && filled.has(1) && filled.has(2);
}

export type WindowShopperState = {
  filters: ReadonlySet<string>;
  previews: ReadonlySet<string>;
};

export const EMPTY_WINDOW_SHOPPER: WindowShopperState = {
  filters: new Set(),
  previews: new Set(),
};

export type WindowShopperStep = {
  state: WindowShopperState;
  complete: boolean;
};

function windowShopperComplete(state: WindowShopperState): boolean {
  for (const id of WINDOW_SHOPPER_FILTER_IDS) {
    if (!state.filters.has(id)) return false;
  }
  return state.previews.size >= WINDOW_SHOPPER_PREVIEW_TARGET;
}

export function stepWindowShopperFilter(
  state: WindowShopperState,
  filterId: string,
): WindowShopperStep {
  const id = String(filterId || "").trim().toLowerCase();
  if (!id) return { state, complete: windowShopperComplete(state) };
  const filters = new Set(state.filters);
  filters.add(id);
  const next = { filters, previews: state.previews };
  return { state: next, complete: windowShopperComplete(next) };
}

export function stepWindowShopperPreview(
  state: WindowShopperState,
  entryId: string,
): WindowShopperStep {
  const id = String(entryId || "").trim();
  if (!id) return { state, complete: windowShopperComplete(state) };
  const previews = new Set(state.previews);
  previews.add(id);
  const next = { filters: state.filters, previews };
  return { state: next, complete: windowShopperComplete(next) };
}

/** sessionStorage helpers — JSON arrays (Sets don't serialize). */
export function serializeWindowShopper(
  state: WindowShopperState,
): { filters: string[]; previews: string[] } {
  return {
    filters: [...state.filters],
    previews: [...state.previews],
  };
}

export function deserializeWindowShopper(raw: unknown): WindowShopperState {
  if (!raw || typeof raw !== "object") return EMPTY_WINDOW_SHOPPER;
  const obj = raw as { filters?: unknown; previews?: unknown };
  const filters = new Set<string>();
  const previews = new Set<string>();
  if (Array.isArray(obj.filters)) {
    for (const f of obj.filters) {
      if (typeof f === "string" && f.trim()) filters.add(f.trim().toLowerCase());
    }
  }
  if (Array.isArray(obj.previews)) {
    for (const p of obj.previews) {
      if (typeof p === "string" && p.trim()) previews.add(p.trim());
    }
  }
  return { filters, previews };
}
