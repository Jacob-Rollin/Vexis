/**
 * GET /api/ra-achievements — RA achievement *definitions* from TiDB.
 * Per-user unlocks stay on Convex. No D1 table yet; cold miss → empty/503.
 */

import { hasTidbConfig } from "./tidbConfig";
import {
  tidbListRaAchievementsByGame,
  tidbReadRaAchievementsByIds,
  type RaAchievementDef,
} from "./tidbCatalog";
import type { TidbEnv } from "./tidbConfig";

export type RaAchievementsJson = {
  ok: boolean;
  source: "tidb";
  entries: RaAchievementDef[];
  syncedAt: string | null;
  error?: string;
};

export async function buildRaAchievementsResponse(
  env: TidbEnv,
  url: URL,
): Promise<{ status: number; body: RaAchievementsJson }> {
  if (!hasTidbConfig(env)) {
    return {
      status: 503,
      body: {
        ok: false,
        source: "tidb",
        entries: [],
        syncedAt: null,
        error: "tidb catalog unavailable",
      },
    };
  }

  const idsRaw = (url.searchParams.get("ids") || "").trim();
  const gameRaw =
    url.searchParams.get("gameId") ||
    url.searchParams.get("raGameId") ||
    "";

  if (idsRaw) {
    const ids = idsRaw
      .split(",")
      .map((s) => Math.floor(Number(s.trim())))
      .filter((n) => Number.isFinite(n) && n > 0);
    const snap = await tidbReadRaAchievementsByIds(env, ids);
    if (!snap) {
      return {
        status: 503,
        body: {
          ok: false,
          source: "tidb",
          entries: [],
          syncedAt: null,
          error: "ra achievements unavailable",
        },
      };
    }
    return {
      status: 200,
      body: {
        ok: true,
        source: "tidb",
        entries: snap.entries,
        syncedAt: snap.syncedAt,
      },
    };
  }

  const gameId = Math.floor(Number(gameRaw));
  if (!Number.isFinite(gameId) || gameId <= 0) {
    return {
      status: 400,
      body: {
        ok: false,
        source: "tidb",
        entries: [],
        syncedAt: null,
        error: "provide gameId or ids",
      },
    };
  }

  const snap = await tidbListRaAchievementsByGame(env, gameId);
  if (!snap) {
    return {
      status: 503,
      body: {
        ok: false,
        source: "tidb",
        entries: [],
        syncedAt: null,
        error: "ra achievements unavailable",
      },
    };
  }
  return {
    status: 200,
    body: {
      ok: true,
      source: "tidb",
      entries: snap.entries,
      syncedAt: snap.syncedAt,
    },
  };
}
