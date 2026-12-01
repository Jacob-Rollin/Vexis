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

  it("prefers the nearer header row over a perfectly aligned distant tile", () => {
    // Top tab → Library search/Refresh row → tall cover tile under the tab.
    // Without nearest-band, Down from the tab jumps straight to the tile.
    const primaryLibrary = box(390, 10, 80, 36);
    const filter = box(520, 90, 180, 36);
    const refresh = box(710, 90, 110, 36);
    const card = box(360, 260, 140, 180);
    const rects = [primaryLibrary, filter, refresh, card];

    assert.equal(pickSpatialNeighbor(rects, 0, "down"), 1); // tab → filter
    assert.equal(pickSpatialNeighbor(rects, 1, "right"), 2); // filter → Refresh
    assert.equal(pickSpatialNeighbor(rects, 3, "up"), 1); // card → filter band
  });

  it("reaches Friends Invite with Right from the username field and Up from a row", () => {
    const add = box(520, 160, 200, 40);
    const send = box(730, 160, 120, 40);
    const refresh = box(860, 160, 80, 40);
    const row = box(520, 230, 400, 56);
    const rects = [add, send, refresh, row];

    assert.equal(pickSpatialNeighbor(rects, 0, "right"), 1); // add → Invite
    assert.equal(pickSpatialNeighbor(rects, 3, "up"), 1); // row → Invite
  });

  it("snaps along a Home tile row before jumping to a distant action CTA", () => {
    // [tile0] [tile1] [tile2]
    //              [Full library]  farther down, centered under tile1
    const tile0 = box(40, 200, 140, 160);
    const tile1 = box(200, 200, 140, 160);
    const tile2 = box(360, 200, 140, 160);
    const fullLibrary = box(200, 420, 160, 44);
    const rects = [tile0, tile1, tile2, fullLibrary];

    assert.equal(pickSpatialNeighbor(rects, 0, "right"), 1); // stay in row
    assert.equal(pickSpatialNeighbor(rects, 1, "right"), 2);
    assert.equal(pickSpatialNeighbor(rects, 1, "down"), 3); // then to CTA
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
