import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  aggregateUnlockCounts,
  buildUserMedalsPageQueries,
} from "./medalUnlockCountsMap.ts";

describe("aggregateUnlockCounts", () => {
  it("counts by medal_id and sorts by popularity", () => {
    const entries = aggregateUnlockCounts([
      { $id: "1", medal_id: "a", user_id: "u1" },
      { $id: "2", medal_id: "b", user_id: "u1" },
      { $id: "3", medal_id: "a", user_id: "u2" },
      { $id: "4", medal_id: "", user_id: "u3" },
    ]);
    assert.deepEqual(entries, [
      { medal_id: "a", unlock_count: 2 },
      { medal_id: "b", unlock_count: 1 },
    ]);
  });
});

describe("buildUserMedalsPageQueries", () => {
  it("selects medal_id + user_id with cursor", () => {
    const q = buildUserMedalsPageQueries(100, "doc9");
    assert.equal(q.length, 4);
    assert.deepEqual(JSON.parse(q[0]!).values, ["medal_id", "user_id"]);
    assert.deepEqual(JSON.parse(q[3]!), {
      method: "cursorAfter",
      values: ["doc9"],
    });
  });
});
