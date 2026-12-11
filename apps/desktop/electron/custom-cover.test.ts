import assert from "node:assert/strict";
import { describe, it } from "node:test";

/**
 * Pure policy: when customCoverOverride is set, auto-scrape must not
 * propose coverArtUrl / coverRemoteUrl patches.
 */
function coverPatchAllowed(customCoverOverride: boolean): boolean {
  return !customCoverOverride;
}

/** Mirrors displayCoverUrl override preference (renderer). */
function pickDisplayCover(opts: {
  customCoverOverride?: boolean;
  coverArtUrl?: string | null;
  coverRemoteUrl?: string | null;
}): string | null {
  const remote = (opts.coverRemoteUrl || "").trim();
  const local = (opts.coverArtUrl || "").trim();
  if (opts.customCoverOverride) return local || remote || null;
  return remote || local || null;
}

describe("custom cover override policy", () => {
  it("blocks auto cover when override is true", () => {
    assert.equal(coverPatchAllowed(true), false);
  });

  it("allows auto cover when override is false", () => {
    assert.equal(coverPatchAllowed(false), true);
  });

  it("paints local Change Cover over scrape remote", () => {
    assert.equal(
      pickDisplayCover({
        customCoverOverride: true,
        coverArtUrl: "app-art://local/g1?v=1",
        coverRemoteUrl: "https://cdn.example/box.png",
      }),
      "app-art://local/g1?v=1",
    );
  });

  it("after clear prefers remote again", () => {
    assert.equal(
      pickDisplayCover({
        customCoverOverride: false,
        coverArtUrl: "https://cdn.example/box.png",
        coverRemoteUrl: "https://cdn.example/box.png",
      }),
      "https://cdn.example/box.png",
    );
  });

  it("without override still prefers remote (Home/Library default)", () => {
    assert.equal(
      pickDisplayCover({
        customCoverOverride: false,
        coverArtUrl: "app-art://local/g1?v=1",
        coverRemoteUrl: "https://cdn.example/box.png",
      }),
      "https://cdn.example/box.png",
    );
  });
});
