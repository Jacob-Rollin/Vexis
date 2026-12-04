/**
 * Profile Medals catalog scoped to the *viewed* user.
 * Never dump the global medals_catalog (other users' upserted `ra-*` rows)
 * into All / Games / Locked — that leaked Jacob's RA onto Brandon's Profile.
 */

import type { MedalCatalogEntry, MedalTier, UserTrophy } from "../types";

/** Match Convex `tierForRaPoints` so toast chrome matches awarded catalog rows. */
export function tierForRaPoints(points: number): MedalTier {
  const n = Number(points) || 0;
  if (n >= 50) return "elite";
  if (n >= 25) return "enhanced";
  return "standard";
}

/**
 * Build a toast/showcase catalog row for `ra-{id}` when SYSTEM_MEDALS_SEED
 * and the progress store do not yet have the Convex upsert.
 * Without this, `useMedalUnlock.celebrate` no-ops (medal lookup null).
 */
export function synthesizeRaMedalEntry(
  id: string,
  opts?: {
    title?: string;
    description?: string;
    vx_value?: number;
    game_id?: string | null;
  },
): MedalCatalogEntry {
  const ach = id.replace(/^ra-/, "");
  const vx = Math.max(0, Math.floor(Number(opts?.vx_value ?? 0) || 0));
  return {
    id,
    unlock_type: "game",
    game_id: opts?.game_id ?? null,
    title: opts?.title || `Achievement ${ach}`,
    description:
      opts?.description || "RetroAchievements hardcore unlock",
    tier: tierForRaPoints(vx),
    vx_value: vx,
    icon_name: "ra",
    is_secret: false,
  };
}

/** Build a Games-tab catalog row for an awarded `ra-*` medal id. */
export function synthesizeRaMedalStub(
  id: string,
  opts?: {
    title?: string;
    description?: string;
    vx_value?: number;
    game_id?: string | null;
  },
): MedalCatalogEntry {
  return synthesizeRaMedalEntry(id, opts);
}

/**
 * Union system OS seed under a remote/Convex catalog.
 * Remote wins on id collision (DB titles/tiers). Prevents RA-only Convex
 * `medals_catalog` rows from wiping system definitions — that made Profile
 * UNLOCKED show only owned `ra-*` cards while the header counted all unlocks.
 */
export function withSystemMedalSeed(
  remote: ReadonlyArray<MedalCatalogEntry>,
  systemSeed: ReadonlyArray<MedalCatalogEntry>,
): MedalCatalogEntry[] {
  if (!systemSeed.length) {
    return remote.map((m) => m);
  }
  const byId = new Map<string, MedalCatalogEntry>();
  for (const m of systemSeed) {
    if (!m?.id) continue;
    byId.set(String(m.id), m);
  }
  for (const m of remote) {
    if (!m?.id) continue;
    byId.set(String(m.id), m);
  }
  return Array.from(byId.values());
}

/**
 * Build a showcase catalog for one profile:
 * - All system medals (locked or unlocked)
 * - Game / `ra-*` rows only when the viewed user unlocked them
 * - Synthesize missing `ra-*` stubs from unlocks + trophies
 * - Fill missing system rows for unlocked `sys_*` ids from `systemSeed`
 */
export function buildViewedUserMedalCatalog(
  remote: ReadonlyArray<MedalCatalogEntry>,
  unlockedIds: ReadonlySet<string>,
  trophies: ReadonlyArray<UserTrophy> = [],
  systemSeed: ReadonlyArray<MedalCatalogEntry> = [],
): MedalCatalogEntry[] {
  const byId = new Map<string, MedalCatalogEntry>();
  const seedById = new Map<string, MedalCatalogEntry>();
  for (const m of systemSeed) {
    if (!m?.id) continue;
    seedById.set(String(m.id), m);
  }

  // Prefer an already-merged remote; if callers forgot withSystemMedalSeed,
  // still paint system OS from the optional seed argument.
  const source =
    systemSeed.length > 0 ? withSystemMedalSeed(remote, systemSeed) : remote;

  // System rows come from `remote` (+ optional seed). Avoid importing
  // ./catalog here — node:test strip-types cannot resolve extensionless hops.
  for (const m of source) {
    if (!m?.id) continue;
    const id = String(m.id);
    // RA rows are never system — even if unlock_type was defaulted wrong in D1.
    const isRa = /^ra-\d+$/i.test(id);
    const isGame =
      isRa ||
      m.unlock_type === "game" ||
      (typeof m.game_id === "string" && m.game_id.trim().length > 0);
    const isSystem = !isGame && m.unlock_type === "system";
    const owned = unlockedIds.has(id) || unlockedIds.has(m.id);
    // System OS always; game/RA only when this viewed user unlocked them.
    if (!isSystem && !owned) continue;
    byId.set(m.id, isRa && m.unlock_type !== "game" ? { ...m, unlock_type: "game" } : m);
  }

  for (const t of trophies) {
    if (t.ra_achievement_id == null) continue;
    const id = `ra-${t.ra_achievement_id}`;
    if (byId.has(id)) continue;
    byId.set(
      id,
      synthesizeRaMedalStub(id, {
        title: t.title || undefined,
        description: t.description || undefined,
        vx_value: t.points,
        game_id: t.game_id,
      }),
    );
  }

  for (const id of unlockedIds) {
    if (byId.has(id)) continue;
    if (/^ra-\d+$/.test(id)) {
      byId.set(id, synthesizeRaMedalStub(id));
      continue;
    }
    // Unlocked system / bounty ids missing from a partial Convex catalog.
    const fromSeed = seedById.get(id);
    if (fromSeed) byId.set(id, fromSeed);
  }

  return Array.from(byId.values());
}

/** Merge user_medals ids with user_trophies `ra-*` into one unlock set. */
export function unlockIdsFromMedalsAndTrophies(
  medalIds: Iterable<string>,
  trophies: ReadonlyArray<UserTrophy>,
): Set<string> {
  const unlocked = new Set<string>();
  for (const id of medalIds) {
    if (id) unlocked.add(id);
  }
  for (const t of trophies) {
    if (t.ra_achievement_id == null) continue;
    unlocked.add(`ra-${t.ra_achievement_id}`);
  }
  return unlocked;
}
