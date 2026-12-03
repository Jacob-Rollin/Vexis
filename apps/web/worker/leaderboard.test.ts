import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  awQuery,
  buildLeaderboardListQueries,
  mapAppwriteDocToEntry,
} from "./leaderboard.ts";

describe("awQuery / buildLeaderboardListQueries", () => {
  it("encodes SDK-equivalent JSON Query strings for Appwrite 1.7 REST", () => {
    assert.equal(
      awQuery("greaterThan", "vx_score", 0),
      JSON.stringify({
        method: "greaterThan",
        attribute: "vx_score",
        values: [0],
      }),
    );
    assert.equal(
      awQuery("orderDesc", "vx_score"),
      JSON.stringify({ method: "orderDesc", attribute: "vx_score" }),
    );
    assert.equal(
      awQuery("select", undefined, ["user_id", "vx_score"]),
      JSON.stringify({
        method: "select",
        values: ["user_id", "vx_score"],
      }),
    );
    assert.equal(
      awQuery("limit", undefined, 100),
      JSON.stringify({ method: "limit", values: [100] }),
    );
  });

  it("builds the listVxLeaderboard-equivalent query set", () => {
    const queries = buildLeaderboardListQueries(100);
    assert.equal(queries.length, 4);
    assert.ok(queries.every((q) => q.startsWith("{")));
    assert.deepEqual(JSON.parse(queries[0]!), {
      method: "greaterThan",
      attribute: "vx_score",
      values: [0],
    });
    assert.deepEqual(JSON.parse(queries[1]!), {
      method: "orderDesc",
      attribute: "vx_score",
    });
    assert.deepEqual(JSON.parse(queries[2]!).method, "select");
    assert.deepEqual(JSON.parse(queries[2]!).values, [
      "user_id",
      "username",
      "display_name",
      "avatar_url",
      "vx_score",
      "sync_level",
    ]);
    assert.deepEqual(JSON.parse(queries[3]!), {
      method: "limit",
      values: [100],
    });
  });
});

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
