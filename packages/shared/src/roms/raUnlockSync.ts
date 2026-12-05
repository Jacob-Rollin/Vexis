/**
 * Post-session / periodic RetroAchievements → Vexis medal sync.
 * Fetches Worker /api/ra-progress (platform secrets) and awards hardcore
 * unlocks via Convex `importRaHardcoreBatch` (or legacy Appwrite awardMedal).
 */

import type { AppwriteClients } from "../appwrite/client";
import {
  markAwardedThisSession,
  requestMedalAward,
  wasAwardedThisSession,
  type AwardMedalResult,
} from "../medals/api";
import { synthesizeRaMedalEntry } from "../medals/viewedCatalog";
import type { MedalCatalogEntry } from "../types";
import {
  DEFAULT_GAME_METADATA_WORKER_ORIGIN,
  type RaProgressBadge,
  type RaProgressResponse,
} from "./raProgress";
import {
  fetchRaProgressCached,
  idleRaTargetAlreadyInConvex,
} from "./raProgressClientCache";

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

export type RaHardcoreBatchItem = {
  achievementId: number;
  title: string;
  description?: string;
  points: number;
  badgeUrl?: string | null;
  gameId?: string | null;
  hardcore?: boolean;
};

/** Catalog row for FIFO MedalToast after hardcore import (not in SYSTEM seed). */
export function medalEntryFromRaHardcoreItem(
  item: RaHardcoreBatchItem,
): MedalCatalogEntry {
  return synthesizeRaMedalEntry(raMedalIdForAchievement(item.achievementId), {
    title: item.title,
    description: item.description,
    vx_value: item.points,
    game_id: item.gameId ?? null,
  });
}

export type RaUnlockCollectResult = {
  items: RaHardcoreBatchItem[];
  scanned: number;
  skipped: number;
  errors: string[];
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
  awardedMedalIds?: string[];
};

async function fetchProgress(
  workerOrigin: string,
  username: string,
  raGameId: number,
  fresh: boolean,
): Promise<RaProgressResponse | null> {
  // Mid-play / post-session: fresh=true. Idle library catch-up: reuse client +
  // Worker edge cache (and honor negative cache after upstream failures).
  return fetchRaProgressCached(workerOrigin, {
    username,
    raGameId,
    fresh: fresh || undefined,
  });
}

function hardcoreBadges(progress: RaProgressResponse): RaProgressBadge[] {
  return (progress.badges || []).filter(
    (b) => b.earnedHardcore && Number(b.id) > 0,
  );
}

/**
 * Collect hardcore unlocks from Worker progress for Convex
 * `medals.importRaHardcoreBatch` (award_key `ra:{id}:hc`).
 */
export async function collectRaHardcoreUnlocks(opts: {
  username: string;
  targets: RaUnlockSyncTarget[];
  workerOrigin?: string;
  limit?: number;
  knownUnlockedIds?: Iterable<string>;
  /**
   * Bypass client + Worker positive cache (mid-play / post-session).
   * Idle catch-up should leave this false so Free-tier Workers stay calm.
   */
  fresh?: boolean;
}): Promise<RaUnlockCollectResult> {
  const username = opts.username.trim();
  const result: RaUnlockCollectResult = {
    items: [],
    scanned: 0,
    skipped: 0,
    errors: [],
  };
  if (!username || opts.targets.length === 0) {
    return result;
  }

  const origin =
    (opts.workerOrigin || "").trim() || DEFAULT_GAME_METADATA_WORKER_ORIGIN;
  const limit = Math.max(1, opts.limit ?? 40);
  const fresh = Boolean(opts.fresh);
  const known = new Set(
    [...(opts.knownUnlockedIds ?? [])].map((id) => String(id || "").trim()),
  );
  const byId = new Map<number, RaHardcoreBatchItem>();

  for (const target of opts.targets) {
    if (byId.size >= limit) break;
    const raGameId = Math.floor(Number(target.raGameId));
    if (!Number.isFinite(raGameId) || raGameId <= 0) {
      result.skipped += 1;
      continue;
    }
    // Idle only: Convex / progressStore already has last-good hardcore rows →
    // skip Worker GET entirely (Free-tier). Mid-play / post-session use fresh.
    if (
      !fresh &&
      idleRaTargetAlreadyInConvex(username, raGameId, known)
    ) {
      result.skipped += 1;
      continue;
    }
    const progress = await fetchProgress(origin, username, raGameId, fresh);
    if (!progress) {
      result.errors.push(`No progress for raGameId ${raGameId}`);
      continue;
    }
    const badges = hardcoreBadges(progress);
    result.scanned += badges.length;

    for (const badge of badges) {
      if (byId.size >= limit) break;
      const medalId = raMedalIdForAchievement(badge.id);
      if (known.has(medalId)) {
        result.skipped += 1;
        continue;
      }
      const achId = Math.floor(Number(badge.id));
      byId.set(achId, {
        achievementId: achId,
        title: badge.title || `Achievement ${achId}`,
        description: badge.description || undefined,
        points: badge.points || 0,
        badgeUrl: badge.badgeUrl || null,
        gameId: target.gameId ?? null,
        hardcore: true,
      });
    }
  }

  result.items = [...byId.values()];
  return result;
}

/**
 * Legacy Appwrite Function path — prefer Convex `importRaHardcoreBatch`
 * via `collectRaHardcoreUnlocks` on Convex-era clients.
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
    awardedMedalIds: [],
  };
  if (!username || opts.targets.length === 0) {
    return result;
  }

  const collected = await collectRaHardcoreUnlocks({
    username,
    targets: opts.targets,
    workerOrigin: opts.workerOrigin,
    limit: opts.limit,
    knownUnlockedIds: opts.knownUnlockedIds,
  });
  result.scanned = collected.scanned;
  result.skipped = collected.skipped;
  result.errors.push(...collected.errors);

  const userId = typeof opts.userId === "string" ? opts.userId.trim() : "";

  for (const item of collected.items) {
    const medalId = raMedalIdForAchievement(item.achievementId);
    const awardKey = raAwardKeyForAchievement(item.achievementId, true);
    if (userId && wasAwardedThisSession(userId, medalId, awardKey)) {
      result.alreadyHad += 1;
      result.skipped += 1;
      continue;
    }
    try {
      const award = await requestMedalAward(clients, medalId, {
        awardKey,
        userId: userId || undefined,
        raTrophy: {
          title: item.title,
          description: item.description || "",
          points: item.points || 0,
          badgeUrl: item.badgeUrl ?? undefined,
          hardcore: true,
          gameId: item.gameId ?? null,
        },
      });
      result.awards.push(award);
      if (!award.ok) {
        result.errors.push(award.error || `Award failed ${medalId}`);
        continue;
      }
      if (award.awarded) {
        result.awarded += 1;
        result.awardedMedalIds?.push(medalId);
      } else if (award.alreadyHad) {
        result.alreadyHad += 1;
      }
      if (typeof award.vx_score === "number") result.lastVx = award.vx_score;
      if (typeof award.sync_level === "number") {
        result.lastSync = award.sync_level;
      }
      if (userId && (award.awarded || award.alreadyHad)) {
        markAwardedThisSession(userId, medalId, awardKey);
      }
    } catch (err) {
      result.errors.push(
        err instanceof Error ? err.message : `Award error ${medalId}`,
      );
    }
  }

  result.ok = result.errors.length === 0;
  return result;
}
