#!/usr/bin/env node
/**
 * Heal document-security ACLs on friendships + session_invites (+ DM messages).
 *
 * createDocument defaults to creator-only. Under document-security, the other
 * party cannot read/update — so Accept never appears. This grants both users
 * read/update/delete.
 *
 * Auth: APPWRITE_API_KEY from env (or .appwrite/env). Never pass the key on argv.
 *
 *   set -a; source .appwrite/env; set +a
 *   node appwrite/heal-social-doc-perms.mjs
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

/**
 * API-key heal: prefer true dual-party user: roles (server can grant these).
 * Also include `users` so clients that later re-heal with Role.users() stay
 * compatible, and so Accept works even if one party id is stale.
 */
function dualPerms(a, b) {
  const u1 = String(a || "").trim();
  const u2 = String(b || "").trim();
  if (!u1 || !u2) return null;
  return [
    `read("users")`,
    `update("users")`,
    `delete("users")`,
    `read("user:${u1}")`,
    `read("user:${u2}")`,
    `update("user:${u1}")`,
    `update("user:${u2}")`,
    `delete("user:${u1}")`,
    `delete("user:${u2}")`,
  ];
}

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

/**
 * List documents without `queries[]` — some Cloud/API-key paths reject
 * query syntax with a 400 even for `limit(n)`. Default list is enough for
 * dogfood-scale collections; page via cursor if totals grow later.
 */
async function listAll(collectionId) {
  const page = await aw(
    `/databases/${DATABASE_ID}/collections/${collectionId}/documents`,
  );
  return page?.documents ?? [];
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

async function healCollection({
  collectionId,
  aKey,
  bKey,
  filter,
}) {
  const docs = await listAll(collectionId);
  let healed = 0;
  let skipped = 0;
  let failed = 0;
  for (const doc of docs) {
    if (filter && !filter(doc)) {
      skipped += 1;
      continue;
    }
    const perms = dualPerms(doc[aKey], doc[bKey]);
    if (!perms) {
      skipped += 1;
      continue;
    }
    if (samePerms(doc, perms)) {
      skipped += 1;
      continue;
    }
    try {
      await patchPerms(collectionId, doc.$id, perms);
      healed += 1;
      console.log(`  healed ${collectionId}/${doc.$id}`);
    } catch (err) {
      failed += 1;
      console.error(`  ${collectionId}/${doc.$id}: ${err.message}`);
    }
  }
  console.log(
    `${collectionId}: healed=${healed} skipped=${skipped} failed=${failed} total=${docs.length}`,
  );
}

async function main() {
  console.log(
    `==> Healing social doc perms @ ${ENDPOINT} project ${PROJECT_ID} db ${DATABASE_ID}`,
  );
  await healCollection({
    collectionId: "friendships",
    aKey: "requester_id",
    bKey: "addressee_id",
    filter: (d) => d.status === "pending" || d.status === "accepted",
  });
  await healCollection({
    collectionId: "session_invites",
    aKey: "host_id",
    bKey: "invitee_id",
  });
  await healCollection({
    collectionId: "messages",
    aKey: "sender_id",
    bKey: "receiver_id",
    filter: (d) => Boolean(d.receiver_id),
  });
  console.log("==> Done.");
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
