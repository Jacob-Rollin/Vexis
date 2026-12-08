import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  bumpPlayStreak,
  reconcilePlayStreakWithCloud,
  shouldSyncPlayStreak,
} from "./playStreak.ts";

describe("reconcilePlayStreakWithCloud", () => {
  it("keeps cloud 5 when cold local is 1 same day", () => {
    const next = reconcilePlayStreakWithCloud(
      { play_streak_days: 1, last_active_date: "2026-12-07" },
      { play_streak_days: 5, last_active_date: "2026-12-07" },
      "2026-12-07",
    );
    assert.equal(next.play_streak_days, 5);
    assert.equal(next.last_active_date, "2026-12-07");
  });

  it("seeds from cloud when localStorage is empty", () => {
    const next = reconcilePlayStreakWithCloud(
      null,
      { play_streak_days: 5, last_active_date: "2026-12-06" },
      "2026-12-07",
    );
    assert.equal(next.play_streak_days, 6);
    assert.equal(next.last_active_date, "2026-12-07");
  });

  it("does not regress cloud when local reset after a gap", () => {
    const next = reconcilePlayStreakWithCloud(
      { play_streak_days: 1, last_active_date: "2026-12-07" },
      { play_streak_days: 5, last_active_date: "2026-12-06" },
      "2026-12-07",
    );
    assert.equal(next.play_streak_days, 6);
  });
});

describe("shouldSyncPlayStreak", () => {
  it("syncs when cloud last_active is before today", () => {
    assert.equal(shouldSyncPlayStreak("2026-12-06", "2026-12-07"), true);
    assert.equal(shouldSyncPlayStreak("2026-12-07", "2026-12-07"), false);
  });
});

describe("bumpPlayStreak", () => {
  it("increments across consecutive days", () => {
    const day1 = bumpPlayStreak(null, "2026-12-01");
    assert.equal(day1.play_streak_days, 1);
    const day2 = bumpPlayStreak(day1, "2026-12-02");
    assert.equal(day2.play_streak_days, 2);
  });
});
