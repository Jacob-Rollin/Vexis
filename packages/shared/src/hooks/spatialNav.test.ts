import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isInDirection,
  pickSpatialNeighbor,
  type SpatialRect,
} from "./spatialNav.ts";

function box(
  left: number,
  top: number,
  width: number,
  height: number,
): SpatialRect {
  return {
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
  };
}

describe("pickSpatialNeighbor", () => {
  it("moves up to the nearest control above, not a forced side route", () => {
    // Layout:  [A] [B]
    //              [C]  ← focus on C; Up should hit B (above), not require Left→A→…
    const rects = [
      box(0, 0, 40, 40), // A
      box(50, 0, 40, 40), // B
      box(50, 60, 40, 40), // C
    ];
    assert.equal(pickSpatialNeighbor(rects, 2, "up"), 1);
  });

  it("moves left to backspace from a key on its right without jumping above", () => {
    // Letter row: … m [⌫]
    // Symbol row: Space Clear Done
    // From Done, Left should prefer Clear; from Clear, Up should reach ⌫.
    const m = box(0, 0, 40, 40);
    const backspace = box(50, 0, 80, 40);
    const clear = box(50, 60, 80, 40);
    const done = box(140, 60, 80, 40);
    const rects = [m, backspace, clear, done];

    assert.equal(pickSpatialNeighbor(rects, 3, "left"), 2); // Done → Clear
    assert.equal(pickSpatialNeighbor(rects, 2, "up"), 1); // Clear → ⌫
    assert.equal(pickSpatialNeighbor(rects, 0, "right"), 1); // m → ⌫
  });

  it("prefers same-row neighbor over a far diagonal", () => {
    const left = box(0, 40, 40, 40);
    const right = box(60, 40, 40, 40);
    const farUpRight = box(200, 0, 40, 40);
    const rects = [left, right, farUpRight];
    assert.equal(pickSpatialNeighbor(rects, 0, "right"), 1);
  });

  it("still reaches a slightly offset neighbor (soft cone, no dead end)", () => {
    // Current tile; neighbor mostly above but shifted right — old cone failed.
    const current = box(0, 80, 100, 40);
    const aboveOffset = box(40, 0, 40, 40);
    const rects = [current, aboveOffset];
    assert.equal(pickSpatialNeighbor(rects, 0, "up"), 1);
  });

  it("returns current index when nothing exists in that direction", () => {
    const only = box(0, 0, 40, 40);
    assert.equal(pickSpatialNeighbor([only], 0, "left"), 0);
  });
});

describe("isInDirection", () => {
  it("uses edges so tall tiles still count as left/right of each other", () => {
    const tall = box(0, 0, 40, 200);
    const short = box(60, 80, 40, 40);
    assert.equal(isInDirection(tall, short, "right"), true);
    assert.equal(isInDirection(short, tall, "left"), true);
  });
});
