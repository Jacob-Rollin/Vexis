/**
 * awardMedal — idempotent server-trusted Medal unlock for Vexis.
 *
 * Body JSON: { "medalId": "sys_first_boot" }
 * Env: APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID, APPWRITE_API_KEY, APPWRITE_DATABASE_ID
 */
import { Client, Databases, ID, Query } from "node-appwrite";

const DATABASE_ID = process.env.APPWRITE_DATABASE_ID || "vexis";
const COL_CATALOG = "medals_catalog";
const COL_USER_MEDALS = "user_medals";
const COL_PROFILES = "profiles";
const PIONEER_ID = "sys_vexis_pioneer";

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

async function findExisting(databases, userId, medalId) {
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

async function loadCatalogMap(databases) {
  const all = await databases.listDocuments(DATABASE_ID, COL_CATALOG, [
    Query.limit(500),
  ]);
  const map = new Map();
  for (const doc of all.documents) {
    map.set(doc.$id, doc);
  }
  return map;
}

/** Sum catalog.vx_value for every unlocked user_medal (source of truth). */
async function sumUnlockedVx(databases, userId, catalogMap) {
  const owned = await listUserMedalDocs(databases, userId);
  const map = catalogMap ?? (await loadCatalogMap(databases));
  let total = 0;
  for (const doc of owned) {
    const cat = map.get(doc.medal_id);
    if (cat) total += Number(cat.vx_value ?? 0);
  }
  return total;
}

async function writeVxFromMedals(databases, profile, userId, catalogMap) {
  if (!profile) return profile;
  const nextVx = await sumUnlockedVx(databases, userId, catalogMap);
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

async function countSystemUnlocked(databases, userId) {
  // Count non-pioneer system medals unlocked for this user.
  const docs = await listUserMedalDocs(databases, userId);
  return docs.filter((d) => d.medal_id !== PIONEER_ID).length;
}

async function countNonApexSystemCatalog(databases, catalogMap) {
  const map = catalogMap ?? (await loadCatalogMap(databases));
  let n = 0;
  for (const doc of map.values()) {
    if (
      doc.unlock_type === "system" &&
      doc.$id !== PIONEER_ID &&
      doc.tier !== "apex"
    ) {
      n += 1;
    }
  }
  return n;
}

/**
 * Award one medal. Returns { awarded, alreadyHad, medal, userMedal, profile, pioneer? }
 * Always recalculates profiles.vx_score from the sum of unlocked medal vx_value.
 */
async function awardOne(databases, userId, medalId, opts = {}) {
  const { skipPioneerCheck = false, catalogMap: catalogMapOpt } = opts;
  const catalogMap = catalogMapOpt ?? (await loadCatalogMap(databases));

  const catalog = catalogMap.get(medalId) ?? (await loadCatalog(databases, medalId));
  if (!catalog) {
    const err = new Error(`Unknown medal: ${medalId}`);
    err.code = 404;
    throw err;
  }
  if (!catalogMap.has(medalId)) catalogMap.set(medalId, catalog);

  const existing = await findExisting(databases, userId, medalId);
  if (existing) {
    const profile = await loadProfile(databases, userId);
    // Heal stale vx_score even on idempotent re-award.
    const healed = await writeVxFromMedals(
      databases,
      profile,
      userId,
      catalogMap,
    );
    return {
      awarded: false,
      alreadyHad: true,
      medal: catalog,
      userMedal: existing,
      profile: healed,
    };
  }

  const unlockedAt = new Date().toISOString();
  const userMedal = await databases.createDocument(
    DATABASE_ID,
    COL_USER_MEDALS,
    ID.unique(),
    {
      user_id: userId,
      medal_id: medalId,
      unlocked_at: unlockedAt,
    },
    [`read("user:${userId}")`],
  );

  const profile = await loadProfile(databases, userId);
  const updatedProfile = await writeVxFromMedals(
    databases,
    profile,
    userId,
    catalogMap,
  );

  const result = {
    awarded: true,
    alreadyHad: false,
    medal: catalog,
    userMedal,
    profile: updatedProfile,
  };

  if (!skipPioneerCheck && medalId !== PIONEER_ID) {
    const needed = await countNonApexSystemCatalog(databases, catalogMap);
    const have = await countSystemUnlocked(databases, userId);
    if (needed > 0 && have >= needed) {
      const pioneer = await awardOne(databases, userId, PIONEER_ID, {
        skipPioneerCheck: true,
        catalogMap,
      });
      result.pioneer = pioneer;
    }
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

    const databases = makeDb();
    const result = await awardOne(databases, userId, medalId);

    log(
      `awardMedal user=${userId} medal=${medalId} awarded=${result.awarded} pioneer=${Boolean(result.pioneer?.awarded)}`,
    );

    return json(res, 200, {
      ok: true,
      awarded: result.awarded,
      alreadyHad: result.alreadyHad,
      medalId,
      medal: {
        id: result.medal.$id,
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
