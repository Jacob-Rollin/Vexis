/**
 * Mid-play Worker `/api/ra-progress` gate (Free-tier).
 *
 * Poll only while the player is actually in-game: RetroArch PLAYING, Guide
 * overlay closed, emulator HWND focused, and recent pad activity.
 * Post-session / RA Link harvests are separate and must stay ungated.
 */

import { getActiveEmulatorSession, isEmulatorRunning } from "./launcher";
import {
  hasRecentMidPlayPadActivity,
  MID_PLAY_RECENT_INPUT_MS,
  noteMidPlayPadActivity,
} from "./mid-play-pad-activity";
import { isProcessForeground } from "./overlay-focus";
import {
  getRetroArchStatus,
  wasPausedByOverlay,
  type RetroArchRunState,
} from "./retroarch-network-cmd";

export {
  hasRecentMidPlayPadActivity,
  lastMidPlayPadActivityAt,
  MID_PLAY_RECENT_INPUT_MS,
  noteMidPlayPadActivity,
} from "./mid-play-pad-activity";

export type MidPlayRaHarvestGate = {
  allow: boolean;
  reason:
    | "ok"
    | "not-running"
    | "guide-overlay"
    | "paused"
    | "unfocused"
    | "no-recent-input";
  overlayOpen: boolean;
  raStatus: RetroArchRunState;
  emulatorFocused: boolean;
  recentInput: boolean;
};

/**
 * Evaluate whether a mid-play `fresh` Worker progress poll is allowed.
 * `overlayOpen` is passed from main (game overlay controller).
 */
export async function evaluateMidPlayRaHarvestGate(opts: {
  overlayOpen: boolean;
  recentInputWithinMs?: number;
}): Promise<MidPlayRaHarvestGate> {
  const overlayOpen = Boolean(opts.overlayOpen);
  const recentInput = hasRecentMidPlayPadActivity(
    opts.recentInputWithinMs ?? MID_PLAY_RECENT_INPUT_MS,
  );
  const base = {
    overlayOpen,
    raStatus: "UNKNOWN" as RetroArchRunState,
    emulatorFocused: false,
    recentInput,
  };

  if (!isEmulatorRunning()) {
    return { ...base, allow: false, reason: "not-running" };
  }
  if (overlayOpen) {
    return { ...base, allow: false, reason: "guide-overlay" };
  }

  // Avoid UDP when Guide already owns pause.
  if (wasPausedByOverlay()) {
    return {
      ...base,
      raStatus: "PAUSED",
      allow: false,
      reason: "paused",
    };
  }

  const raStatus = await getRetroArchStatus();
  if (raStatus === "PAUSED") {
    return { ...base, raStatus, allow: false, reason: "paused" };
  }

  const pid = getActiveEmulatorSession()?.pid ?? 0;
  let emulatorFocused = true;
  if (pid > 0) {
    emulatorFocused = await isProcessForeground(pid);
  }
  if (!emulatorFocused) {
    return {
      ...base,
      raStatus,
      emulatorFocused: false,
      allow: false,
      reason: "unfocused",
    };
  }

  if (!recentInput) {
    return {
      ...base,
      raStatus,
      emulatorFocused: true,
      allow: false,
      reason: "no-recent-input",
    };
  }

  // PLAYING preferred; UNKNOWN still ok when overlay closed + focused + input
  // (GET_STATUS can flake without meaning pause).
  return {
    allow: true,
    reason: "ok",
    overlayOpen: false,
    raStatus,
    emulatorFocused: true,
    recentInput: true,
  };
}
