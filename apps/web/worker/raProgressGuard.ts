/**
 * Pure helpers for /api/ra-progress storm hardening (Free-tier Workers).
 * Keep side-effect free so node:test can cover the policy without Cache API.
 */

/** Short edge TTL after RetroAchievements upstream failure — stops 502 retry storms. */
export const RA_PROGRESS_NEG_TTL_SECONDS = 45;

/** Soft per-username ceiling in a rolling window (Worker isolate + Cache API). */
export const RA_PROGRESS_USER_RATE_LIMIT = 30;
export const RA_PROGRESS_USER_RATE_WINDOW_SECONDS = 60;

export type RaProgressSoftFail = {
  raGameId: number;
  username: string;
  title: null;
  consoleName: null;
  numAchievements: number;
  numAwarded: number;
  numAwardedHardcore: number;
  completionPercent: number;
  userCompletion: null;
  userCompletionHardcore: null;
  badges: [];
  cached: boolean;
  enriched: false;
  error: string;
};

export function raProgressSoftFailPayload(
  username: string,
  raGameId: number,
  error: string,
  cached = false,
): RaProgressSoftFail {
  return {
    raGameId,
    username,
    title: null,
    consoleName: null,
    numAchievements: 0,
    numAwarded: 0,
    numAwardedHardcore: 0,
    completionPercent: 0,
    userCompletion: null,
    userCompletionHardcore: null,
    badges: [],
    cached,
    enriched: false,
    error,
  };
}

export function raProgressRateExceeded(
  hitsInWindow: number,
  limit = RA_PROGRESS_USER_RATE_LIMIT,
): boolean {
  return hitsInWindow > limit;
}

/** fresh=1 may bypass positive cache, but never skips negative / rate guards. */
export function raProgressMustHonorNegativeCache(_bypassPositive: boolean): boolean {
  return true;
}
