import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  hasWideHeroBannerRemote,
  needsPublicBanner,
} from "./scraper-banner-need.ts";

describe("needsPublicBanner (RGU-470)", () => {
  it("still needs scrape when remote is Libretro Named_Titles", () => {
    assert.equal(
      needsPublicBanner({
        bannerRemoteUrl:
          "https://raw.githubusercontent.com/libretro-thumbnails/Nintendo_-_Super_Nintendo_Entertainment_System/master/Named_Titles/Killer%20Instinct%20(USA).png",
      }),
      true,
    );
    assert.equal(
      hasWideHeroBannerRemote(
        "https://raw.githubusercontent.com/libretro-thumbnails/Nintendo_-_Super_Nintendo_Entertainment_System/master/Named_Titles/Killer%20Instinct%20(USA).png",
      ),
      false,
    );
  });

  it("is satisfied by an SGDB hero remote with local disk art", () => {
    assert.equal(
      needsPublicBanner({
        bannerRemoteUrl:
          "https://cdn2.steamgriddb.com/hero/6aed000af86a084f9cb0264161e29dd3.jpg",
        bannerArtUrl: "local-art://banner/ki",
      }),
      false,
    );
  });

  it("still needs scrape when SGDB remote exists but local banner is null", () => {
    assert.equal(
      needsPublicBanner({
        bannerRemoteUrl:
          "https://cdn2.steamgriddb.com/hero/6aed000af86a084f9cb0264161e29dd3.jpg",
        bannerArtUrl: null,
      }),
      true,
    );
  });

  it("needs scrape when remote is missing", () => {
    assert.equal(needsPublicBanner({ bannerRemoteUrl: null }), true);
  });
});
