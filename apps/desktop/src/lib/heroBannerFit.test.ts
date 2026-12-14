import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  HERO_BANNER_MIN_ASPECT,
  HERO_BANNER_MIN_WIDTH,
  isHeroBannerWorthy,
} from "./heroBannerFit.ts";

describe("isHeroBannerWorthy", () => {
  it("rejects Killer Instinct Named_Titles (256×224)", () => {
    assert.equal(isHeroBannerWorthy(256, 224), false);
  });

  it("rejects GoldenEye Named_Titles (320×240)", () => {
    assert.equal(isHeroBannerWorthy(320, 240), false);
  });

  it("rejects portrait box art even when tall edge is large", () => {
    assert.equal(isHeroBannerWorthy(600, 900), false);
  });

  it("rejects mid-width landscape below min width", () => {
    assert.equal(isHeroBannerWorthy(512, 200), false);
  });

  it("accepts SteamGridDB-style wide heroes", () => {
    assert.equal(isHeroBannerWorthy(1920, 620), true);
    assert.equal(isHeroBannerWorthy(1280, 720), true);
  });

  it("accepts wide art at the min width floor", () => {
    const h = Math.floor(HERO_BANNER_MIN_WIDTH / HERO_BANNER_MIN_ASPECT);
    assert.equal(isHeroBannerWorthy(HERO_BANNER_MIN_WIDTH, h), true);
  });

  it("rejects zero / negative dims", () => {
    assert.equal(isHeroBannerWorthy(0, 620), false);
    assert.equal(isHeroBannerWorthy(1920, 0), false);
  });
});
