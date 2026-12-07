import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { medalIdsForPlayStats } from "./medalProgressLocal.ts";

describe("medalIdsForPlayStats streak backfill", () => {
  const empty = {
    playSeconds: 0,
    sessionCount: 0,
    playDays: [] as string[],
  };

  it("accepts cloudOrLocalStreakDays for streak medals", () => {
    assert.deepEqual(medalIdsForPlayStats(empty, 2), []);
    assert.deepEqual(medalIdsForPlayStats(empty, 3), ["sys_streak_3"]);
    assert.deepEqual(medalIdsForPlayStats(empty, 7), [
      "sys_streak_3",
      "sys_streak_7",
    ]);
    assert.deepEqual(medalIdsForPlayStats(empty, 30), [
      "sys_streak_3",
      "sys_streak_7",
      "sys_streak_30",
    ]);
  });

  it("still awards playtime / session medals alongside streak days", () => {
    const ids = medalIdsForPlayStats(
      { playSeconds: 3600, sessionCount: 10, playDays: [] },
      3,
    );
    assert.ok(ids.includes("sys_playtime_1h"));
    assert.ok(ids.includes("sys_sessions_10"));
    assert.ok(ids.includes("sys_streak_3"));
  });
});
