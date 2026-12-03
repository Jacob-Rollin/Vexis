import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildProfileCardPageQueries,
  mapAppwriteProfileCardDoc,
  matchProfileSearch,
} from "./profileCardsMap.ts";

describe("mapAppwriteProfileCardDoc", () => {
  it("maps public card fields and lowercases username", () => {
    const entry = mapAppwriteProfileCardDoc({
      $id: "u1",
      user_id: "u1",
      username: "Keel",
      display_name: "Keel",
      avatar_url: "/avatars/pool/01.png",
      bio: "hello",
      status: "in_game",
      current_game_title: "SM64",
      vx_score: 250,
      sync_level: 2,
      pinned_medals: ["m1", "m2"],
      is_founder: true,
    });
    assert.ok(entry);
    assert.equal(entry!.username, "Keel");
    assert.equal(entry!.username_lower, "keel");
    assert.equal(entry!.status, "in_game");
    assert.deepEqual(entry!.pinned_medals, ["m1", "m2"]);
    assert.equal(entry!.is_founder, true);
  });

  it("rejects docs without username", () => {
    assert.equal(
      mapAppwriteProfileCardDoc({ $id: "u1", user_id: "u1" }),
      null,
    );
  });
});

describe("buildProfileCardPageQueries / matchProfileSearch", () => {
  it("builds paginated select queries", () => {
    const q = buildProfileCardPageQueries(100, "cursor1");
    assert.equal(q.length, 4);
    assert.deepEqual(JSON.parse(q[3]!), {
      method: "cursorAfter",
      values: ["cursor1"],
    });
  });

  it("matches username or display_name", () => {
    const entry = mapAppwriteProfileCardDoc({
      $id: "u1",
      user_id: "u1",
      username: "keel",
      display_name: "Captain Keel",
    })!;
    assert.equal(matchProfileSearch(entry, "kee"), true);
    assert.equal(matchProfileSearch(entry, "captain"), true);
    assert.equal(matchProfileSearch(entry, "zz"), false);
    assert.equal(matchProfileSearch(entry, "k"), false);
  });
});
