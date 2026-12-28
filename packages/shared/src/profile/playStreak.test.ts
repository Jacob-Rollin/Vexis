import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { nextPlayStreak } from "../../../../convex/playStreak.ts";
import {
  activePlayStreakDays,
  bumpPlayStreak,
  createPlayStreakSync,
  type PlayStreakCloudPatch,
  type PlayStreakState,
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

const st = (days: number, date: string): PlayStreakState => ({
  play_streak_days: days,
  last_active_date: date,
});

describe("gap handling", () => {
  it("resets after a gap and then advances", () => {
    const day1 = reconcilePlayStreakWithCloud(st(22, "2026-12-24"), st(22, "2026-12-24"), "2026-12-26");
    assert.deepEqual(day1, st(1, "2026-12-26"));
    const day2 = reconcilePlayStreakWithCloud(day1, day1, "2026-12-27");
    assert.deepEqual(day2, st(2, "2026-12-27"));
  });

  it("keeps a newer unsynced local day", () => {
    const next = reconcilePlayStreakWithCloud(st(23, "2026-12-25"), st(22, "2026-12-24"), "2026-12-26");
    assert.deepEqual(next, st(24, "2026-12-26"));
  });

  it("does not reset when the stored day is ahead of today", () => {
    assert.deepEqual(bumpPlayStreak(st(4, "2026-12-28"), "2026-12-27"), st(4, "2026-12-28"));
  });
});

describe("activePlayStreakDays", () => {
  it("shows current streaks and hides expired ones", () => {
    assert.equal(activePlayStreakDays(st(25, "2026-12-27"), "2026-12-27"), 25);
    assert.equal(activePlayStreakDays(st(25, "2026-12-27"), "2026-12-28"), 25);
    assert.equal(activePlayStreakDays(st(25, "2026-12-28"), "2026-12-27"), 25);
    assert.equal(activePlayStreakDays(st(22, "2026-12-24"), "2026-12-26"), 0);
    assert.equal(activePlayStreakDays({ play_streak_days: 3, last_active_date: null }, "2026-12-27"), 0);
  });
});

describe("convex nextPlayStreak", () => {
  const now = Date.parse("2026-12-28T02:00:00Z");
  it("increments, resets, and ignores repeats", () => {
    assert.deepEqual(nextPlayStreak(st(24, "2026-12-26"), "2026-12-27", now), st(25, "2026-12-27"));
    assert.deepEqual(nextPlayStreak(st(22, "2026-12-24"), "2026-12-27", now), st(1, "2026-12-27"));
    assert.deepEqual(nextPlayStreak({ play_streak_days: 0, last_active_date: null }, "2026-12-27", now), st(1, "2026-12-27"));
    assert.equal(nextPlayStreak(st(25, "2026-12-27"), "2026-12-27", now), null);
    assert.equal(nextPlayStreak(st(25, "2026-12-27"), "2026-12-26", now), null);
  });

  it("rejects invalid or out-of-range dates", () => {
    assert.equal(nextPlayStreak(st(1, "2026-12-26"), "2026-02-30", now), null);
    assert.equal(nextPlayStreak(st(1, "2026-12-26"), "2027-01-10", now), null);
    assert.equal(nextPlayStreak(st(1, "2026-11-01"), "2026-11-02", now), null);
  });
});

describe("createPlayStreakSync", () => {
  const tick = () => new Promise((r) => setTimeout(r, 0));

  function setup(initial: PlayStreakState, start: string) {
    const store = new Map<string, string>();
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
      },
    };
    const env = { server: initial, today: start, clock: 0, fail: false, sent: [] as string[] };
    const make = () =>
      createPlayStreakSync<PlayStreakState>({
        userId: "u1",
        getCloud: () => env.server,
        today: () => env.today,
        now: () => env.clock,
        send: async (patch: PlayStreakCloudPatch) => {
          env.sent.push(patch.lastActiveDate);
          if (env.fail) throw new Error("offline");
          env.server =
            nextPlayStreak(env.server, patch.lastActiveDate, Date.parse(`${env.today}T18:00:00Z`)) ??
            env.server;
          return env.server;
        },
      });
    return { env, make };
  }

  it("writes once per day and again after rollover", async () => {
    const { env, make } = setup(st(22, "2026-12-24"), "2026-12-25");
    const sync = make();
    sync.noteActivity();
    sync.noteActivity();
    await tick();
    sync.noteActivity();
    await tick();
    assert.deepEqual(env.sent, ["2026-12-25"]);
    env.today = "2026-12-26";
    sync.noteActivity();
    await tick();
    assert.deepEqual(env.server, st(24, "2026-12-26"));
    sync.dispose();
  });

  it("backs off after a failure and replays the missed day later", async () => {
    const { env, make } = setup(st(22, "2026-12-24"), "2026-12-25");
    env.fail = true;
    const first = make();
    first.noteActivity();
    await tick();
    first.noteActivity();
    await tick();
    assert.deepEqual(env.sent, ["2026-12-25"]);
    first.dispose();

    env.fail = false;
    env.today = "2026-12-26";
    const second = make();
    second.noteActivity();
    await tick();
    await tick();
    assert.deepEqual(env.server, st(24, "2026-12-26"));
    second.dispose();
  });

  it("stores a reset after a real gap", async () => {
    const { env, make } = setup(st(22, "2026-12-24"), "2026-12-27");
    const sync = make();
    sync.noteActivity();
    await tick();
    assert.deepEqual(env.server, st(1, "2026-12-27"));
    sync.dispose();
  });
});
