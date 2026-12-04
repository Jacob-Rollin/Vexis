import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildViewedUserMedalCatalog,
  synthesizeRaMedalStub,
  unlockIdsFromMedalsAndTrophies,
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

  it("never treats ra-* as system even if unlock_type is wrong", () => {
    const mislabeled = { ...jacobRa, unlock_type: "system" as const };
    const catalog = buildViewedUserMedalCatalog([mislabeled], new Set());
    assert.equal(
      catalog.some((m) => m.id === "ra-8047"),
      false,
    );
  });

  it("never includes unowned game_id rows as system (All-filter dump)", () => {
    const leaked: MedalCatalogEntry = {
      ...jacobRa,
      id: "ach-not-ra-prefix",
      unlock_type: "system",
      game_id: "g-leaked",
    };
    const catalog = buildViewedUserMedalCatalog([leaked, system], new Set());
    assert.equal(
      catalog.some((m) => m.id === "ach-not-ra-prefix"),
      false,
    );
    assert.ok(catalog.some((m) => m.id === "sys_first_boot"));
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
});
