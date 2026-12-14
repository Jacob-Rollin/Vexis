import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isFridayNightCouchLocal,
  isNightOwlLocalHour,
  isNightShiftLocalHour,
  localHour,
} from "./localClock.ts";

describe("localHour", () => {
  it("reads Date#getHours (wall clock)", () => {
    // `new Date(y, m, d, h, …)` is always local wall clock.
    const evening = new Date(2026, 2, 2, 20, 30, 0);
    assert.equal(localHour(evening), 20);
    assert.equal(evening.getHours(), 20);
  });
});

describe("isNightOwlLocalHour", () => {
  it("awards only midnight–4 local", () => {
    assert.equal(isNightOwlLocalHour(0), true);
    assert.equal(isNightOwlLocalHour(4), true);
    assert.equal(isNightOwlLocalHour(5), false);
    assert.equal(isNightOwlLocalHour(20), false);
    assert.equal(isNightOwlLocalHour(22), false);
  });

  it("rejects 8:30 PM local (UTC-confused 2:30 AM would wrongly pass)", () => {
    // Jacob dogfood: ~8:30 PM America/Chicago must not unlock Night Owl.
    const eightThirtyPm = new Date(2026, 2, 2, 20, 30, 0);
    assert.equal(isNightOwlLocalHour(eightThirtyPm), false);
    const twoThirtyAm = new Date(2026, 2, 3, 2, 30, 0);
    assert.equal(isNightOwlLocalHour(twoThirtyAm), true);
  });
});

describe("isNightShiftLocalHour", () => {
  it("awards 10 PM–3 AM local only", () => {
    assert.equal(isNightShiftLocalHour(21), false);
    assert.equal(isNightShiftLocalHour(22), true);
    assert.equal(isNightShiftLocalHour(0), true);
    assert.equal(isNightShiftLocalHour(2), true);
    assert.equal(isNightShiftLocalHour(3), false);
    const eightThirtyPm = new Date(2026, 2, 2, 20, 30, 0);
    assert.equal(isNightShiftLocalHour(eightThirtyPm), false);
  });
});

describe("isFridayNightCouchLocal", () => {
  it("awards Fri/Sat after 7 PM local only", () => {
    // 2026-03-06 is Friday; 2026-03-07 is Saturday; 2026-03-08 is Sunday.
    assert.equal(isFridayNightCouchLocal(new Date(2026, 2, 6, 18, 59, 0)), false);
    assert.equal(isFridayNightCouchLocal(new Date(2026, 2, 6, 19, 0, 0)), true);
    assert.equal(isFridayNightCouchLocal(new Date(2026, 2, 7, 22, 0, 0)), true);
    assert.equal(isFridayNightCouchLocal(new Date(2026, 2, 8, 20, 0, 0)), false);
    assert.equal(isFridayNightCouchLocal(new Date(2026, 2, 5, 21, 0, 0)), false);
  });
});
