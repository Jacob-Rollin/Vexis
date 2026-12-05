/**
 * Pad activity stamp for mid-play RA harvest gating (no Electron imports —
 * safe for Node strip-types unit tests).
 */

/** Default: require pad activity within the last 90s. */
export const MID_PLAY_RECENT_INPUT_MS = 90_000;

let lastPadActivityAt = 0;

/** Stamp from XInput poller (Guide ownership) or shell. */
export function noteMidPlayPadActivity(at: number = Date.now()): void {
  if (!Number.isFinite(at) || at <= 0) return;
  if (at > lastPadActivityAt) lastPadActivityAt = at;
}

export function lastMidPlayPadActivityAt(): number {
  return lastPadActivityAt;
}

export function hasRecentMidPlayPadActivity(
  withinMs: number = MID_PLAY_RECENT_INPUT_MS,
): boolean {
  if (lastPadActivityAt <= 0) return false;
  return Date.now() - lastPadActivityAt <= Math.max(1_000, withinMs);
}

/** Test helper — do not call from production. */
export function _resetMidPlayPadActivityForTests(): void {
  lastPadActivityAt = 0;
}
