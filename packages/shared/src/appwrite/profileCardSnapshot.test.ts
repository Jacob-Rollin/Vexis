import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  clearProfileCardSnapshotCache,
  snapshotEntryToProfile,
} from "./profileCardSnapshot.ts";

describe("snapshotEntryToProfile", () => {
  it("maps D1 card fields without inventing secrets", () => {
    clearProfileCardSnapshotCache();
    const p = snapshotEntryToProfile({
      user_id: "u1",
      username: "keel",
      display_name: "Keel",
      status: "online",
      vx_score: 10,
      sync_level: 1,
      pinned_medals: '["m1"]',
      is_founder: 1,
    });
    assert.equal(p.user_id, "u1");
    assert.equal(p.status, "online");
    assert.deepEqual(p.pinned_medals, ["m1"]);
    assert.equal(p.is_founder, true);
    assert.equal(p.ra_api_key, undefined);
  });
});
