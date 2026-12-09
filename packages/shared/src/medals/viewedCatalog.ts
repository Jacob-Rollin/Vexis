/**
 * Profile Medals catalog scoped to the *viewed* user.
 * Never dump the global medals_catalog (other users' upserted `ra-*` rows)
 * into All / Games / Locked — that leaked Jacob's RA onto Brandon's Profile.
 */

import type { MedalCatalogEntry, MedalTier, UserTrophy } from "../types";

/** Mirror `isBountyCatalogMedal` — keep this file free of catalog value imports for strip-types tests. */
function isBountyMedalId(id: string): boolean {
  return id.startsWith("bounty-");
}

/** Mirror retired ids — avoid importing catalog values (strip-types / cycle). */
const RETIRED_SYSTEM_IDS = new Set(["sys_dj_mode"]);

function isRetiredMedalId(id: string): boolean {
  return RETIRED_SYSTEM_IDS.has(id);
}

/** Match Convex `tierForRaPoints` so toast chrome matches awarded catalog rows. */
export function tierForRaPoints(points: number): MedalTier {
  const n = Number(points) || 0;
  if (n >= 50) return "elite";
  if (n >= 25) return "enhanced";
  return "standard";
}

/** Shared MEDAL_TIER_VX ladder (avoid catalog value import for strip-types tests). */
const TIER_VX: Record<MedalTier, number> = {
  standard: 15,
  enhanced: 30,
  elite: 90,
  apex: 250,
};

export function vxForMedalTier(tier: MedalTier): number {
  return TIER_VX[tier] ?? TIER_VX.standard;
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
    /** RA achievement points — used only to pick tier; VX comes from tier ladder. */
    vx_value?: number;
    game_id?: string | null;
  },
): MedalCatalogEntry {
  const ach = id.replace(/^ra-/, "");
  const points = Math.max(0, Math.floor(Number(opts?.vx_value ?? 0) || 0));
  const tier = tierForRaPoints(points);
  return {
    id,
    unlock_type: "game",
    game_id: opts?.game_id ?? null,
    title: opts?.title || `Achievement ${ach}`,
    description:
      opts?.description || "RetroAchievements hardcore unlock",
    tier,
    vx_value: vxForMedalTier(tier),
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
    return remote
      .filter((m) => m?.id && !isRetiredMedalId(String(m.id)))
      .map((m) => m);
  }
  const byId = new Map<string, MedalCatalogEntry>();
  for (const m of systemSeed) {
    if (!m?.id || isRetiredMedalId(m.id)) continue;
    byId.set(String(m.id), m);
  }
  for (const m of remote) {
    if (!m?.id) continue;
    const id = String(m.id);
    if (isRetiredMedalId(id)) continue;
    byId.set(id, m);
  }
  return Array.from(byId.values());
}

/**
 * Build a showcase catalog for one profile:
 * - System OS seed rows (locked + unlocked) so LOCKED is never empty
 *   when the player still has unearned OS medals
 * - Weekly `bounty-*` medals are omitted — profile dropdown owns the active 3
 * - Non-`ra-*` game catalog rows (locked or unlocked) — canonical game defs
 * - Owned `ra-*` only (never dump other users' RetroAchievements from global DB)
 * - Synthesize missing owned `ra-*` stubs from unlocks + trophies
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
    if (!m?.id || isBountyMedalId(m.id)) continue;
    seedById.set(String(m.id), m);
  }

  // 1) System OS seed first — LOCKED/System OS depend on these rows
  // even when Convex `medals_catalog` is RA-only or mis-typed.
  for (const m of systemSeed) {
    if (!m?.id || isBountyMedalId(m.id)) continue;
    if (isRetiredMedalId(m.id) && !unlockedIds.has(m.id)) continue;
    byId.set(String(m.id), m);
  }

  // 2) Remote overlay. Seed ids keep system unlock_type (DB may mislabel).
  // Unowned global `ra-*` stay out; other game defs stay for LOCKED.
  // Weekly bounties never enter profile Medals (dropdown strip owns those).
  for (const m of remote) {
    if (!m?.id) continue;
    const id = String(m.id);
    if (isBountyMedalId(id)) continue;
    if (isRetiredMedalId(id) && !unlockedIds.has(id)) continue;
    const seed = seedById.get(id);
    if (seed) {
      byId.set(id, {
        ...seed,
        // Prefer live titles/tiers from Convex when present.
        title: m.title || seed.title,
        description: m.description || seed.description,
        tier: m.tier || seed.tier,
        vx_value: m.vx_value ?? seed.vx_value,
        icon_name: m.icon_name || seed.icon_name,
        is_secret: m.is_secret ?? seed.is_secret,
        unlock_type: "system",
        game_id: null,
      });
      continue;
    }

    const isRa = /^ra-\d+$/i.test(id);
    const owned = unlockedIds.has(id);
    if (isRa) {
      if (!owned) continue;
      byId.set(
        id,
        m.unlock_type === "game" ? m : { ...m, unlock_type: "game" },
      );
      continue;
    }

    const isGame =
      m.unlock_type === "game" ||
      (typeof m.game_id === "string" && m.game_id.trim().length > 0);
    if (isGame) {
      // Canonical (non-RA) game medals — include locked for LOCKED tab.
      byId.set(
        id,
        m.unlock_type === "game" ? m : { ...m, unlock_type: "game" },
      );
      continue;
    }

    if (m.unlock_type === "system") {
      byId.set(id, m);
    }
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
    if (byId.has(id) || isBountyMedalId(id)) continue;
    if (/^ra-\d+$/.test(id)) {
      byId.set(id, synthesizeRaMedalStub(id));
      continue;
    }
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
