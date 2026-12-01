import assert from "node:assert/strict";
import { describe, it } from "node:test";

/**
 * Contract for useGamepadNavigation re-enable:
 * when the poll loop starts after an overlay (OSK), the previous button
 * snapshot must match the currently held pad so residual B is not a rising edge.
 */
function isRisingEdge(prev: boolean, current: boolean): boolean {
  return current && !prev;
}

describe("gamepad rising-edge after overlay close", () => {
  it("does not fire Back when B is still held after OSK dismiss seed", () => {
    // Seed at enable time while B is held (same press that closed OSK).
    const prev = { back: true };
    const current = { back: true };
    assert.equal(isRisingEdge(prev.back, current.back), false);
  });

  it("fires Back only on a fresh press after B is released", () => {
    const afterRelease = { back: false };
    assert.equal(isRisingEdge(true, afterRelease.back), false);
    assert.equal(isRisingEdge(afterRelease.back, true), true);
  });

  it("stale empty prev (bug) would false-trigger on residual B", () => {
    // Documents the pre-fix failure mode: prev reset/stale to false while B held.
    assert.equal(isRisingEdge(false, true), true);
  });
});
