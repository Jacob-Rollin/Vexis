import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  pickDisplayBoundsForGameWindow,
  rectsEqual,
} from "./display-match.ts";

describe("rectsEqual", () => {
  it("matches identical rects and rejects null / drift", () => {
    const a = { x: 1, y: 2, width: 3, height: 4 };
    assert.equal(rectsEqual(a, { ...a }), true);
    assert.equal(rectsEqual(a, { ...a, x: 0 }), false);
    assert.equal(rectsEqual(a, null), false);
    assert.equal(rectsEqual(null, null), false);
  });
});

describe("pickDisplayBoundsForGameWindow", () => {
  const primary = {
    id: 1,
    bounds: { x: 0, y: 0, width: 1920, height: 1080 },
    scaleFactor: 1,
  };
  const secondary = {
    id: 2,
    bounds: { x: 1920, y: 0, width: 2560, height: 1440 },
    scaleFactor: 1,
  };

  it("picks the secondary monitor when the game window lives there", () => {
    const game = { x: 2000, y: 100, width: 2560, height: 1440 };
    const picked = pickDisplayBoundsForGameWindow(
      game,
      [primary, secondary],
      primary,
    );
    assert.deepEqual(picked, secondary.bounds);
  });

  it("picks primary when the game is on primary", () => {
    const game = { x: 0, y: 0, width: 1920, height: 1080 };
    const picked = pickDisplayBoundsForGameWindow(
      game,
      [primary, secondary],
      primary,
    );
    assert.deepEqual(picked, primary.bounds);
  });

  it("handles DPI-scaled secondary (physical rect vs DIP bounds)", () => {
    const hiDpi = {
      id: 3,
      bounds: { x: 1920, y: 0, width: 1920, height: 1080 },
      scaleFactor: 1.5,
    };
    // Physical pixels for a 1.5× 1920×1080 panel sitting to the right.
    const gamePhysical = {
      x: 1920 * 1.5,
      y: 0,
      width: 1920 * 1.5,
      height: 1080 * 1.5,
    };
    const picked = pickDisplayBoundsForGameWindow(
      gamePhysical,
      [primary, hiDpi],
      primary,
    );
    assert.deepEqual(picked, hiDpi.bounds);
  });

  it("falls back to primary when nothing overlaps", () => {
    const game = { x: -9000, y: -9000, width: 10, height: 10 };
    const picked = pickDisplayBoundsForGameWindow(
      game,
      [primary, secondary],
      primary,
    );
    assert.deepEqual(picked, primary.bounds);
  });
});
