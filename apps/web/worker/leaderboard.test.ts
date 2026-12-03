import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mapAppwriteDocToEntry } from "./leaderboard.ts";

describe("mapAppwriteDocToEntry", () => {
  it("maps a lean Appwrite profile doc", () => {
    const entry = mapAppwriteDocToEntry({
      $id: "u1",
      user_id: "u1",
      username: "keel",
      display_name: "Keel",
      avatar_url: "/avatars/pool/01.png",
      vx_score: 500,
      sync_level: 3,
    });
    assert.deepEqual(entry, {
      id: "u1",
      user_id: "u1",
      username: "keel",
      display_name: "Keel",
      avatar_url: "/avatars/pool/01.png",
      vx_score: 500,
      sync_level: 3,
    });
  });

  it("drops zero / missing vx and blank usernames", () => {
    assert.equal(
      mapAppwriteDocToEntry({
        $id: "a",
        user_id: "a",
        username: "x",
        vx_score: 0,
      }),
      null,
    );
    assert.equal(
      mapAppwriteDocToEntry({
        $id: "b",
        user_id: "b",
        username: "",
        vx_score: 10,
      }),
      null,
    );
  });

  it("falls back user_id to $id and clamps sync_level", () => {
    const entry = mapAppwriteDocToEntry({
      $id: "doc",
      username: "kova",
      vx_score: 1.9,
      sync_level: 0,
    });
    assert.equal(entry?.user_id, "doc");
    assert.equal(entry?.vx_score, 1);
    assert.equal(entry?.sync_level, 1);
  });
});
