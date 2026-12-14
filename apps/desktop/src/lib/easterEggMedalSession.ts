/**
 * In-memory / sessionStorage counters for easter-egg medals.
 * Never hits Convex/Appwrite until the caller fires unlockMedal.
 */
import {
  EMPTY_CARTRIDGE_BLOW,
  EMPTY_WINDOW_SHOPPER,
  deserializeWindowShopper,
  serializeWindowShopper,
  stepCartridgeBlowExit,
  stepCartridgeBlowLaunch,
  stepWindowShopperFilter,
  stepWindowShopperPreview,
  type CartridgeBlowState,
  type WindowShopperState,
} from "@retro-gaming/shared";

// Opaque session key (not a credential).
const WINDOW_SHOPPER_KEY = "vx.medals.ws.v1"; // pragma: allowlist secret

let cartridgeBlow: CartridgeBlowState = EMPTY_CARTRIDGE_BLOW;

export function noteCartridgeBlowLaunch(gameId: string): boolean {
  const step = stepCartridgeBlowLaunch(cartridgeBlow, gameId);
  cartridgeBlow = step.state;
  return step.complete;
}

export function noteCartridgeBlowExit(): void {
  cartridgeBlow = stepCartridgeBlowExit(cartridgeBlow).state;
}

function readWindowShopper(): WindowShopperState {
  try {
    const raw = sessionStorage.getItem(WINDOW_SHOPPER_KEY);
    if (!raw) return EMPTY_WINDOW_SHOPPER;
    return deserializeWindowShopper(JSON.parse(raw));
  } catch {
    return EMPTY_WINDOW_SHOPPER;
  }
}

function writeWindowShopper(state: WindowShopperState): void {
  try {
    sessionStorage.setItem(
      WINDOW_SHOPPER_KEY,
      JSON.stringify(serializeWindowShopper(state)),
    );
  } catch {
    /* private mode */
  }
}

export function noteWindowShopperFilter(filterId: string): boolean {
  const step = stepWindowShopperFilter(readWindowShopper(), filterId);
  writeWindowShopper(step.state);
  return step.complete;
}

export function noteWindowShopperPreview(entryId: string): boolean {
  const step = stepWindowShopperPreview(readWindowShopper(), entryId);
  writeWindowShopper(step.state);
  return step.complete;
}
