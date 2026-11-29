import type { GamepadFocusTarget } from "../types";

export type GamepadNavigationState = {
  connected: boolean;
  activeIndex: number;
  targets: GamepadFocusTarget[];
};

export type UseGamepadNavigationOptions = {
  targets?: GamepadFocusTarget[];
  enabled?: boolean;
};

/**
 * Phase 1 stub — types + no-op hook shape.
 * Phase 2 implements Gamepad API focus navigation for the desktop shell.
 */
export function useGamepadNavigation(
  _options: UseGamepadNavigationOptions = {},
): GamepadNavigationState {
  return {
    connected: false,
    activeIndex: 0,
    targets: _options.targets ?? [],
  };
}

/** Detect whether any gamepad is currently connected (stub). */
export function isGamepadConnected(): boolean {
  if (typeof navigator === "undefined" || !navigator.getGamepads) {
    return false;
  }
  const pads = navigator.getGamepads();
  return Array.from(pads).some((pad) => pad != null);
}
