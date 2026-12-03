/**
 * Post-session / periodic RetroAchievements → Vexis medal sync.
 * Fetches Worker /api/ra-progress (platform secrets) and awards hardcore
 * unlocks via awardMedal Function only (never client-writes vx_score).
 */

import type { AppwriteClients } from "../appwrite/client";
import {
  markAwardedThisSession,
  requestMedalAward,
  wasAwardedThisSession,
  type AwardMedalResult,
} from "../medals/api";
import {
  DEFAULT_GAME_METADATA_WORKER_ORIGIN,
  raProgressUrl,
  type RaProgressBadge,
  type RaProgressResponse,
} from "./raProgress";

export function raMedalIdForAchievement(achievementId: number): string {
  return `ra-${Math.floor(Number(achievementId))}`;
}

export function raAwardKeyForAchievement(
  achievementId: number,
  hardcore: boolean,
): string {
  const id = Math.floor(Number(achievementId));
  return hardcore ? `ra:${id}:hc` : `ra:${id}:sc`;
}

export type RaUnlockSyncTarget = {
  /** Library / cloud game id (optional — stored on user_trophies). */
  gameId?: string | null;
  raGameId: number;
  title?: string | null;
};

export type RaUnlockSyncResult = {
  ok: boolean;
  scanned: number;
  awarded: number;
  alreadyHad: number;
  skipped: number;
  errors: string[];
  lastVx?: number;
  lastSync?: number;
  awards: AwardMedalResult[];
};

async function fetchProgress(
  workerOrigin: string,
  username: string,
  raGameId: number,
): Promise<RaProgressResponse | null> {
  const url = raProgressUrl(workerOrigin, { username, raGameId });
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    return (await res.json()) as RaProgressResponse;
  } catch {
    return null;
  }
}

function hardcoreBadges(progress: RaProgressResponse): RaProgressBadge[] {
  return (progress.badges || []).filter(
    (b) => b.earnedHardcore && Number(b.id) > 0,
  );
}

/**
 * Sync hardcore RA unlocks for one or more games into Vexis medals + VX.
 */
export async function syncRaHardcoreUnlocks(
  clients: AppwriteClients,
  opts: {
    username: string;
    targets: RaUnlockSyncTarget[];
    workerOrigin?: string;
    /** Cap awards per call (session end / periodic). */
    limit?: number;
    /** Skip Function calls for medals already in the progress store / local cache. */
    knownUnlockedIds?: Iterable<string>;
    /** Auth user id — session short-circuit for requestMedalAward. */
    userId?: string;
  },
): Promise<RaUnlockSyncResult> {
  const username = opts.username.trim();
  const result: RaUnlockSyncResult = {
    ok: true,
    scanned: 0,
    awarded: 0,
    alreadyHad: 0,
    skipped: 0,
    errors: [],
    awards: [],
  };
  if (!username || opts.targets.length === 0) {
    return result;
  }

  const origin =
    (opts.workerOrigin || "").trim() || DEFAULT_GAME_METADATA_WORKER_ORIGIN;
  const limit = Math.max(1, opts.limit ?? 40);
  let awardedBudget = limit;
  const known = new Set(
    [...(opts.knownUnlockedIds ?? [])].map((id) => String(id || "").trim()),
  );
  const userId = typeof opts.userId === "string" ? opts.userId.trim() : "";

  for (const target of opts.targets) {
    if (awardedBudget <= 0) break;
    const raGameId = Math.floor(Number(target.raGameId));
    if (!Number.isFinite(raGameId) || raGameId <= 0) {
      result.skipped += 1;
      continue;
    }
    const progress = await fetchProgress(origin, username, raGameId);
    if (!progress) {
      result.errors.push(`No progress for raGameId ${raGameId}`);
      continue;
    }
    const badges = hardcoreBadges(progress);
    result.scanned += badges.length;

    for (const badge of badges) {
      if (awardedBudget <= 0) break;
      const medalId = raMedalIdForAchievement(badge.id);
      const awardKey = raAwardKeyForAchievement(badge.id, true);
      if (
        known.has(medalId) ||
        (userId && wasAwardedThisSession(userId, medalId, awardKey))
      ) {
        result.alreadyHad += 1;
        result.skipped += 1;
        if (userId) markAwardedThisSession(userId, medalId, awardKey);
        continue;
      }
      try {
        const award = await requestMedalAward(clients, medalId, {
          awardKey,
          userId: userId || undefined,
          raTrophy: {
            title: badge.title || `Achievement ${badge.id}`,
            description: badge.description || "",
            points: badge.points || 0,
            badgeUrl: badge.badgeUrl,
            hardcore: true,
            gameId: target.gameId ?? null,
          },
        });
        result.awards.push(award);
        if (!award.ok) {
          result.errors.push(award.error || `Award failed ${medalId}`);
          continue;
        }
        if (award.awarded) {
          result.awarded += 1;
          awardedBudget -= 1;
          known.add(medalId);
        } else if (award.alreadyHad) {
          result.alreadyHad += 1;
          known.add(medalId);
        }
        if (typeof award.vx_score === "number") result.lastVx = award.vx_score;
        if (typeof award.sync_level === "number") {
          result.lastSync = award.sync_level;
        }
      } catch (err) {
        result.errors.push(
          err instanceof Error ? err.message : `Award error ${medalId}`,
        );
      }
    }
  }

  result.ok = result.errors.length === 0;
  return result;
}
