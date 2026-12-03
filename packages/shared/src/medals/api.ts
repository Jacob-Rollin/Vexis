import { ExecutionMethod, Query, type Models } from "appwrite";
import type { AppwriteClients } from "../appwrite/client";
import {
  APPWRITE_COLLECTIONS,
  APPWRITE_FUNCTIONS,
} from "../appwrite/constants";
import type { MedalCatalogEntry, MedalTier, MedalUnlockType, UserMedal } from "../types";
import { SYSTEM_MEDALS_SEED, medalById } from "./catalog";
import {
  MEDALS_CATALOG_CACHE_VERSION,
  readCachedMedalsCatalog,
  writeCachedMedalsCatalog,
} from "./catalogCache";
import { fetchMedalsCatalogSnapshot } from "./catalogSnapshot";

type CatalogDoc = Models.Document & {
  unlock_type?: MedalUnlockType;
  game_id?: string | null;
  title?: string;
  description?: string;
  tier?: MedalTier;
  vx_value?: number;
  icon_name?: string;
  is_secret?: boolean;
};

type UserMedalDoc = Models.Document & {
  user_id?: string;
  medal_id?: string;
  unlocked_at?: string;
};

function mapCatalog(doc: Models.Document): MedalCatalogEntry {
  const d = doc as CatalogDoc;
  return {
    id: d.$id,
    unlock_type: d.unlock_type === "game" ? "game" : "system",
    game_id: d.game_id ?? null,
    title: String(d.title ?? ""),
    description: String(d.description ?? ""),
    tier: (d.tier as MedalTier) || "standard",
    vx_value: Number(d.vx_value ?? 0),
    icon_name: String(d.icon_name ?? "medal"),
    is_secret: Boolean(d.is_secret),
  };
}

function mapUserMedal(doc: Models.Document): UserMedal {
  const d = doc as UserMedalDoc;
  return {
    id: d.$id,
    user_id: String(d.user_id ?? ""),
    medal_id: String(d.medal_id ?? ""),
    unlocked_at: String(d.unlocked_at ?? d.$createdAt ?? ""),
  };
}

/**
 * Catalog reads are D1-only (Worker snapshot). Appwrite `medals_catalog` is
 * write/admin for the sync cron + awardMedal Function — clients must not
 * dual-read the same docs from Appwrite.
 */
export async function listMedalsCatalog(
  _clients: AppwriteClients | null,
  opts?: { force?: boolean },
): Promise<MedalCatalogEntry[]> {
  if (!opts?.force) {
    const cached = readCachedMedalsCatalog(MEDALS_CATALOG_CACHE_VERSION);
    if (cached?.length) return cached;
  }

  const fromWorker = await fetchMedalsCatalogSnapshot().catch(() => null);
  if (fromWorker && fromWorker.length > 0) {
    writeCachedMedalsCatalog(fromWorker, MEDALS_CATALOG_CACHE_VERSION);
    return fromWorker;
  }

  // Cold Worker / offline — never fall back to Appwrite listDocuments.
  const stale = readCachedMedalsCatalog(MEDALS_CATALOG_CACHE_VERSION);
  if (stale?.length) return stale;
  return [...SYSTEM_MEDALS_SEED];
}

const USER_MEDALS_TTL_MS = 60_000;
const userMedalsMem = new Map<
  string,
  { at: number; data: UserMedal[]; inflight?: Promise<UserMedal[]> }
>();

export {
  wasAwardedThisSession,
  markAwardedThisSession,
  unmarkAwardedThisSession,
  clearSessionAwardedGate,
} from "./sessionAwardGate";
import {
  markAwardedThisSession,
  wasAwardedThisSession,
} from "./sessionAwardGate";

/** Drop cached `user_medals` for a player (after award / force refresh). */
export function invalidateUserMedalsCache(userId?: string): void {
  if (!userId) {
    userMedalsMem.clear();
    return;
  }
  userMedalsMem.delete(userId);
}

/**
 * Keep the TTL cache aligned with optimistic unlocks instead of invalidating
 * (invalidation caused listUserMedals thrash on every ambient detector fire).
 */
export function seedUserMedalsCache(
  userId: string,
  medals: UserMedal[],
): void {
  if (!userId) return;
  userMedalsMem.set(userId, {
    at: Date.now(),
    data: medals,
  });
}

export async function listUserMedals(
  clients: AppwriteClients,
  userId: string,
  opts?: { force?: boolean },
): Promise<UserMedal[]> {
  if (!userId) return [];
  const hit = userMedalsMem.get(userId);
  if (!opts?.force) {
    if (hit && !hit.inflight && Date.now() - hit.at < USER_MEDALS_TTL_MS) {
      return hit.data;
    }
    if (hit?.inflight) return hit.inflight;
  }

  const request = clients.databases
    .listDocuments(
      clients.databaseId,
      APPWRITE_COLLECTIONS.user_medals,
      [Query.equal("user_id", userId), Query.limit(100)],
    )
    .then((list) => {
      const data = list.documents.map(mapUserMedal);
      userMedalsMem.set(userId, { at: Date.now(), data });
      return data;
    })
    .catch((err) => {
      const cur = userMedalsMem.get(userId);
      if (cur?.inflight === request) {
        if (cur.data.length) {
          userMedalsMem.set(userId, { at: cur.at, data: cur.data });
        } else {
          userMedalsMem.delete(userId);
        }
      }
      throw err;
    });

  userMedalsMem.set(userId, {
    at: hit?.at ?? 0,
    data: hit?.data ?? [],
    inflight: request,
  });
  return request;
}

export type AwardMedalResult = {
  ok: boolean;
  awarded: boolean;
  alreadyHad: boolean;
  medalId: string;
  medal: MedalCatalogEntry | null;
  vx_score: number;
  sync_level: number;
  pioneer: {
    awarded: boolean;
    alreadyHad: boolean;
    medalId: string;
    medal: MedalCatalogEntry | null;
    vx_score?: number;
    sync_level?: number;
  } | null;
  error?: string;
};

function parseExecutionPayload(raw: string): AwardMedalResult {
  try {
    const data = JSON.parse(raw) as Record<string, unknown>;
    if (data.error && !data.ok) {
      return {
        ok: false,
        awarded: false,
        alreadyHad: false,
        medalId: String(data.medalId ?? ""),
        medal: null,
        vx_score: 0,
        sync_level: 1,
        pioneer: null,
        error: String(data.error),
      };
    }
    const medalRaw = data.medal as Record<string, unknown> | null | undefined;
    const pioneerRaw = data.pioneer as Record<string, unknown> | null | undefined;
    return {
      ok: Boolean(data.ok ?? true),
      awarded: Boolean(data.awarded),
      alreadyHad: Boolean(data.alreadyHad),
      medalId: String(data.medalId ?? medalRaw?.id ?? ""),
      medal: medalRaw
        ? {
            id: String(medalRaw.id),
            unlock_type: "system",
            game_id: null,
            title: String(medalRaw.title ?? ""),
            description: String(medalRaw.description ?? ""),
            tier: (medalRaw.tier as MedalTier) || "standard",
            vx_value: Number(medalRaw.vx_value ?? 0),
            icon_name: String(medalRaw.icon_name ?? "medal"),
            is_secret: Boolean(medalRaw.is_secret),
          }
        : medalById(String(data.medalId ?? "")) ?? null,
      vx_score: Number(data.vx_score ?? 0),
      sync_level: Number(data.sync_level ?? 1),
      pioneer: pioneerRaw
        ? {
            awarded: Boolean(pioneerRaw.awarded),
            alreadyHad: Boolean(pioneerRaw.alreadyHad),
            medalId: String(pioneerRaw.medalId ?? "sys_vexis_pioneer"),
            medal: pioneerRaw.medal
              ? {
                  id: String((pioneerRaw.medal as Record<string, unknown>).id),
                  unlock_type: "system",
                  game_id: null,
                  title: String(
                    (pioneerRaw.medal as Record<string, unknown>).title ?? "",
                  ),
                  description: String(
                    (pioneerRaw.medal as Record<string, unknown>).description ??
                      "",
                  ),
                  tier:
                    ((pioneerRaw.medal as Record<string, unknown>)
                      .tier as MedalTier) || "apex",
                  vx_value: Number(
                    (pioneerRaw.medal as Record<string, unknown>).vx_value ??
                      250,
                  ),
                  icon_name: String(
                    (pioneerRaw.medal as Record<string, unknown>).icon_name ??
                      "pioneer",
                  ),
                  is_secret: Boolean(
                    (pioneerRaw.medal as Record<string, unknown>).is_secret,
                  ),
                }
              : medalById("sys_vexis_pioneer") ?? null,
            vx_score:
              pioneerRaw.vx_score !== undefined
                ? Number(pioneerRaw.vx_score)
                : undefined,
            sync_level:
              pioneerRaw.sync_level !== undefined
                ? Number(pioneerRaw.sync_level)
                : undefined,
          }
        : null,
    };
  } catch {
    return {
      ok: false,
      awarded: false,
      alreadyHad: false,
      medalId: "",
      medal: null,
      vx_score: 0,
      sync_level: 1,
      pioneer: null,
      error: "Invalid Function response",
    };
  }
}

export type RaTrophyAwardPayload = {
  title: string;
  description?: string;
  points: number;
  badgeUrl?: string | null;
  hardcore?: boolean;
  gameId?: string | null;
  isSecret?: boolean;
};

/**
 * Call the server-trusted `awardMedal` Function.
 * Never write `user_medals` / `vx_score` / `sync_level` from the client.
 * Optional `awardKey` scopes idempotency (e.g. `bounty-console-hopper:2025-12-02`).
 * RA achievements: medalId `ra-{id}` + `raTrophy` (Function upserts catalog).
 */
export async function requestMedalAward(
  clients: AppwriteClients,
  medalId: string,
  opts?: {
    awardKey?: string;
    raTrophy?: RaTrophyAwardPayload;
    /** Auth user id — enables session short-circuit before Function call. */
    userId?: string;
  },
): Promise<AwardMedalResult> {
  const payload: {
    medalId: string;
    awardKey?: string;
    raTrophy?: RaTrophyAwardPayload;
  } = { medalId };
  const key = typeof opts?.awardKey === "string" ? opts.awardKey.trim() : "";
  if (key) payload.awardKey = key;
  if (opts?.raTrophy) payload.raTrophy = opts.raTrophy;

  const userId = typeof opts?.userId === "string" ? opts.userId.trim() : "";
  if (userId && wasAwardedThisSession(userId, medalId, key || undefined)) {
    return {
      ok: true,
      awarded: false,
      alreadyHad: true,
      medalId,
      medal: medalById(medalId) ?? null,
      vx_score: 0,
      sync_level: 1,
      pioneer: null,
    };
  }

  const execution = await clients.functions.createExecution(
    APPWRITE_FUNCTIONS.awardMedal,
    JSON.stringify(payload),
    false,
    "/",
    ExecutionMethod.POST,
    { "content-type": "application/json" },
  );

  const statusCode = execution.responseStatusCode ?? 0;
  const body = execution.responseBody || "";

  if (statusCode >= 400 || !body) {
    return {
      ok: false,
      awarded: false,
      alreadyHad: false,
      medalId,
      medal: medalById(medalId) ?? null,
      vx_score: 0,
      sync_level: 1,
      pioneer: null,
      error: body || `Function status ${statusCode || execution.status}`,
    };
  }

  const parsed = parseExecutionPayload(body);
  if (userId && parsed.ok && (parsed.awarded || parsed.alreadyHad)) {
    markAwardedThisSession(userId, medalId, key || undefined);
  }
  return parsed;
}
