import assert from "node:assert/strict";
import { describe, it } from "node:test";

/**
 * Mirrors game-metadata-client stale Named_Titles banner gate (RGU-471).
 * Pure string check — no Electron / workspace imports for strip-types.
 */
function isStaleNamedTitlesBannerCache(
  bannerUrl: string | null | undefined,
): boolean {
  const raw = typeof bannerUrl === "string" ? bannerUrl.trim() : "";
  if (!raw) return false;
  return /Named_Titles/i.test(raw);
}

describe("stale Named_Titles Worker banner cache (RGU-471)", () => {
  it("flags Libretro Named_Titles bannerUrl as stale", () => {
    assert.equal(
      isStaleNamedTitlesBannerCache(
        "https://raw.githubusercontent.com/libretro-thumbnails/Nintendo_-_Super_Nintendo_Entertainment_System/master/Named_Titles/Killer%20Instinct%20(USA).png",
      ),
      true,
    );
  });

  it("accepts SGDB hero bannerUrl", () => {
    assert.equal(
      isStaleNamedTitlesBannerCache(
        "https://cdn2.steamgriddb.com/hero/6aed000af86a084f9cb0264161e29dd3.jpg",
      ),
      false,
    );
  });

  it("does not force-refresh null banners (titles without SGDB)", () => {
    assert.equal(isStaleNamedTitlesBannerCache(null), false);
  });
});
