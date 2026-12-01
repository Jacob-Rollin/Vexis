import assert from "node:assert/strict";
import { describe, it } from "node:test";

/**
 * Pure policy: when customCoverOverride is set, auto-scrape must not
 * propose coverArtUrl / coverRemoteUrl patches.
 */
function coverPatchAllowed(customCoverOverride: boolean): boolean {
  return !customCoverOverride;
}

describe("custom cover override policy", () => {
  it("blocks auto cover when override is true", () => {
    assert.equal(coverPatchAllowed(true), false);
  });

  it("allows auto cover when override is false", () => {
    assert.equal(coverPatchAllowed(false), true);
  });
});
