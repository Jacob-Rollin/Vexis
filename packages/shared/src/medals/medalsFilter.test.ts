import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  matchesMedalsFilter,
  type MedalsFilter,
} from "./medalsFilter.ts";
import type { MedalCatalogEntry } from "../types.ts";

const systemLocked: MedalCatalogEntry = {
  id: "sys_first_boot",
  unlock_type: "system",
  game_id: null,
  title: "First Boot",
  description: "Launch",
  tier: "standard",
  vx_value: 10,
  icon_name: "medal",
  is_secret: false,
};

const ownedRa: MedalCatalogEntry = {
  id: "ra-42",
  unlock_type: "game",
  game_id: "g1",
  title: "RA",
  description: "Unlock",
  tier: "standard",
  vx_value: 5,
  icon_name: "ra",
  is_secret: false,
};

describe("matchesMedalsFilter", () => {
  it("hides weekly bounty medals on every filter", () => {
    const bounty = {
      id: "bounty-polygon-pioneer",
      unlock_type: "system" as const,
    };
    const unlocked = new Set(["bounty-polygon-pioneer"]);
    for (const f of ["all", "unlocked", "locked", "system", "games"] as const) {
      assert.equal(matchesMedalsFilter(bounty, f, unlocked), false);
    }
  });

  it("hides retired system medals when locked (DJ Mode)", () => {
    const dj = { id: "sys_dj_mode", unlock_type: "system" as const };
    assert.equal(matchesMedalsFilter(dj, "locked", new Set()), false);
    assert.equal(matchesMedalsFilter(dj, "all", new Set()), false);
    assert.equal(
      matchesMedalsFilter(dj, "unlocked", new Set(["sys_dj_mode"])),
      true,
    );
  });

  const unlocked = new Set(["ra-42"]);

  it("scopes Unlocked / Locked / All / System / Games", () => {
    assert.equal(matchesMedalsFilter(ownedRa, "unlocked", unlocked), true);
    assert.equal(matchesMedalsFilter(systemLocked, "unlocked", unlocked), false);
    assert.equal(matchesMedalsFilter(systemLocked, "locked", unlocked), true);
    assert.equal(matchesMedalsFilter(ownedRa, "locked", unlocked), false);
    assert.equal(matchesMedalsFilter(ownedRa, "all", unlocked), true);
    assert.equal(matchesMedalsFilter(systemLocked, "all", unlocked), true);
    assert.equal(matchesMedalsFilter(systemLocked, "system", unlocked), true);
    assert.equal(matchesMedalsFilter(ownedRa, "system", unlocked), false);
    assert.equal(matchesMedalsFilter(ownedRa, "games", unlocked), true);
    assert.equal(matchesMedalsFilter(systemLocked, "games", unlocked), false);
  });

  it("union of Unlocked+Locked covers All (sticky-mount invariant)", () => {
    const catalog = [systemLocked, ownedRa];
    const visited: MedalsFilter[] = ["unlocked", "locked"];
    const mounted = catalog.filter((m) =>
      visited.some((f) => matchesMedalsFilter(m, f, unlocked)),
    );
    const all = catalog.filter((m) => matchesMedalsFilter(m, "all", unlocked));
    assert.deepEqual(
      mounted.map((m) => m.id).sort(),
      all.map((m) => m.id).sort(),
    );
  });

  it("LOCKED is non-empty when catalog has unearned system medals", () => {
    const catalog = [systemLocked, ownedRa];
    const locked = catalog.filter((m) =>
      matchesMedalsFilter(m, "locked", unlocked),
    );
    assert.equal(locked.length, 1);
    assert.equal(locked[0]!.id, "sys_first_boot");
  });

  it("Unlocked keeps owned system medals (does not drop cloud awards)", () => {
    const ownedSystem = new Set(["sys_first_boot", "ra-42"]);
    const catalog = [systemLocked, ownedRa];
    const shown = catalog.filter((m) =>
      matchesMedalsFilter(m, "unlocked", ownedSystem),
    );
    assert.deepEqual(
      shown.map((m) => m.id).sort(),
      ["ra-42", "sys_first_boot"],
    );
  });
});
