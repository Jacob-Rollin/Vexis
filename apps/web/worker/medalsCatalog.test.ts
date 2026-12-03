import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildMedalsCatalogListQueries,
  mapAppwriteCatalogDoc,
} from "./medalsCatalogMap.ts";

describe("buildMedalsCatalogListQueries", () => {
  it("builds select + limit Query JSON for Appwrite REST", () => {
    const queries = buildMedalsCatalogListQueries(500);
    assert.equal(queries.length, 2);
    assert.deepEqual(JSON.parse(queries[0]!).method, "select");
    assert.ok(Array.isArray(JSON.parse(queries[0]!).values));
    assert.deepEqual(JSON.parse(queries[1]!), {
      method: "limit",
      values: [500],
    });
  });
});

describe("mapAppwriteCatalogDoc", () => {
  it("maps a medals_catalog document", () => {
    const entry = mapAppwriteCatalogDoc({
      $id: "sys_first_boot",
      unlock_type: "system",
      game_id: null,
      title: "First Light",
      description: "Boot into Vexis",
      tier: "standard",
      vx_value: 15,
      icon_name: "boot",
      is_secret: false,
    });
    assert.deepEqual(entry, {
      id: "sys_first_boot",
      unlock_type: "system",
      game_id: null,
      title: "First Light",
      description: "Boot into Vexis",
      tier: "standard",
      vx_value: 15,
      icon_name: "boot",
      is_secret: false,
    });
  });

  it("rejects empty id/title", () => {
    assert.equal(mapAppwriteCatalogDoc({ $id: "", title: "x" }), null);
    assert.equal(mapAppwriteCatalogDoc({ $id: "x", title: "" }), null);
  });
});
