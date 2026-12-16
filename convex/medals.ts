import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import {
  internalMutation,
  mutation,
  query,
  type MutationCtx,
} from "./_generated/server";
import { PIONEER_MEDAL_ID, SYSTEM_MEDALS_SEED } from "./medalsSeed";

/** Mirror of shared `isMangledRaBadgeUrl` — Convex cannot import packages/shared. */
function isMangledRaBadgeUrlConvex(badgeUrl: string | null | undefined): boolean {
  if (!badgeUrl || typeof badgeUrl !== "string") return false;
  const raw = badgeUrl.trim();
  if (!raw) return false;
  try {
    const absolute = raw.startsWith("//") ? `https:${raw}` : raw;
    if (!/^https?:\/\//i.test(absolute)) {
      return /^\d+(_lock)?(\.png)?$/i.test(raw);
    }
    const u = new URL(absolute);
    return (
      /(^|\.)retroachievements\.org$/i.test(u.hostname) &&
      /^\/\d+(_lock)?(\.png)?$/i.test(u.pathname)
    );
  } catch {
    return false;
  }
}

const medalTier = v.union(
  v.literal("standard"),
  v.literal("enhanced"),
  v.literal("elite"),
  v.literal("apex"),
);

const catalogEntryValidator = v.object({
  id: v.string(),
  unlock_type: v.union(v.literal("system"), v.literal("game")),
  game_id: v.union(v.string(), v.null()),
  title: v.string(),
  description: v.string(),
  tier: medalTier,
  vx_value: v.number(),
  icon_name: v.string(),
  is_secret: v.boolean(),
});

const userMedalValidator = v.object({
  id: v.id("user_medals"),
  user_id: v.id("users"),
  medal_id: v.string(),
  unlocked_at: v.string(),
  award_key: v.string(),
});

const awardResultValidator = v.object({
  ok: v.boolean(),
  awarded: v.boolean(),
  alreadyHad: v.boolean(),
  medalId: v.string(),
  medal: v.union(catalogEntryValidator, v.null()),
  vx_score: v.number(),
  sync_level: v.number(),
  pioneer: v.union(
    v.object({
      awarded: v.boolean(),
      alreadyHad: v.boolean(),
      medalId: v.string(),
    }),
    v.null(),
  ),
  error: v.optional(v.string()),
});

function mapCatalog(doc: Doc<"medals_catalog">) {
  return {
    id: doc.medalId,
    unlock_type: doc.unlock_type,
    game_id: doc.game_id,
    title: doc.title,
    description: doc.description,
    tier: doc.tier,
    // Always expose ladder VX for clients (ignore drifted catalog.vx_value).
    vx_value: vxForTier(doc.tier),
    icon_name: doc.icon_name,
    is_secret: doc.is_secret,
  };
}

function isRaMedal(medalId: string) {
  return /^ra-\d+$/.test(medalId);
}

function isBountyMedal(medalId: string) {
  return medalId.startsWith("bounty-");
}

function raAchievementIdFromMedal(medalId: string): number | null {
  const m = medalId.match(/^ra-(\d+)$/);
  return m ? Number(m[1]) : null;
}

function tierForRaPoints(points: number): Doc<"medals_catalog">["tier"] {
  const n = Number(points) || 0;
  if (n >= 50) return "elite";
  if (n >= 25) return "enhanced";
  return "standard";
}

/** Shared MEDAL_TIER_VX — system/bounty/RA tiered medals use this ladder only. */
const MEDAL_TIER_VX: Record<Doc<"medals_catalog">["tier"], number> = {
  standard: 15,
  enhanced: 30,
  elite: 90,
  apex: 250,
};

function vxForTier(tier: Doc<"medals_catalog">["tier"]): number {
  return MEDAL_TIER_VX[tier] ?? MEDAL_TIER_VX.standard;
}

function syncLevel(vx: number) {
  return Math.floor(Math.max(0, vx) / 250) + 1;
}

function defaultAwardKey(userId: string, medalId: string) {
  return `${userId}:${medalId}`;
}

function sanitizeAwardKey(
  raw: string | undefined,
  userId: string,
  medalId: string,
) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return defaultAwardKey(userId, medalId);
  const scoped =
    !trimmed.startsWith(`${userId}:`) ? `${userId}:${trimmed}` : trimmed;
  return scoped.slice(0, 120);
}

async function getCatalogByMedalId(ctx: MutationCtx, medalId: string) {
  return await ctx.db
    .query("medals_catalog")
    .withIndex("by_medalId", (q) => q.eq("medalId", medalId))
    .unique();
}

/**
 * Insert/heal a SYSTEM_MEDALS_SEED row so new ladder medals (e.g. sys_streak_3
 * Iron Calendar) can award before an explicit seedCatalog run.
 */
async function ensureSystemCatalog(
  ctx: MutationCtx,
  medalId: string,
) {
  const seed = SYSTEM_MEDALS_SEED.find((m) => m.id === medalId);
  if (!seed) return null;
  const wantVx = vxForTier(seed.tier);
  const existing = await getCatalogByMedalId(ctx, medalId);
  if (existing) {
    const needsHeal =
      existing.tier !== seed.tier ||
      Number(existing.vx_value) !== wantVx ||
      existing.title !== seed.title ||
      existing.description !== seed.description;
    if (needsHeal) {
      await ctx.db.patch(existing._id, {
        tier: seed.tier,
        vx_value: wantVx,
        title: seed.title,
        description: seed.description,
        icon_name: seed.icon_name,
        is_secret: seed.is_secret,
      });
      return (await ctx.db.get(existing._id)) ?? existing;
    }
    return existing;
  }
  const id = await ctx.db.insert("medals_catalog", {
    medalId: seed.id,
    unlock_type: seed.unlock_type,
    game_id: seed.game_id,
    title: seed.title,
    description: seed.description,
    tier: seed.tier,
    vx_value: wantVx,
    icon_name: seed.icon_name,
    is_secret: seed.is_secret,
  });
  return await ctx.db.get(id);
}

async function ensureRaCatalog(
  ctx: MutationCtx,
  medalId: string,
  raTrophy: {
    title: string;
    description?: string;
    points: number;
    gameId?: string | null;
    isSecret?: boolean;
  },
) {
  const points = Math.max(0, Math.floor(Number(raTrophy.points) || 0));
  const tier = tierForRaPoints(points);
  const wantVx = vxForTier(tier);
  const existing = await getCatalogByMedalId(ctx, medalId);
  if (existing) {
    // Lock RA rows to MEDAL_TIER_VX (heal pre-ladder inserts that stored raw points).
    if (
      existing.tier !== tier ||
      Number(existing.vx_value) !== wantVx
    ) {
      await ctx.db.patch(existing._id, { tier, vx_value: wantVx });
      const fresh = await ctx.db.get(existing._id);
      if (fresh) return fresh;
    }
    return existing;
  }
  const id = await ctx.db.insert("medals_catalog", {
    medalId,
    unlock_type: "game",
    game_id: raTrophy.gameId ? String(raTrophy.gameId).slice(0, 36) : null,
    title: String(raTrophy.title || `RA ${medalId}`).slice(0, 128),
    description: String(
      raTrophy.description || "RetroAchievements hardcore unlock",
    ).slice(0, 512),
    tier,
    // Tier ladder VX (STD 15 / ENH 30 / ELITE 90 / APEX 250) — not raw RA points.
    vx_value: wantVx,
    icon_name: "ra",
    is_secret: Boolean(raTrophy.isSecret),
  });
  const doc = await ctx.db.get(id);
  if (!doc) throw new Error("Failed to create RA catalog row");
  return doc;
}

async function listOwned(ctx: MutationCtx, userId: Id<"users">) {
  return await ctx.db
    .query("user_medals")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .take(2000);
}

/**
 * One catalog scan → Map; avoid N get-by-medalId during VX sum.
 * Always score via MEDAL_TIER_VX[tier] so drifted catalog.vx_value cannot
 * create Standard/Enhanced/Elite/Apex outliers on award or rescore.
 */
async function loadCatalogVxMap(ctx: MutationCtx) {
  const rows = await ctx.db.query("medals_catalog").take(2000);
  const map = new Map<string, number>();
  for (const doc of rows) {
    map.set(doc.medalId, vxForTier(doc.tier));
  }
  // Seed rows may be missing from DB until seedCatalog runs — still ladder-score them.
  for (const m of SYSTEM_MEDALS_SEED) {
    if (!map.has(m.id)) map.set(m.id, vxForTier(m.tier));
  }
  return map;
}

function sumVxFromMap(
  owned: Doc<"user_medals">[],
  vxByMedalId: Map<string, number>,
) {
  let total = 0;
  for (const row of owned) {
    total += vxByMedalId.get(row.medal_id) ?? 0;
  }
  return total;
}

async function writeVx(
  ctx: MutationCtx,
  userId: Id<"users">,
  owned: Doc<"user_medals">[],
  vxByMedalId?: Map<string, number>,
) {
  const profile = await ctx.db
    .query("profiles")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .unique();
  if (!profile) return { vx_score: 0, sync_level: 1 };
  const map = vxByMedalId ?? (await loadCatalogVxMap(ctx));
  const nextVx = sumVxFromMap(owned, map);
  const nextSync = syncLevel(nextVx);
  if (
    profile.vx_score === nextVx &&
    profile.sync_level === nextSync
  ) {
    return { vx_score: nextVx, sync_level: nextSync };
  }
  await ctx.db.patch(profile._id, {
    vx_score: nextVx,
    sync_level: nextSync,
  });
  return { vx_score: nextVx, sync_level: nextSync };
}

/** Retired / never-shipped medals — excluded from Pioneer denominator. */
const CATALOG_ONLY_MEDAL_IDS = new Set(["sys_dj_mode"]);

const APEX_SYSTEM_MEDAL_IDS = new Set(
  SYSTEM_MEDALS_SEED.filter((m) => m.tier === "apex").map((m) => m.id),
);

function countSystemUnlocked(owned: Doc<"user_medals">[]) {
  const seen = new Set<string>();
  for (const d of owned) {
    const id = d.medal_id;
    if (
      !id ||
      id === PIONEER_MEDAL_ID ||
      APEX_SYSTEM_MEDAL_IDS.has(id) ||
      isBountyMedal(id) ||
      isRaMedal(id) ||
      CATALOG_ONLY_MEDAL_IDS.has(id)
    ) {
      continue;
    }
    seen.add(id);
  }
  return seen.size;
}

async function countNonApexSystemNeeded(ctx: MutationCtx) {
  const all = await ctx.db.query("medals_catalog").take(500);
  let n = 0;
  for (const doc of all) {
    if (
      doc.unlock_type === "system" &&
      doc.medalId !== PIONEER_MEDAL_ID &&
      doc.tier !== "apex" &&
      !isBountyMedal(doc.medalId) &&
      !CATALOG_ONLY_MEDAL_IDS.has(doc.medalId)
    ) {
      n += 1;
    }
  }
  return n;
}

type RaTrophyInput = {
  title: string;
  description?: string;
  points: number;
  badgeUrl?: string | null;
  hardcore?: boolean;
  gameId?: string | null;
  isSecret?: boolean;
};

type AwardOneResult = {
  ok: boolean;
  awarded: boolean;
  alreadyHad: boolean;
  medalId: string;
  medal: ReturnType<typeof mapCatalog> | null;
  vx_score: number;
  sync_level: number;
  pioneer: {
    awarded: boolean;
    alreadyHad: boolean;
    medalId: string;
  } | null;
  error?: string;
};

async function awardOne(
  ctx: MutationCtx,
  userId: Id<"users">,
  medalId: string,
  opts: {
    awardKey?: string;
    raTrophy?: RaTrophyInput | null;
    skipPioneerCheck?: boolean;
    /** Batch mode: skip listOwned + profile VX patch (caller heals once). */
    deferVxRecalc?: boolean;
  } = {},
): Promise<AwardOneResult> {
  // Retired / never-shipped — no new awards (alreadyHad path still no-ops below).
  if (CATALOG_ONLY_MEDAL_IDS.has(medalId)) {
    const byRetiredKey = await ctx.db
      .query("user_medals")
      .withIndex("by_award_key", (q) =>
        q.eq("award_key", sanitizeAwardKey(opts.awardKey, userId, medalId)),
      )
      .unique();
    if (!byRetiredKey) {
      return {
        ok: false,
        awarded: false,
        alreadyHad: false,
        medalId,
        medal: null,
        vx_score: 0,
        sync_level: 1,
        pioneer: null,
        error: `Retired medal: ${medalId}`,
      };
    }
  }

  const awardKey = sanitizeAwardKey(opts.awardKey, userId, medalId);
  const defer = Boolean(opts.deferVxRecalc);

  const byKey = await ctx.db
    .query("user_medals")
    .withIndex("by_award_key", (q) => q.eq("award_key", awardKey))
    .unique();
  if (byKey) {
    // Batch defer path never reads `medal` on alreadyHad — skip catalog get
    // (Free-tier DB read on every re-import row).
    if (defer) {
      return {
        ok: true,
        awarded: false,
        alreadyHad: true,
        medalId,
        medal: null,
        vx_score: 0,
        sync_level: 1,
        pioneer: null as null,
      };
    }
    const cat = await getCatalogByMedalId(ctx, medalId);
    // Already owned — return current profile scores without catalog rescan.
    const profile = await ctx.db
      .query("profiles")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .unique();
    return {
      ok: true,
      awarded: false,
      alreadyHad: true,
      medalId,
      medal: cat ? mapCatalog(cat) : null,
      vx_score: profile?.vx_score ?? 0,
      sync_level: profile?.sync_level ?? 1,
      pioneer: null as null,
    };
  }

  let catalog = await getCatalogByMedalId(ctx, medalId);
  if (!catalog && isRaMedal(medalId) && opts.raTrophy) {
    catalog = await ensureRaCatalog(ctx, medalId, opts.raTrophy);
  }
  // System seed rows (streak ladder, etc.) — insert on first award if seed
  // catalog was never run after a release that added the id.
  if (!catalog) {
    catalog = await ensureSystemCatalog(ctx, medalId);
  }
  if (!catalog) {
    return {
      ok: false,
      awarded: false,
      alreadyHad: false,
      medalId,
      medal: null,
      vx_score: 0,
      sync_level: 1,
      pioneer: null,
      error: `Unknown medal: ${medalId}`,
    };
  }

  if (!isBountyMedal(medalId)) {
    const legacy = await ctx.db
      .query("user_medals")
      .withIndex("by_user_medal", (q) =>
        q.eq("userId", userId).eq("medal_id", medalId),
      )
      .first();
    if (legacy) {
      if (defer) {
        return {
          ok: true,
          awarded: false,
          alreadyHad: true,
          medalId,
          medal: mapCatalog(catalog),
          vx_score: 0,
          sync_level: 1,
          pioneer: null,
        };
      }
      const profile = await ctx.db
        .query("profiles")
        .withIndex("by_userId", (q) => q.eq("userId", userId))
        .unique();
      return {
        ok: true,
        awarded: false,
        alreadyHad: true,
        medalId,
        medal: mapCatalog(catalog),
        vx_score: profile?.vx_score ?? 0,
        sync_level: profile?.sync_level ?? 1,
        pioneer: null,
      };
    }
  }

  const unlockedAt = Date.now();
  await ctx.db.insert("user_medals", {
    userId,
    medal_id: medalId,
    award_key: awardKey,
    unlocked_at: unlockedAt,
  });

  if (isRaMedal(medalId) && opts.raTrophy) {
    const achId = raAchievementIdFromMedal(medalId);
    if (achId != null) {
      const existingTrophy = await ctx.db
        .query("user_trophies")
        .withIndex("by_user_ra", (q) =>
          q.eq("userId", userId).eq("ra_achievement_id", achId),
        )
        .unique();
      if (!existingTrophy) {
        await ctx.db.insert("user_trophies", {
          userId,
          game_id: opts.raTrophy.gameId
            ? String(opts.raTrophy.gameId).slice(0, 36)
            : null,
          ra_achievement_id: achId,
          title: String(opts.raTrophy.title || medalId).slice(0, 256),
          description: opts.raTrophy.description
            ? String(opts.raTrophy.description).slice(0, 1024)
            : null,
          badge_url: opts.raTrophy.badgeUrl
            ? String(opts.raTrophy.badgeUrl).slice(0, 2048)
            : null,
          points: Math.max(0, Math.floor(Number(opts.raTrophy.points) || 0)),
          unlocked_at: unlockedAt,
          is_hardcore: opts.raTrophy.hardcore !== false,
        });
      } else {
        // Backfill badge/game when an older import wrote the trophy without art.
        const patch: {
          badge_url?: string;
          game_id?: string;
        } = {};
        const nextBadge = opts.raTrophy.badgeUrl
          ? String(opts.raTrophy.badgeUrl).slice(0, 2048)
          : null;
        // Also rewrite mangled bare-name CDN paths (media…/85541) that 404 in browsers.
        if (
          nextBadge &&
          (!existingTrophy.badge_url ||
            isMangledRaBadgeUrlConvex(existingTrophy.badge_url))
        ) {
          patch.badge_url = nextBadge;
        }
        const nextGame = opts.raTrophy.gameId
          ? String(opts.raTrophy.gameId).slice(0, 36)
          : null;
        if (nextGame && !existingTrophy.game_id) {
          patch.game_id = nextGame;
        }
        if (Object.keys(patch).length > 0) {
          await ctx.db.patch(existingTrophy._id, patch);
        }
      }
    }
  }

  if (defer) {
    return {
      ok: true,
      awarded: true,
      alreadyHad: false,
      medalId,
      medal: mapCatalog(catalog),
      vx_score: 0,
      sync_level: 1,
      pioneer: null,
    };
  }

  const ownedAfter = await listOwned(ctx, userId);
  const scores = await writeVx(ctx, userId, ownedAfter);

  let pioneer: { awarded: boolean; alreadyHad: boolean; medalId: string } | null =
    null;
  if (
    !opts.skipPioneerCheck &&
    medalId !== PIONEER_MEDAL_ID &&
    !isBountyMedal(medalId) &&
    !isRaMedal(medalId)
  ) {
    const needed = await countNonApexSystemNeeded(ctx);
    const have = countSystemUnlocked(ownedAfter);
    if (needed > 0 && have >= needed) {
      const p = await awardOne(ctx, userId, PIONEER_MEDAL_ID, {
        skipPioneerCheck: true,
      });
      pioneer = {
        awarded: p.awarded,
        alreadyHad: p.alreadyHad,
        medalId: PIONEER_MEDAL_ID,
      };
      const afterPioneer = await listOwned(ctx, userId);
      const rescored = await writeVx(ctx, userId, afterPioneer);
      return {
        ok: true,
        awarded: true,
        alreadyHad: false,
        medalId,
        medal: mapCatalog(catalog),
        vx_score: rescored.vx_score,
        sync_level: rescored.sync_level,
        pioneer,
      };
    }
  }

  return {
    ok: true,
    awarded: true,
    alreadyHad: false,
    medalId,
    medal: mapCatalog(catalog),
    vx_score: scores.vx_score,
    sync_level: scores.sync_level,
    pioneer,
  };
}

/**
 * Idempotent seed of system + bounty catalog rows.
 * Inserts missing ids; soft-patches tier/vx only when they drift from
 * MEDAL_TIER_VX (keeps Free-tier writes bounded — skip when already aligned).
 */
export const seedCatalog = mutation({
  args: {},
  returns: v.object({
    inserted: v.number(),
    patched: v.number(),
    total: v.number(),
  }),
  handler: async (ctx) => {
    let inserted = 0;
    let patched = 0;
    for (const m of SYSTEM_MEDALS_SEED) {
      const wantVx = vxForTier(m.tier);
      const existing = await getCatalogByMedalId(ctx, m.id);
      if (existing) {
        if (
          existing.tier !== m.tier ||
          Number(existing.vx_value) !== wantVx ||
          existing.title !== m.title ||
          existing.description !== m.description ||
          existing.icon_name !== m.icon_name
        ) {
          await ctx.db.patch(existing._id, {
            tier: m.tier,
            vx_value: wantVx,
            title: m.title,
            description: m.description,
            icon_name: m.icon_name,
            is_secret: m.is_secret,
          });
          patched += 1;
        }
        continue;
      }
      await ctx.db.insert("medals_catalog", {
        medalId: m.id,
        unlock_type: m.unlock_type,
        game_id: m.game_id,
        title: m.title,
        description: m.description,
        tier: m.tier,
        vx_value: wantVx,
        icon_name: m.icon_name,
        is_secret: m.is_secret,
      });
      inserted += 1;
    }
    return { inserted, patched, total: SYSTEM_MEDALS_SEED.length };
  },
});

/**
 * Viewer-scoped catalog for Profile / Medals / Compare.
 * Never scan the global `medals_catalog` table (RA upserts grow it and used
 * to leak other users' `ra-*` defs into every subscriber). Always returns
 * SYSTEM_MEDALS_SEED; when signed in, also returns catalog rows for the
 * viewer's owned medals + trophy-backed RA titles so unlocks keep real
 * names/tiers without a take(2000) fan-out.
 */
export const listCatalog = query({
  args: {},
  returns: v.array(catalogEntryValidator),
  handler: async (ctx) => {
    const byId = new Map<string, ReturnType<typeof mapCatalog>>();

    // System seed first — LOCKED / System OS never depend on a table scan.
    // Prefer seed title/tier/vx so ladder renames win over drifted DB rows.
    for (const m of SYSTEM_MEDALS_SEED) {
      byId.set(m.id, {
        id: m.id,
        unlock_type: m.unlock_type,
        game_id: m.game_id,
        title: m.title,
        description: m.description,
        tier: m.tier,
        vx_value: vxForTier(m.tier),
        icon_name: m.icon_name,
        is_secret: m.is_secret,
      });
    }

    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return Array.from(byId.values());
    }
    const me = userId as Id<"users">;

    const owned = await ctx.db
      .query("user_medals")
      .withIndex("by_user", (q) => q.eq("userId", me))
      .take(1000);

    for (const row of owned) {
      const medalId = row.medal_id;
      if (!medalId || byId.has(medalId)) continue;
      const cat = await ctx.db
        .query("medals_catalog")
        .withIndex("by_medalId", (q) => q.eq("medalId", medalId))
        .unique();
      if (cat) {
        byId.set(cat.medalId, mapCatalog(cat));
        continue;
      }
      // Owned but catalog row missing — typed stub so unlocks still paint.
      if (isRaMedal(medalId)) {
        byId.set(medalId, {
          id: medalId,
          unlock_type: "game",
          game_id: null,
          title: `Achievement ${medalId.replace(/^ra-/, "")}`,
          description: "RetroAchievements hardcore unlock",
          tier: "standard",
          vx_value: vxForTier("standard"),
          icon_name: "ra",
          is_secret: false,
        });
      }
    }

    // Heal RA titles/tiers from trophies (and fill any trophy-only unlocks).
    // Profile/Compare also synthesize from trophies client-side; hub needs
    // real names here so listCatalog alone stays complete for owned RA.
    const trophies = await ctx.db
      .query("user_trophies")
      .withIndex("by_user", (q) => q.eq("userId", me))
      .take(1000);
    for (const t of trophies) {
      const id = `ra-${t.ra_achievement_id}`;
      const existing = byId.get(id);
      if (existing) {
        const stubTitle = /^Achievement \d+$/i.test(existing.title);
        if (!stubTitle) continue;
        const tier = tierForRaPoints(t.points);
        byId.set(id, {
          ...existing,
          title: t.title || existing.title,
          description: t.description || existing.description,
          game_id: t.game_id ?? existing.game_id,
          tier,
          vx_value: vxForTier(tier),
        });
        continue;
      }
      const cat = await ctx.db
        .query("medals_catalog")
        .withIndex("by_medalId", (q) => q.eq("medalId", id))
        .unique();
      if (cat) {
        byId.set(id, mapCatalog(cat));
        continue;
      }
      const tier = tierForRaPoints(t.points);
      byId.set(id, {
        id,
        unlock_type: "game",
        game_id: t.game_id,
        title: t.title || `Achievement ${t.ra_achievement_id}`,
        description: t.description || "RetroAchievements hardcore unlock",
        tier,
        vx_value: vxForTier(tier),
        icon_name: "ra",
        is_secret: false,
      });
    }

    return Array.from(byId.values());
  },
});

export const listMine = query({
  args: {},
  returns: v.array(userMedalValidator),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    const rows = await ctx.db
      .query("user_medals")
      .withIndex("by_user", (q) => q.eq("userId", userId as Id<"users">))
      .take(1000);
    return rows.map((r) => ({
      id: r._id,
      user_id: r.userId,
      medal_id: r.medal_id,
      unlocked_at: new Date(r.unlocked_at).toISOString(),
      award_key: r.award_key,
    }));
  },
});

export const listForUser = query({
  args: { userId: v.id("users") },
  returns: v.array(userMedalValidator),
  handler: async (ctx, args) => {
    const rows = await ctx.db
      .query("user_medals")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .take(1000);
    return rows.map((r) => ({
      id: r._id,
      user_id: r.userId,
      medal_id: r.medal_id,
      unlocked_at: new Date(r.unlocked_at).toISOString(),
      award_key: r.award_key,
    }));
  },
});

const trophyRowValidator = v.object({
  id: v.id("user_trophies"),
  user_id: v.id("users"),
  game_id: v.union(v.string(), v.null()),
  ra_achievement_id: v.number(),
  title: v.string(),
  description: v.union(v.string(), v.null()),
  badge_url: v.union(v.string(), v.null()),
  points: v.number(),
  unlocked_at: v.string(),
  is_hardcore: v.boolean(),
});

function healBadgeUrlConvex(badgeUrl: string | null | undefined): string | null {
  if (!badgeUrl) return null;
  const raw = badgeUrl.trim();
  if (!raw) return null;
  if (isMangledRaBadgeUrlConvex(raw)) {
    const id = raw
      .replace(/^https?:\/\/[^/]+\/+/i, "")
      .replace(/^\/+/, "")
      .replace(/\.png$/i, "");
    if (/^\d+(_lock)?$/i.test(id)) {
      return `https://media.retroachievements.org/Badge/${id}.png`;
    }
  }
  if (/^https?:\/\//i.test(raw)) return raw;
  if (/^\/?Badge\//i.test(raw)) {
    const path = raw.startsWith("/") ? raw : `/${raw}`;
    return `https://media.retroachievements.org${path}`;
  }
  if (/^\d+(_lock)?(\.png)?$/i.test(raw)) {
    const id = raw.replace(/\.png$/i, "");
    return `https://media.retroachievements.org/Badge/${id}.png`;
  }
  return raw;
}

function mapTrophyRow(r: Doc<"user_trophies">) {
  return {
    id: r._id,
    user_id: r.userId,
    game_id: r.game_id,
    ra_achievement_id: r.ra_achievement_id,
    title: r.title,
    description: r.description,
    // Read-path heal — no write. Clients still get a paintable Badge CDN URL.
    badge_url: healBadgeUrlConvex(r.badge_url) ?? r.badge_url,
    points: r.points,
    unlocked_at: new Date(r.unlocked_at).toISOString(),
    is_hardcore: r.is_hardcore,
  };
}

export const listMyTrophies = query({
  args: {},
  returns: v.array(trophyRowValidator),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    const rows = await ctx.db
      .query("user_trophies")
      .withIndex("by_user", (q) => q.eq("userId", userId as Id<"users">))
      .take(1000);
    return rows.map(mapTrophyRow);
  },
});

/** Public peer RA trophies (for profile medals chrome). */
export const listTrophiesForUser = query({
  args: { userId: v.id("users") },
  returns: v.array(trophyRowValidator),
  handler: async (ctx, args) => {
    const rows = await ctx.db
      .query("user_trophies")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .take(1000);
    return rows.map(mapTrophyRow);
  },
});

/** Server-trusted medal unlock — clients never write VX/sync themselves. */
export const awardMedal = mutation({
  args: {
    medalId: v.string(),
    awardKey: v.optional(v.string()),
    raTrophy: v.optional(
      v.object({
        title: v.string(),
        description: v.optional(v.string()),
        points: v.number(),
        badgeUrl: v.optional(v.union(v.string(), v.null())),
        hardcore: v.optional(v.boolean()),
        gameId: v.optional(v.union(v.string(), v.null())),
        isSecret: v.optional(v.boolean()),
      }),
    ),
  },
  returns: awardResultValidator,
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return {
        ok: false,
        awarded: false,
        alreadyHad: false,
        medalId: args.medalId,
        medal: null,
        vx_score: 0,
        sync_level: 1,
        pioneer: null,
        error: "Not authenticated",
      };
    }
    return await awardOne(ctx, userId as Id<"users">, args.medalId.trim(), {
      awardKey: args.awardKey,
      raTrophy: args.raTrophy ?? null,
    });
  },
});

const raBatchItem = v.object({
  achievementId: v.number(),
  title: v.string(),
  description: v.optional(v.string()),
  points: v.number(),
  badgeUrl: v.optional(v.union(v.string(), v.null())),
  gameId: v.optional(v.union(v.string(), v.null())),
  hardcore: v.optional(v.boolean()),
});

/**
 * Import hardcore RA unlocks with award_key `ra:{id}:hc`.
 * Efficiency: deferVxRecalc on each row → one catalog map + one profile patch.
 * Recalc-safe on re-import (award_key unique → alreadyHad, 0 VX writes mid-loop).
 * When awarded===0 (all alreadyHad/skipped): early return — no catalog scan,
 * no profile patch, no reactive invalidation (Free-tier diff-before-write).
 */
const raHardcoreBatchResult = v.object({
  scanned: v.number(),
  awarded: v.number(),
  alreadyHad: v.number(),
  skipped: v.number(),
  vx_score: v.number(),
  sync_level: v.number(),
  awardedMedalIds: v.array(v.string()),
});

export const importRaHardcoreBatch = mutation({
  args: {
    items: v.array(raBatchItem),
  },
  returns: raHardcoreBatchResult,
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    return await runRaHardcoreBatch(ctx, userId as Id<"users">, args.items);
  },
});

async function runRaHardcoreBatch(
  ctx: MutationCtx,
  userId: Id<"users">,
  items: Array<{
    achievementId: number;
    title: string;
    description?: string;
    points: number;
    badgeUrl?: string | null;
    gameId?: string | null;
    hardcore?: boolean;
  }>,
) {
  let awarded = 0;
  let alreadyHad = 0;
  let skipped = 0;
  const awardedMedalIds: string[] = [];

  for (const item of items) {
    const achId = Math.floor(Number(item.achievementId));
    if (!Number.isFinite(achId) || achId <= 0 || item.hardcore === false) {
      skipped += 1;
      continue;
    }
    const medalId = `ra-${achId}`;
    const result = await awardOne(ctx, userId, medalId, {
      awardKey: `ra:${achId}:hc`,
      raTrophy: {
        title: item.title,
        description: item.description,
        points: item.points,
        badgeUrl: item.badgeUrl,
        hardcore: true,
        gameId: item.gameId ?? null,
      },
      skipPioneerCheck: true,
      deferVxRecalc: true,
    });
    if (result.awarded) {
      awarded += 1;
      awardedMedalIds.push(medalId);
    } else if (result.alreadyHad) alreadyHad += 1;
    else skipped += 1;
  }

  // Paint heal: older imports sometimes stored user_trophies without badge_url.
  // awardOne alreadyHad is read-only (defer), so backfill here with a hard cap
  // to protect Free-tier write budget (≤25 patches per batch).
  const BADGE_HEAL_CAP = 25;
  let badgeHealed = 0;
  for (const item of items) {
    if (badgeHealed >= BADGE_HEAL_CAP) break;
    const nextBadge = item.badgeUrl ? String(item.badgeUrl).slice(0, 2048) : "";
    if (!nextBadge) continue;
    const achId = Math.floor(Number(item.achievementId));
    if (!Number.isFinite(achId) || achId <= 0) continue;
    const trophy = await ctx.db
      .query("user_trophies")
      .withIndex("by_user_ra", (q) =>
        q.eq("userId", userId).eq("ra_achievement_id", achId),
      )
      .unique();
    if (!trophy) continue;
    const patch: { badge_url?: string; game_id?: string } = {};
    if (!trophy.badge_url || isMangledRaBadgeUrlConvex(trophy.badge_url)) {
      patch.badge_url = nextBadge;
    }
    const nextGame = item.gameId ? String(item.gameId).slice(0, 36) : "";
    if (nextGame && !trophy.game_id) patch.game_id = nextGame;
    if (Object.keys(patch).length === 0) continue;
    await ctx.db.patch(trophy._id, patch);
    badgeHealed += 1;
  }

  // Diff-before-write: no new unlocks → return current scores without VX recalc.
  if (awarded === 0) {
    const profile = await ctx.db
      .query("profiles")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .unique();
    return {
      scanned: items.length,
      awarded: 0,
      alreadyHad,
      skipped,
      vx_score: profile?.vx_score ?? 0,
      sync_level: profile?.sync_level ?? 1,
      awardedMedalIds,
    };
  }

  // Single VX heal: one catalog scan + one profile patch (writeVx no-ops if unchanged).
  const vxMap = await loadCatalogVxMap(ctx);
  const owned = await listOwned(ctx, userId);
  let scores = await writeVx(ctx, userId, owned, vxMap);

  await awardOne(ctx, userId, "sys_ra_linked", {
    skipPioneerCheck: true,
    deferVxRecalc: true,
  });
  const owned2 = await listOwned(ctx, userId);
  scores = await writeVx(ctx, userId, owned2, vxMap);

  return {
    scanned: items.length,
    awarded,
    alreadyHad,
    skipped,
    vx_score: scores.vx_score,
    sync_level: scores.sync_level,
    awardedMedalIds,
  };
}

/** Internal helper for raSync action — chunked batches, deferred VX. */
export const importRaHardcoreBatchInternal = internalMutation({
  args: {
    userId: v.id("users"),
    items: v.array(raBatchItem),
  },
  returns: raHardcoreBatchResult,
  handler: async (ctx, args) => {
    return await runRaHardcoreBatch(ctx, args.userId, args.items);
  },
});

/**
 * Align medals_catalog.vx_value to MEDAL_TIER_VX[tier] (system, bounty, RA),
 * then rescore profiles from owned medals. Idempotent; confirm string required.
 */
export const healCatalogTierVx = mutation({
  args: { confirm: v.literal("heal-tier-vx") },
  returns: v.object({
    catalogPatched: v.number(),
    catalogScanned: v.number(),
    profilesRescored: v.number(),
  }),
  handler: async (ctx, args) => {
    void args;
    const rows = await ctx.db.query("medals_catalog").take(2000);
    let catalogPatched = 0;
    for (const row of rows) {
      const want = vxForTier(row.tier);
      if (Number(row.vx_value) === want) continue;
      await ctx.db.patch(row._id, { vx_value: want });
      catalogPatched += 1;
    }
    const vxMap = await loadCatalogVxMap(ctx);
    const profiles = await ctx.db.query("profiles").take(500);
    let profilesRescored = 0;
    for (const profile of profiles) {
      const owned = await listOwned(ctx, profile.userId);
      if (owned.length === 0) continue;
      await writeVx(ctx, profile.userId, owned, vxMap);
      profilesRescored += 1;
    }
    return {
      catalogPatched,
      catalogScanned: rows.length,
      profilesRescored,
    };
  },
});
