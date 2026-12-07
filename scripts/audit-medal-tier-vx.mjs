#!/usr/bin/env node
/**
 * Fail if any seeded medal vx_value drifts from MEDAL_TIER_VX[tier].
 * Run: node scripts/audit-medal-tier-vx.mjs
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const MEDAL_TIER_VX = {
  standard: 15,
  enhanced: 30,
  elite: 90,
  apex: 250,
};

const outliers = [];

function check(src, id, tier, vx) {
  const want = MEDAL_TIER_VX[tier];
  if (want == null) {
    outliers.push({ src, id, tier, vx, want: null, reason: "unknown tier" });
    return;
  }
  if (Number(vx) !== want) {
    outliers.push({ src, id, tier, vx: Number(vx), want });
  }
}

const catalogSrc = readFileSync(
  new URL("../packages/shared/src/medals/catalog.ts", import.meta.url),
  "utf8",
);
const medalBlocks = [
  ...catalogSrc.matchAll(
    /id:\s*"([^"]+)"[\s\S]*?tier:\s*"([^"]+)"[\s\S]*?vx_value:\s*(\d+)/g,
  ),
];
for (const m of medalBlocks) check("catalog.ts", m[1], m[2], m[3]);

const seedSrc = readFileSync(
  new URL("../convex/medalsSeed.ts", import.meta.url),
  "utf8",
);
for (const m of seedSrc.matchAll(
  /id:\s*"([^"]+)"[\s\S]*?tier:\s*"([^"]+)"[\s\S]*?vx_value:\s*(\d+)/g,
)) {
  check("medalsSeed.ts", m[1], m[2], m[3]);
}

const appwrite = JSON.parse(
  readFileSync(new URL("../appwrite/medals/seed.json", import.meta.url), "utf8"),
);
for (const m of appwrite) {
  check("appwrite/seed.json", m.$id || m.id, m.tier, m.vx_value);
}

const bountySrc = readFileSync(
  new URL("../packages/shared/src/bounties/weeklyBounties.ts", import.meta.url),
  "utf8",
);
const bountyDefs = [
  ...bountySrc.matchAll(
    /medalId:\s*"(bounty-[^"]+)"[\s\S]*?vx:\s*(\d+)[\s\S]*?[\s\S]*?(?:tier via catalog)/g,
  ),
];
// Pair bounty medalId + vx with catalog tier from catalog blocks
const tierById = new Map(medalBlocks.map((m) => [m[1], m[2]]));
for (const m of bountySrc.matchAll(
  /medalId:\s*"(bounty-[^"]+)"[\s\S]*?\nvx:\s*(\d+)/g,
)) {
  const id = m[1];
  const vx = Number(m[2]);
  const tier = tierById.get(id);
  if (!tier) {
    outliers.push({ src: "weeklyBounties", id, vx, want: null, reason: "missing catalog row" });
    continue;
  }
  check("weeklyBounties", id, tier, vx);
}

if (outliers.length) {
  console.error("MEDAL_TIER_VX outliers:", JSON.stringify(outliers, null, 2));
  process.exit(1);
}
console.log(
  JSON.stringify(
    {
      ok: true,
      ladder: MEDAL_TIER_VX,
      scanned: {
        catalog: medalBlocks.length,
        convexSeed: [...seedSrc.matchAll(/id:\s*"/g)].length,
        appwrite: appwrite.length,
      },
    },
    null,
    2,
  ),
);
