/** True when a Gamepad snapshot is still attached (slots may be null after disconnect). */
export function isLiveGamepad(
  pad: Gamepad | null | undefined,
): pad is Gamepad {
  return pad != null && pad.connected !== false;
}

/**
 * Prefer a remembered slot; if that index went stale (disconnect / idle power-off),
 * clear it and adopt the first live pad. Always pass a fresh `getGamepads()` snapshot.
 */
export function resolveGamepadSlot(
  pads: ArrayLike<Gamepad | null>,
  preferredIndex: number | null,
): { pad: Gamepad | null; index: number | null } {
  const list = Array.from(pads);
  if (preferredIndex != null) {
    const preferred = list[preferredIndex] ?? null;
    if (isLiveGamepad(preferred)) {
      return { pad: preferred, index: preferredIndex };
    }
  }
  for (const candidate of list) {
    if (!isLiveGamepad(candidate)) continue;
    return { pad: candidate, index: candidate.index };
  }
  return { pad: null, index: null };
}
