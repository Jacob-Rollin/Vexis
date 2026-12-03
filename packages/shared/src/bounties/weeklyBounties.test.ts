import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  bountyAwardKey,
  bountyComplete,
  bountyProgressLabel,
  emptyBountyProgress,
  formatWeeklyBountyResetCountdown,
  getNextWeeklyBountyResetAt,
  getWeekId,
  getWeeklyBounties,
  hashWeekId,
  isNightShiftHour,
} from "./weeklyBounties.ts";
import { bumpPlayStreak, calendarDayDiff } from "../profile/playStreak.ts";
import { isNightOwlLocalHour } from "../time/localClock.ts";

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

describe("weekly bounty reset countdown", () => {
  it("points at next Tuesday 00:00 UTC (not the week-start id)", () => {
    const now = new Date("2025-12-03T12:00:00Z"); // Wed — week 2025-12-02
    const reset = getNextWeeklyBountyResetAt(now);
    assert.equal(reset.toISOString(), "2025-12-09T00:00:00.000Z");
    // Mid-week: multi-day form — never echo weekId as the "reset date".
    assert.equal(
      formatWeeklyBountyResetCountdown(now),
      "Resets in 5d 12:00:00",
    );
  });

  it("formats under 24h as hh:mm:ss", () => {
    const now = new Date("2025-12-08T14:30:00Z"); // Mon before Tue reset
    assert.equal(
      formatWeeklyBountyResetCountdown(now),
      "Resets in 09:30:00",
    );
  });
});

describe("weekly bounties rotation", () => {
  it("returns one Exploration + one Playtime + one Social", () => {
    const list = getWeeklyBounties("2025-12-02");
    assert.equal(list.length, 3);
    assert.equal(list[0]?.category, "exploration");
    assert.equal(list[1]?.category, "playtime");
    assert.equal(list[2]?.category, "social");
    // Deterministic for this weekId (hash → polygon / dedicated / coop).
    assert.equal(list[0]?.medalId, "bounty-polygon-pioneer");
    assert.equal(list[1]?.medalId, "bounty-dedicated-player");
    assert.equal(list[2]?.medalId, "bounty-coop-invite");
    assert.equal(
      bountyAwardKey("bounty-dedicated-player", "2025-12-02"),
      "bounty-dedicated-player:2025-12-02",
    );
    assert.ok(hashWeekId("2025-12-02") > 0);
  });

  it("picks a different social slot for a different week", () => {
    const a = getWeeklyBounties("2025-12-02").map((b) => b.medalId).join(",");
    const b = getWeeklyBounties("2025-12-09").map((b) => b.medalId).join(",");
    assert.notEqual(a, b);
  });

  it("tracks progress labels for the week's exploration bounty", () => {
    const def = getWeeklyBounties("2025-12-02")[0]!;
    assert.equal(def.kind, "polygonGames");
    const progress = emptyBountyProgress("2025-12-02");
    progress.polygonGames = ["game-a"];
    assert.equal(bountyComplete(def, progress), false);
    assert.equal(bountyProgressLabel(def, progress), "1/2 3D Games");
    progress.polygonGames.push("game-b");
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

describe("local night windows", () => {
  it("Night Owl + Night Shift use local wall hours (not 8:30 PM)", () => {
    assert.equal(isNightOwlLocalHour(20), false);
    assert.equal(isNightShiftHour(20), false);
    assert.equal(isNightOwlLocalHour(2), true);
    assert.equal(isNightShiftHour(23), true);
  });
});
