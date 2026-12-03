#!/usr/bin/env node
/**
 * Heal document-security ACLs on user_medals + user_trophies.
 *
 * awardMedal historically granted only `read("user:${owner}")`, so friends
 * could not list another player's unlocks on Friend Profile (game page still
 * showed RA via the public Worker progress API). Showcase needs
 * `read("users")` — same visibility as profiles / user_games shelves.
 *
 * Auth: APPWRITE_API_KEY from env (or .appwrite/env). Never pass the key on argv.
 *
 *   set -a; source .appwrite/env; set +a
 *   node appwrite/heal-user-medals-doc-perms.mjs
 */
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(__dirname, "..");

function loadEnvFile() {
  const path = join(REPO_ROOT, ".appwrite", "env");
  if (!existsSync(path)) return;
  const text = readFileSync(path, "utf8");
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnvFile();

const ENDPOINT = (
  process.env.APPWRITE_ENDPOINT || "https://nyc.cloud.appwrite.io/v1"
).replace(/\/$/, "");
const PROJECT_ID = process.env.APPWRITE_PROJECT_ID || "6b0cc6c7002339fafca8";
const DATABASE_ID = process.env.APPWRITE_DATABASE_ID || "vexis";
const API_KEY = process.env.APPWRITE_API_KEY || "";

if (!API_KEY) {
  console.error(
    "Missing APPWRITE_API_KEY. Load via: set -a; source .appwrite/env; set +a",
  );
  process.exit(1);
}

/** Public-among-users read — matches collection ACL + Friend Profile needs. */
const SHOWCASE_PERMS = [`read("users")`];

async function aw(path, { method = "GET", body } = {}) {
  const url = `${ENDPOINT}${path}`;
  const headers = {
    "X-Appwrite-Project": PROJECT_ID,
    "X-Appwrite-Key": API_KEY,
    "Content-Type": "application/json",
  };
  const res = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    const msg = json?.message || text || res.statusText;
    throw new Error(`${method} ${path} → ${res.status}: ${msg}`);
  }
  return json;
}

function awQuery(method, attribute, values) {
  const q = { method };
  if (attribute != null) q.attribute = attribute;
  if (values !== undefined) {
    q.values = Array.isArray(values) ? values : [values];
  }
  return JSON.stringify(q);
}

async function listAll(collectionId) {
  const out = [];
  let cursor = "";
  for (let page = 0; page < 200; page += 1) {
    const qs = new URLSearchParams();
    qs.append("queries[]", awQuery("limit", undefined, 100));
    if (cursor) {
      qs.append("queries[]", awQuery("cursorAfter", undefined, cursor));
    }
    const batch = await aw(
      `/databases/${DATABASE_ID}/collections/${collectionId}/documents?${qs}`,
    );
    const docs = batch?.documents ?? [];
    out.push(...docs);
    if (docs.length < 100) break;
    cursor = docs[docs.length - 1]?.$id;
    if (!cursor) break;
  }
  return out;
}

async function patchPerms(collectionId, docId, permissions) {
  await aw(
    `/databases/${DATABASE_ID}/collections/${collectionId}/documents/${docId}`,
    {
      method: "PATCH",
      body: { data: {}, permissions },
    },
  );
}

function samePerms(doc, next) {
  const cur = [...(doc.$permissions || [])].sort().join("|");
  const want = [...next].sort().join("|");
  return cur === want;
}

async function healCollection(collectionId) {
  const docs = await listAll(collectionId);
  let healed = 0;
  let skipped = 0;
  let failed = 0;
  for (const doc of docs) {
    if (samePerms(doc, SHOWCASE_PERMS)) {
      skipped += 1;
      continue;
    }
    try {
      await patchPerms(collectionId, doc.$id, SHOWCASE_PERMS);
      healed += 1;
      console.log(`  healed ${collectionId}/${doc.$id}`);
    } catch (err) {
      failed += 1;
      console.error(
        `  ${collectionId}/${doc.$id}: ${err instanceof Error ? err.message : err}`,
      );
    }
  }
  console.log(
    `${collectionId}: healed=${healed} skipped=${skipped} failed=${failed} total=${docs.length}`,
  );
}

async function main() {
  console.log(
    `==> Healing user_medals / user_trophies doc perms @ ${ENDPOINT} project ${PROJECT_ID} db ${DATABASE_ID}`,
  );
  await healCollection("user_medals");
  await healCollection("user_trophies");
  console.log("==> Done.");
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
