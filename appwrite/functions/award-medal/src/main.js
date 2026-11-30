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

async function countSystemUnlocked(databases, userId) {
  // Count non-pioneer system medals unlocked for this user.
  const list = await databases.listDocuments(DATABASE_ID, COL_USER_MEDALS, [
    Query.equal("user_id", userId),
    Query.limit(100),
  ]);
  return list.documents.filter((d) => d.medal_id !== PIONEER_ID).length;
}

async function countNonApexSystemCatalog(databases) {
  const all = await databases.listDocuments(DATABASE_ID, COL_CATALOG, [
    Query.equal("unlock_type", "system"),
    Query.limit(100),
  ]);
  return all.documents.filter((d) => d.$id !== PIONEER_ID && d.tier !== "apex")
    .length;
}

/**
 * Award one medal. Returns { awarded, alreadyHad, medal, userMedal, profile, pioneer? }
 */
async function awardOne(databases, userId, medalId, opts = {}) {
  const { skipPioneerCheck = false } = opts;

  const catalog = await loadCatalog(databases, medalId);
  if (!catalog) {
    const err = new Error(`Unknown medal: ${medalId}`);
    err.code = 404;
    throw err;
  }

  const existing = await findExisting(databases, userId, medalId);
  if (existing) {
    const profile = await loadProfile(databases, userId);
    return {
      awarded: false,
      alreadyHad: true,
      medal: catalog,
      userMedal: existing,
      profile,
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
  let updatedProfile = profile;
  if (profile) {
    const nextVx = Number(profile.vx_score ?? 0) + Number(catalog.vx_value ?? 0);
    const nextSync = syncLevel(nextVx);
    updatedProfile = await databases.updateDocument(
      DATABASE_ID,
      COL_PROFILES,
      profile.$id,
      {
        vx_score: nextVx,
        sync_level: nextSync,
      },
    );
  }

  const result = {
    awarded: true,
    alreadyHad: false,
    medal: catalog,
    userMedal,
    profile: updatedProfile,
  };

  if (!skipPioneerCheck && medalId !== PIONEER_ID) {
    const needed = await countNonApexSystemCatalog(databases);
    const have = await countSystemUnlocked(databases, userId);
    if (needed > 0 && have >= needed) {
      const pioneer = await awardOne(databases, userId, PIONEER_ID, {
        skipPioneerCheck: true,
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
