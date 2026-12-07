import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildViewedUserMedalCatalog,
  synthesizeRaMedalEntry,
  synthesizeRaMedalStub,
  tierForRaPoints,
  unlockIdsFromMedalsAndTrophies,
  withSystemMedalSeed,
} from "./viewedCatalog.ts";
import type { MedalCatalogEntry, UserTrophy } from "../types.ts";

const system: MedalCatalogEntry = {
  id: "sys_first_boot",
  unlock_type: "system",
  game_id: null,
  title: "First Boot",
  description: "Launch Vexis",
  tier: "standard",
  vx_value: 10,
  icon_name: "medal",
  is_secret: false,
};

const jacobRa: MedalCatalogEntry = {
  id: "ra-8047",
  unlock_type: "game",
  game_id: "g1",
  title: "Downtown Angel Grove",
  description: "Beat Area 1",
  tier: "standard",
  vx_value: 10,
  icon_name: "ra",
  is_secret: false,
};

const brandonRa: MedalCatalogEntry = {
  id: "ra-9999",
  unlock_type: "game",
  game_id: "g2",
  title: "Brandon Only",
  description: "Peer unlock",
  tier: "standard",
  vx_value: 5,
  icon_name: "ra",
  is_secret: false,
};

describe("buildViewedUserMedalCatalog", () => {
  it("keeps system medals and only the viewed user's game/RA rows", () => {
    const unlocked = new Set(["sys_first_boot", "ra-9999"]);
    const catalog = buildViewedUserMedalCatalog(
      [system, jacobRa, brandonRa],
      unlocked,
    );
    const ids = catalog.map((m) => m.id);
    assert.ok(ids.includes("sys_first_boot"));
    assert.ok(ids.includes("ra-9999"));
    assert.equal(ids.includes("ra-8047"), false);
    assert.equal(
      catalog.filter((m) => m.unlock_type === "game").map((m) => m.id).sort()
        .join(","),
      "ra-9999",
    );
  });

  it("omits weekly bounty medals from profile catalogs", () => {
    const bounty: MedalCatalogEntry = {
      id: "bounty-polygon-pioneer",
      unlock_type: "system",
      game_id: null,
      title: "Polygon Pioneer",
      description: "Weekly bounty",
      tier: "enhanced",
      vx_value: 40,
      icon_name: "pioneer",
      is_secret: false,
    };
    const unlocked = new Set(["sys_first_boot", "bounty-polygon-pioneer"]);
    const catalog = buildViewedUserMedalCatalog(
      [system, bounty],
      unlocked,
      [],
      [system, bounty],
    );
    assert.equal(catalog.some((m) => m.id === "bounty-polygon-pioneer"), false);
    assert.ok(catalog.some((m) => m.id === "sys_first_boot"));
  });

  it("never treats ra-* as system even if unlock_type is wrong", () => {
    const mislabeled = { ...jacobRa, unlock_type: "system" as const };
    const catalog = buildViewedUserMedalCatalog([mislabeled], new Set());
    assert.equal(
      catalog.some((m) => m.id === "ra-8047"),
      false,
    );
  });

  it("keeps unowned non-ra game defs for LOCKED (normalized off system)", () => {
    const leaked: MedalCatalogEntry = {
      ...jacobRa,
      id: "ach-not-ra-prefix",
      unlock_type: "system",
      game_id: "g-leaked",
    };
    const catalog = buildViewedUserMedalCatalog(
      [leaked, system],
      new Set(),
      [],
      [system],
    );
    const row = catalog.find((m) => m.id === "ach-not-ra-prefix");
    assert.ok(row, "LOCKED needs canonical game defs");
    assert.equal(row!.unlock_type, "game");
    assert.ok(catalog.some((m) => m.id === "sys_first_boot"));
  });

  it("never dumps unowned global ra-* into LOCKED", () => {
    const catalog = buildViewedUserMedalCatalog(
      [system, jacobRa, brandonRa],
      new Set(["sys_first_boot"]),
      [],
      [system],
    );
    assert.equal(catalog.some((m) => m.id === "ra-8047"), false);
    assert.equal(catalog.some((m) => m.id === "ra-9999"), false);
  });

  it("synthesizeRaMedalStub always marks unlock_type game", () => {
    const row = synthesizeRaMedalStub("ra-8047", {
      title: "Downtown Angel Grove",
      vx_value: 10,
    });
    assert.equal(row.unlock_type, "game");
    assert.equal(row.title, "Downtown Angel Grove");
  });

  it("synthesizes trophy rows into unlocks + catalog", () => {
    const trophies: UserTrophy[] = [
      {
        id: "t1",
        user_id: "u",
        game_id: "g",
        ra_achievement_id: 42,
        title: "From Trophy",
        description: "desc",
        badge_url: null,
        points: 15,
        unlocked_at: null,
        is_hardcore: true,
        created_at: "",
      },
    ];
    const unlocked = unlockIdsFromMedalsAndTrophies([], trophies);
    assert.ok(unlocked.has("ra-42"));
    const catalog = buildViewedUserMedalCatalog([], unlocked, trophies);
    const row = catalog.find((m) => m.id === "ra-42");
    assert.ok(row);
    assert.equal(row!.title, "From Trophy");
    assert.equal(row!.unlock_type, "game");
  });

  it("keeps system OS when remote catalog is RA-only (UNLOCKED undercount)", () => {
    const unlocked = new Set(["sys_first_boot", "ra-8047"]);
    const catalog = buildViewedUserMedalCatalog(
      [jacobRa],
      unlocked,
      [],
      [system],
    );
    const ids = catalog.map((m) => m.id).sort();
    assert.deepEqual(ids, ["ra-8047", "sys_first_boot"]);
    assert.equal(
      catalog.filter((m) => unlocked.has(m.id)).length,
      2,
      "UNLOCKED cards must include system + RA",
    );
  });

  it("fills unlocked sys_* from seed when remote omitted them", () => {
    const unlocked = new Set(["sys_first_boot"]);
    const catalog = buildViewedUserMedalCatalog([], unlocked, [], [system]);
    assert.ok(catalog.some((m) => m.id === "sys_first_boot"));
  });

  it("LOCKED lists unearned system when Convex remote is RA-only", () => {
    const lockedSystem: MedalCatalogEntry = {
      ...system,
      id: "sys_set_avatar",
      title: "Face Forward",
    };
    const unlocked = new Set(["sys_first_boot", "ra-8047"]);
    const catalog = buildViewedUserMedalCatalog(
      [jacobRa],
      unlocked,
      [],
      [system, lockedSystem],
    );
    const locked = catalog.filter((m) => !unlocked.has(m.id));
    assert.ok(
      locked.some((m) => m.id === "sys_set_avatar"),
      "LOCKED must list unearned system OS",
    );
    assert.ok(catalog.some((m) => m.id === "ra-8047"));
    assert.equal(
      locked.some((m) => /^ra-/.test(m.id)),
      false,
      "unowned RA must stay out of LOCKED",
    );
  });

  it("repairs Convex mislabeled system ids so LOCKED still sees them", () => {
    const mislabeled = {
      ...system,
      unlock_type: "game" as const,
      game_id: "oops",
    };
    const unlocked = new Set<string>();
    const catalog = buildViewedUserMedalCatalog(
      [mislabeled],
      unlocked,
      [],
      [system],
    );
    const row = catalog.find((m) => m.id === "sys_first_boot");
    assert.ok(row);
    assert.equal(row!.unlock_type, "system");
    assert.equal(row!.game_id, null);
  });
});

describe("withSystemMedalSeed", () => {
  it("unions seed under remote and lets remote win on collision", () => {
    const seeded = withSystemMedalSeed(
      [{ ...system, title: "From DB" }],
      [system, { ...system, id: "sys_set_avatar", title: "Face Forward" }],
    );
    const first = seeded.find((m) => m.id === "sys_first_boot");
    assert.equal(first?.title, "From DB");
    assert.ok(seeded.some((m) => m.id === "sys_set_avatar"));
  });
});


describe("synthesizeRaMedalEntry", () => {
  it("builds a game medal stub so celebrate can toast ra-* unlocks", () => {
    const medal = synthesizeRaMedalEntry("ra-8047", {
      title: "Mastodon",
      description: "Beat Stage Clear as Zach",
      vx_value: 10,
      game_id: "mmpr",
    });
    assert.equal(medal.id, "ra-8047");
    assert.equal(medal.unlock_type, "game");
    assert.equal(medal.title, "Mastodon");
    assert.equal(medal.vx_value, 15);
    assert.equal(medal.tier, "standard");
    assert.equal(medal.icon_name, "ra");
    assert.equal(medal.game_id, "mmpr");
  });

  it("maps points to tier like Convex award path", () => {
    assert.equal(tierForRaPoints(10), "standard");
    assert.equal(tierForRaPoints(25), "enhanced");
    assert.equal(tierForRaPoints(50), "elite");
    assert.equal(synthesizeRaMedalEntry("ra-1", { vx_value: 50 }).tier, "elite");
  });

  it("uses MEDAL_TIER_VX for RA medals (not raw points)", () => {
    const std = synthesizeRaMedalEntry("ra-10", { vx_value: 10 });
    assert.equal(std.tier, "standard");
    assert.equal(std.vx_value, 15);
    const enh = synthesizeRaMedalEntry("ra-25", { vx_value: 25 });
    assert.equal(enh.tier, "enhanced");
    assert.equal(enh.vx_value, 30);
    const elite = synthesizeRaMedalEntry("ra-50", { vx_value: 50 });
    assert.equal(elite.tier, "elite");
    assert.equal(elite.vx_value, 90);
  });
});
