import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  bountyAwardKey,
  bountyComplete,
  bountyProgressLabel,
  emptyBountyProgress,
  getWeekId,
  getWeeklyBounties,
} from "./weeklyBounties.ts";
import { bumpPlayStreak, calendarDayDiff } from "../profile/playStreak.ts";

describe("getWeekId (Tuesday UTC)", () => {
  it("anchors to the Tuesday on or before the date", () => {
    // Wednesday 2025-12-03 UTC → week starts Tuesday 2025-12-02
    assert.equal(getWeekId(new Date("2025-12-03T12:00:00Z")), "2025-12-02");
    // Tuesday itself
    assert.equal(getWeekId(new Date("2025-12-02T00:00:00Z")), "2025-12-02");
    // Monday → previous Tuesday 2025-11-25
    assert.equal(getWeekId(new Date("2025-12-01T23:00:00Z")), "2025-11-25");
  });
});

describe("weekly bounties", () => {
  it("returns the fixed trio", () => {
    const list = getWeeklyBounties("2025-12-02");
    assert.equal(list.length, 3);
    assert.equal(list[0]?.medalId, "bounty-console-hopper");
    assert.equal(bountyAwardKey("bounty-console-hopper", "2025-12-02"), "bounty-console-hopper:2025-12-02");
  });

  it("tracks progress labels", () => {
    const def = getWeeklyBounties()[0]!;
    const progress = emptyBountyProgress("2025-12-02");
    progress.consoles = ["SNES"];
    assert.equal(bountyComplete(def, progress), false);
    assert.equal(bountyProgressLabel(def, progress), "1/2 Consoles");
    progress.consoles.push("N64");
    assert.equal(bountyComplete(def, progress), true);
  });
});

describe("play streak", () => {
  it("increments across consecutive days and resets on a gap", () => {
    const day1 = bumpPlayStreak(null, "2025-12-01");
    assert.equal(day1.play_streak_days, 1);
    const day2 = bumpPlayStreak(day1, "2025-12-02");
    assert.equal(day2.play_streak_days, 2);
    const same = bumpPlayStreak(day2, "2025-12-02");
    assert.equal(same.play_streak_days, 2);
    const gap = bumpPlayStreak(day2, "2025-12-04");
    assert.equal(gap.play_streak_days, 1);
    assert.equal(calendarDayDiff("2025-12-01", "2025-12-02"), 1);
  });
});
