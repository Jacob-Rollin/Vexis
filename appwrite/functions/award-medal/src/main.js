/**
 * awardMedal — idempotent server-trusted Medal unlock for Vexis.
 *
 * Body JSON: { "medalId": "sys_first_boot", "awardKey"?: "bounty-console-hopper:2025-12-02" }
 * Optional awardKey scopes idempotency (weekly bounties re-award the same catalog
 * medal each week without colliding). Defaults to `${userId}:${medalId}`.
 * Env: APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID, APPWRITE_API_KEY, APPWRITE_DATABASE_ID
 *
 * Free-tier note: avoid listing the entire medals_catalog on every execution.
 * Hydrate only the medal ids needed for VX sum + pioneer; warm-cache the map.
 */
import { Client, Databases, ID, Query } from "node-appwrite";

const DATABASE_ID = process.env.APPWRITE_DATABASE_ID || "vexis";
const COL_CATALOG = "medals_catalog";
const COL_USER_MEDALS = "user_medals";
const COL_PROFILES = "profiles";
const COL_TROPHIES = "user_trophies";
const PIONEER_ID = "sys_vexis_pioneer";
const CATALOG_CACHE_TTL_MS = 30 * 60 * 1000;

/** Dynamic RA achievement medals: medalId = `ra-{achievementId}`. */
function isRaMedal(medalId) {
  return /^ra-\d+$/.test(String(medalId || ""));
}

function raAchievementIdFromMedal(medalId) {
  const m = String(medalId || "").match(/^ra-(\d+)$/);
  return m ? Number(m[1]) : null;
}

function tierForRaPoints(points) {
  const n = Number(points) || 0;
  if (n >= 50) return "elite";
  if (n >= 25) return "enhanced";
  if (n >= 10) return "standard";
  return "standard";
}

/** @type {{ at: number, map: Map<string, any>, nonApexSystemCount: number } | null} */
let catalogWarm = null;

/**
 * Warm-container memo for alreadyHad awardKeys. Old desktop builds without the
 * client session gate can still fire thousands of Function executions for the
 * same owned medals; after the first findExisting hit, repeats cost 0 DB reads
 * until the container recycles or the TTL expires.
 */
/** @type {Map<string, number>} */
const alreadyHadWarm = new Map();
const ALREADY_HAD_WARM_TTL_MS = 10 * 60 * 1000;

function rememberAlreadyHad(awardKey) {
  alreadyHadWarm.set(String(awardKey), Date.now());
  // Bound memory — drop oldest half when large.
  if (alreadyHadWarm.size > 2000) {
    const cutoff = Date.now() - ALREADY_HAD_WARM_TTL_MS;
    for (const [k, at] of alreadyHadWarm) {
      if (at < cutoff) alreadyHadWarm.delete(k);
    }
    if (alreadyHadWarm.size > 2000) {
      let i = 0;
      for (const k of alreadyHadWarm.keys()) {
        alreadyHadWarm.delete(k);
        if (++i > 1000) break;
      }
    }
  }
}

function wasAlreadyHadRecently(awardKey) {
  const at = alreadyHadWarm.get(String(awardKey));
  if (at == null) return false;
  if (Date.now() - at > ALREADY_HAD_WARM_TTL_MS) {
    alreadyHadWarm.delete(String(awardKey));
    return false;
  }
  return true;
}

function isBountyMedal(medalId) {
  return String(medalId || "").startsWith("bounty-");
}

function defaultAwardKey(userId, medalId) {
  return `${userId}:${medalId}`;
}

function sanitizeAwardKey(raw, userId, medalId) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return defaultAwardKey(userId, medalId);
  // award_key is globally unique — always scope to this user so one
  // dogfooder's weekly claim cannot shadow another's (SCHEMA: user prefix).
  const uid = String(userId || "").trim();
  const scoped =
    uid && !trimmed.startsWith(`${uid}:`) ? `${uid}:${trimmed}` : trimmed;
  // Keep keys compact for string(128) attr + unique index.
  return scoped.slice(0, 120);
}

function syncLevel(vx) {
  return Math.floor(Number(vx) / 250) + 1;
}

function json(res, statusCode, body) {
  return res.json(body, statusCode);
}

function parseBody(req) {
  if (!req.body) return {};
  if (typeof req.body === "object" && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  const raw =
    typeof req.body === "string"
      ? req.body
      : Buffer.isBuffer(req.body)
        ? req.body.toString("utf8")
        : String(req.body ?? "");
  if (!raw.trim()) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function makeDb() {
  const endpoint = process.env.APPWRITE_ENDPOINT;
  const project = process.env.APPWRITE_PROJECT_ID;
  const key = process.env.APPWRITE_API_KEY;
  if (!endpoint || !project || !key) {
    throw new Error("Missing APPWRITE_ENDPOINT / PROJECT_ID / API_KEY");
  }
  const client = new Client()
    .setEndpoint(endpoint)
    .setProject(project)
    .setKey(key);
  return new Databases(client);
}

async function findExistingByAwardKey(databases, userId, awardKey) {
  try {
    const list = await databases.listDocuments(DATABASE_ID, COL_USER_MEDALS, [
      Query.equal("award_key", awardKey),
      Query.equal("user_id", userId),
      Query.limit(1),
    ]);
    return list.documents[0] ?? null;
  } catch {
    // award_key attr missing on older Cloud — fall through.
    return null;
  }
}

async function findExisting(databases, userId, medalId, awardKey) {
  if (awardKey) {
    const byKey = await findExistingByAwardKey(databases, userId, awardKey);
    if (byKey) return byKey;
  }
  // Legacy path (pre-award_key) — one row per user+medal for non-bounty medals.
  if (isBountyMedal(medalId) && awardKey) {
    return null;
  }
  const list = await databases.listDocuments(DATABASE_ID, COL_USER_MEDALS, [
    Query.equal("user_id", userId),
    Query.equal("medal_id", medalId),
    Query.limit(1),
  ]);
  return list.documents[0] ?? null;
}

async function loadCatalog(databases, medalId) {
  try {
    return await databases.getDocument(DATABASE_ID, COL_CATALOG, medalId);
  } catch {
    return null;
  }
}

async function loadProfile(databases, userId) {
  try {
    return await databases.getDocument(DATABASE_ID, COL_PROFILES, userId);
  } catch {
    const list = await databases.listDocuments(DATABASE_ID, COL_PROFILES, [
      Query.equal("user_id", userId),
      Query.limit(1),
    ]);
    return list.documents[0] ?? null;
  }
}

async function listUserMedalDocs(databases, userId) {
  const list = await databases.listDocuments(DATABASE_ID, COL_USER_MEDALS, [
    Query.equal("user_id", userId),
    Query.limit(500),
  ]);
  return list.documents;
}

function countNonApexSystemFromMap(map) {
  let n = 0;
  for (const doc of map.values()) {
    if (
      doc.unlock_type === "system" &&
      doc.$id !== PIONEER_ID &&
      doc.tier !== "apex" &&
      !isBountyMedal(doc.$id)
    ) {
      n += 1;
    }
  }
  return n;
}

async function loadFullCatalogMap(databases) {
  const all = await databases.listDocuments(DATABASE_ID, COL_CATALOG, [
    Query.limit(500),
  ]);
  const map = new Map();
  for (const doc of all.documents) {
    map.set(doc.$id, doc);
  }
  catalogWarm = {
    at: Date.now(),
    map,
    nonApexSystemCount: countNonApexSystemFromMap(map),
  };
  return map;
}

function readWarmCatalogMap() {
  if (!catalogWarm) return null;
  if (Date.now() - catalogWarm.at > CATALOG_CACHE_TTL_MS) {
    catalogWarm = null;
    return null;
  }
  return catalogWarm.map;
}

/** Fetch only missing medal catalog docs (chunked `$id` equal). */
async function hydrateCatalogEntries(databases, medalIds, catalogMap) {
  const missing = [
    ...new Set(
      medalIds
        .map((id) => String(id || "").trim())
        .filter((id) => id && !catalogMap.has(id)),
    ),
  ];
  for (let i = 0; i < missing.length; i += 50) {
    const chunk = missing.slice(i, i + 50);
    try {
      const list = await databases.listDocuments(DATABASE_ID, COL_CATALOG, [
        Query.equal("$id", chunk),
        Query.limit(chunk.length),
      ]);
      for (const doc of list.documents) {
        catalogMap.set(doc.$id, doc);
      }
    } catch {
      for (const id of chunk) {
        if (catalogMap.has(id)) continue;
        const doc = await loadCatalog(databases, id);
        if (doc) catalogMap.set(doc.$id, doc);
      }
    }
  }
  return catalogMap;
}

/** Sum catalog.vx_value for every unlocked user_medal (source of truth). */
async function sumUnlockedVx(databases, userId, catalogMap, ownedDocs) {
  const owned = ownedDocs ?? (await listUserMedalDocs(databases, userId));
  await hydrateCatalogEntries(
    databases,
    owned.map((d) => d.medal_id),
    catalogMap,
  );
  let total = 0;
  for (const doc of owned) {
    const cat = catalogMap.get(doc.medal_id);
    if (cat) total += Number(cat.vx_value ?? 0);
  }
  return total;
}

async function writeVxFromMedals(
  databases,
  profile,
  userId,
  catalogMap,
  ownedDocs,
) {
  if (!profile) return profile;
  const nextVx = await sumUnlockedVx(
    databases,
    userId,
    catalogMap,
    ownedDocs,
  );
  const nextSync = syncLevel(nextVx);
  if (
    Number(profile.vx_score ?? 0) === nextVx &&
    Number(profile.sync_level ?? 1) === nextSync
  ) {
    return profile;
  }
  return databases.updateDocument(DATABASE_ID, COL_PROFILES, profile.$id, {
    vx_score: nextVx,
    sync_level: nextSync,
  });
}

function countSystemUnlocked(ownedDocs) {
  const seen = new Set();
  for (const d of ownedDocs) {
    const id = String(d.medal_id || "");
    if (!id || id === PIONEER_ID || isBountyMedal(id)) continue;
    seen.add(id);
  }
  return seen.size;
}

async function countNonApexSystemCatalog(databases, catalogMap) {
  if (
    catalogWarm &&
    Date.now() - catalogWarm.at <= CATALOG_CACHE_TTL_MS &&
    typeof catalogWarm.nonApexSystemCount === "number" &&
    catalogWarm.nonApexSystemCount > 0
  ) {
    return catalogWarm.nonApexSystemCount;
  }
  // Pioneer threshold needs a full catalog once per warm container.
  const map = await loadFullCatalogMap(databases);
  for (const [k, v] of map) {
    catalogMap.set(k, v);
  }
  return catalogWarm.nonApexSystemCount;
}

/**
 * Award one medal. Returns { awarded, alreadyHad, medal, userMedal, profile, pioneer? }
 * Always recalculates profiles.vx_score from the sum of unlocked medal vx_value.
 */
/**
 * Ensure a medals_catalog row exists for an RA achievement (upsert by $id).
 * vx_value mirrors RA points so Game Details “+N VX” becomes real VX.
 */
async function ensureRaCatalog(databases, medalId, raTrophy, catalogMap) {
  let catalog = catalogMap.get(medalId) ?? (await loadCatalog(databases, medalId));
  if (catalog) {
    catalogMap.set(medalId, catalog);
    return catalog;
  }
  const points = Math.max(0, Math.floor(Number(raTrophy?.points ?? 0) || 0));
  const title = String(raTrophy?.title || `RA Achievement ${medalId}`).slice(
    0,
    128,
  );
  const description = String(raTrophy?.description || "RetroAchievements unlock")
    .slice(0, 512);
  const payload = {
    unlock_type: "game",
    title,
    description,
    tier: tierForRaPoints(points),
    vx_value: points,
    icon_name: "ra",
    is_secret: Boolean(raTrophy?.isSecret),
  };
  if (raTrophy?.gameId) {
    payload.game_id = String(raTrophy.gameId).slice(0, 36);
  }
  try {
    catalog = await databases.createDocument(
      DATABASE_ID,
      COL_CATALOG,
      medalId,
      payload,
    );
  } catch (err) {
    // Race / already exists — re-read.
    catalog = await loadCatalog(databases, medalId);
    if (!catalog) throw err;
  }
  catalogMap.set(medalId, catalog);
  return catalog;
}

async function writeUserTrophy(databases, userId, medalId, raTrophy) {
  const achId = raAchievementIdFromMedal(medalId);
  if (achId == null || !raTrophy) return;
  try {
    // Idempotent-ish: look for existing trophy for this achievement.
    const existing = await databases.listDocuments(DATABASE_ID, COL_TROPHIES, [
      Query.equal("user_id", userId),
      Query.equal("ra_achievement_id", achId),
      Query.limit(1),
    ]);
    if (existing.documents[0]) return existing.documents[0];
  } catch {
    // Collection / attrs may be missing on older Cloud — skip quietly.
    return null;
  }
  try {
    return await databases.createDocument(
      DATABASE_ID,
      COL_TROPHIES,
      ID.unique(),
      {
        user_id: userId,
        game_id: raTrophy.gameId ? String(raTrophy.gameId).slice(0, 36) : null,
        ra_achievement_id: achId,
        title: String(raTrophy.title || medalId).slice(0, 256),
        description: String(raTrophy.description || "").slice(0, 1024),
        badge_url: raTrophy.badgeUrl
          ? String(raTrophy.badgeUrl).slice(0, 2048)
          : null,
        points: Math.max(0, Math.floor(Number(raTrophy.points ?? 0) || 0)),
        unlocked_at: new Date().toISOString(),
        is_hardcore: raTrophy.hardcore !== false,
      },
      // Showcase-readable: Friend Profile lists peer trophies for RA badge art.
      [`read("users")`],
    );
  } catch {
    return null;
  }
}

async function awardOne(databases, userId, medalId, opts = {}) {
  const {
    skipPioneerCheck = false,
    catalogMap: catalogMapOpt,
    awardKey: awardKeyOpt,
    ownedDocs: ownedDocsOpt,
    raTrophy = null,
  } = opts;

  const catalogMap = catalogMapOpt ?? new Map();
  const warm = readWarmCatalogMap();
  if (warm) {
    for (const [k, v] of warm) {
      if (!catalogMap.has(k)) catalogMap.set(k, v);
    }
  }

  const awardKey = sanitizeAwardKey(awardKeyOpt, userId, medalId);

  // Repeat alreadyHad in this warm container → 0 Appwrite reads (no catalog
  // get, no user_medals list, no profile get). Clients ignore profile here.
  if (wasAlreadyHadRecently(awardKey)) {
    const cached = catalogMap.get(medalId) ?? null;
    return {
      awarded: false,
      alreadyHad: true,
      medal: cached ?? { $id: medalId },
      userMedal: null,
      profile: null,
    };
  }

  let catalog = catalogMap.get(medalId) ?? null;
  if (!catalog) {
    catalog = await loadCatalog(databases, medalId);
    if (catalog) catalogMap.set(medalId, catalog);
  }
  if (!catalog && isRaMedal(medalId) && raTrophy) {
    catalog = await ensureRaCatalog(databases, medalId, raTrophy, catalogMap);
  }
  if (!catalog) {
    const err = new Error(`Unknown medal: ${medalId}`);
    err.code = 404;
    throw err;
  }

  const existing = await findExisting(databases, userId, medalId, awardKey);

  if (existing) {
    // alreadyHad hot path — do NOT list all user_medals, recalculate VX, or
    // loadProfile (each stormed execution was ~1 profiles GET in Usage).
    rememberAlreadyHad(awardKey);
    return {
      awarded: false,
      alreadyHad: true,
      medal: catalog,
      userMedal: existing,
      profile: null,
    };
  }

  // One user_medals list per NEW award — reused for VX sum + pioneer count.
  const ownedDocs =
    ownedDocsOpt ?? (await listUserMedalDocs(databases, userId));

  const unlockedAt = new Date().toISOString();
  const payload = {
    user_id: userId,
    medal_id: medalId,
    unlocked_at: unlockedAt,
    award_key: awardKey,
  };

  let userMedal;
  try {
    userMedal = await databases.createDocument(
      DATABASE_ID,
      COL_USER_MEDALS,
      ID.unique(),
      payload,
      // Showcase-readable: friends must list peer unlocks on Friend Profile.
      // Owner-only read hid RA/system medals that game page still showed via RA API.
      [`read("users")`],
    );
  } catch (err) {
    // Older Cloud without award_key — retry without it (bounty week re-awards need migrate).
    const msg = String(err?.message || err);
    if (/award_key|unknown attribute/i.test(msg)) {
      delete payload.award_key;
      userMedal = await databases.createDocument(
        DATABASE_ID,
        COL_USER_MEDALS,
        ID.unique(),
        payload,
        [`read("users")`],
      );
    } else if (/unique|already exists|conflict|duplicate/i.test(msg)) {
      // Race or unique (user_id, medal_id) still present — treat as alreadyHad.
      const raced = await findExisting(databases, userId, medalId, awardKey);
      if (raced) {
        rememberAlreadyHad(awardKey);
        return {
          awarded: false,
          alreadyHad: true,
          medal: catalog,
          userMedal: raced,
          profile: null,
        };
      }
      throw err;
    } else {
      throw err;
    }
  }

  if (isRaMedal(medalId) && raTrophy) {
    await writeUserTrophy(databases, userId, medalId, raTrophy);
  }

  const ownedAfter = [...ownedDocs, userMedal];
  const profile = await loadProfile(databases, userId);
  const updatedProfile = await writeVxFromMedals(
    databases,
    profile,
    userId,
    catalogMap,
    ownedAfter,
  );

  const result = {
    awarded: true,
    alreadyHad: false,
    medal: catalog,
    userMedal,
    profile: updatedProfile,
  };

  // RA cheevos are game trophies — never count toward Vexis Pioneer.
  if (
    !skipPioneerCheck &&
    medalId !== PIONEER_ID &&
    !isBountyMedal(medalId) &&
    !isRaMedal(medalId)
  ) {
    const needed = await countNonApexSystemCatalog(databases, catalogMap);
    const have = countSystemUnlocked(ownedAfter);
    if (needed > 0 && have >= needed) {
      const pioneer = await awardOne(databases, userId, PIONEER_ID, {
        skipPioneerCheck: true,
        catalogMap,
        ownedDocs: ownedAfter,
      });
      result.pioneer = pioneer;
    }
  }

  // Persist warm map for subsequent awards in this warm Function container.
  if (
    !catalogWarm ||
    Date.now() - catalogWarm.at > CATALOG_CACHE_TTL_MS ||
    catalogMap.size >= catalogWarm.map.size
  ) {
    catalogWarm = {
      at: Date.now(),
      map: new Map(catalogMap),
      nonApexSystemCount:
        catalogWarm?.nonApexSystemCount ??
        countNonApexSystemFromMap(catalogMap),
    };
  }

  return result;
}

export default async ({ req, res, log, error }) => {
  try {
    if (req.method === "GET" || req.method === "HEAD") {
      return json(res, 200, { ok: true, function: "awardMedal" });
    }

    const userId =
      req.headers["x-appwrite-user-id"] ||
      req.headers["X-Appwrite-User-Id"] ||
      "";
    if (!userId) {
      return json(res, 401, { error: "Unauthorized — sign in required" });
    }

    const body = parseBody(req);
    const medalId = String(body.medalId || body.medal_id || "").trim();
    if (!medalId) {
      return json(res, 400, { error: "medalId is required" });
    }
    const awardKeyRaw = body.awardKey || body.award_key || "";
    const awardKey = sanitizeAwardKey(awardKeyRaw, userId, medalId);
    const raTrophyRaw = body.raTrophy || body.ra_trophy || null;
    const raTrophy =
      raTrophyRaw && typeof raTrophyRaw === "object"
        ? {
            title: raTrophyRaw.title,
            description: raTrophyRaw.description,
            points: raTrophyRaw.points,
            badgeUrl: raTrophyRaw.badgeUrl || raTrophyRaw.badge_url,
            hardcore: raTrophyRaw.hardcore !== false,
            gameId: raTrophyRaw.gameId || raTrophyRaw.game_id || null,
            isSecret: Boolean(raTrophyRaw.isSecret || raTrophyRaw.is_secret),
          }
        : null;

    if (isRaMedal(medalId) && !raTrophy) {
      return json(res, 400, {
        error: "raTrophy payload is required for RA achievement medals",
      });
    }

    const databases = makeDb();
    const result = await awardOne(databases, userId, medalId, {
      awardKey,
      raTrophy,
    });

    log(
      `awardMedal user=${userId} medal=${medalId} key=${awardKey} awarded=${result.awarded} pioneer=${Boolean(result.pioneer?.awarded)}`,
    );

    return json(res, 200, {
      ok: true,
      awarded: result.awarded,
      alreadyHad: result.alreadyHad,
      medalId,
      awardKey,
      medal: {
        id: result.medal.$id,
        unlock_type: result.medal.unlock_type || "system",
        game_id: result.medal.game_id ?? null,
        title: result.medal.title,
        description: result.medal.description,
        tier: result.medal.tier,
        vx_value: result.medal.vx_value,
        icon_name: result.medal.icon_name,
        is_secret: result.medal.is_secret,
      },
      userMedal: {
        id: result.userMedal.$id,
        unlocked_at: result.userMedal.unlocked_at,
      },
      vx_score: result.profile?.vx_score ?? 0,
      sync_level: result.profile?.sync_level ?? 1,
      pioneer: result.pioneer
        ? {
            awarded: result.pioneer.awarded,
            alreadyHad: result.pioneer.alreadyHad,
            medalId: PIONEER_ID,
            medal: result.pioneer.medal
              ? {
                  id: result.pioneer.medal.$id,
                  unlock_type: result.pioneer.medal.unlock_type || "system",
                  game_id: result.pioneer.medal.game_id ?? null,
                  title: result.pioneer.medal.title,
                  description: result.pioneer.medal.description,
                  tier: result.pioneer.medal.tier,
                  vx_value: result.pioneer.medal.vx_value,
                  icon_name: result.pioneer.medal.icon_name,
                  is_secret: result.pioneer.medal.is_secret,
                }
              : null,
            vx_score: result.pioneer.profile?.vx_score,
            sync_level: result.pioneer.profile?.sync_level,
          }
        : null,
    });
  } catch (err) {
    error(String(err?.message || err));
    const code = err?.code === 404 ? 404 : 500;
    return json(res, code, { error: String(err?.message || err) });
  }
};
