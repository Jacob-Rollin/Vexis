import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { COVER_FILL_MIN_HW, coverObjectFit } from "./coverArtFit.ts";

describe("coverObjectFit", () => {
  it("uses contain for landscape N64/SNES-style art", () => {
    assert.equal(coverObjectFit(640, 480), "contain");
    assert.equal(coverObjectFit(800, 500), "contain");
  });

  it("uses contain for square custom covers", () => {
    assert.equal(coverObjectFit(512, 512), "contain");
    assert.equal(coverObjectFit(1000, 1000), "contain");
  });

  it("uses cover for tall / near-3:4 portrait box art", () => {
    assert.equal(coverObjectFit(300, 400), "cover"); // exact 3:4
    assert.equal(coverObjectFit(400, 600), "cover"); // 2:3
    assert.equal(coverObjectFit(100, Math.ceil(100 * COVER_FILL_MIN_HW)), "cover");
  });

  it("falls back to contain for invalid dimensions", () => {
    assert.equal(coverObjectFit(0, 400), "contain");
    assert.equal(coverObjectFit(300, 0), "contain");
  });
});
