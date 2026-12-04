/**
 * Profile Medals catalog scoped to the *viewed* user.
 * Never dump the global medals_catalog (other users' upserted `ra-*` rows)
 * into All / Games / Locked — that leaked Jacob's RA onto Brandon's Profile.
 */

import type { MedalCatalogEntry, UserTrophy } from "../types";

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
  const ach = id.replace(/^ra-/, "");
  return {
    id,
    unlock_type: "game",
    game_id: opts?.game_id ?? null,
    title: opts?.title || `Achievement ${ach}`,
    description:
      opts?.description || "RetroAchievements hardcore unlock",
    tier: "standard",
    vx_value: Math.max(0, Math.floor(Number(opts?.vx_value ?? 0) || 0)),
    icon_name: "ra",
    is_secret: false,
  };
}

/**
 * Build a showcase catalog for one profile:
 * - All system medals (locked or unlocked)
 * - Game / `ra-*` rows only when the viewed user unlocked them
 * - Synthesize missing `ra-*` stubs from unlocks + trophies
 */
export function buildViewedUserMedalCatalog(
  remote: ReadonlyArray<MedalCatalogEntry>,
  unlockedIds: ReadonlySet<string>,
  trophies: ReadonlyArray<UserTrophy> = [],
): MedalCatalogEntry[] {
  const byId = new Map<string, MedalCatalogEntry>();

  // System rows come from `remote` (callers pass listMedalsCatalog / progress
  // catalog / SYSTEM_MEDALS_SEED). Avoid importing ./catalog here — node:test
  // strip-types cannot resolve extensionless hops, and .ts imports break tsc.
  for (const m of remote) {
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
    if (byId.has(id) || !/^ra-\d+$/.test(id)) continue;
    byId.set(id, synthesizeRaMedalStub(id));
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
