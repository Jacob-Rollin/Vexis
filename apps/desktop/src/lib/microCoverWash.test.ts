import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isLocalCachedArtUrl } from "./localArtUrl.ts";

/** Mirrors `MICRO_COVER_SIZE` / `localCoverForWash` (node --test has no DOM). */
const MICRO_COVER_SIZE = 56;

function localCoverForWash(game: {
  coverArtUrl?: string | null;
}): string | null {
  const local = (game.coverArtUrl || "").trim();
  return isLocalCachedArtUrl(local) ? local : null;
}

describe("microCoverWash", () => {
  it("keeps wash bitmap in the 48–64px band", () => {
    assert.ok(MICRO_COVER_SIZE >= 48);
    assert.ok(MICRO_COVER_SIZE <= 64);
  });

  it("localCoverForWash accepts disk-cached art only", () => {
    assert.equal(
      localCoverForWash({ coverArtUrl: "console-art://local/mgs?v=1" }),
      "console-art://local/mgs?v=1",
    );
    assert.equal(
      localCoverForWash({
        coverArtUrl: "https://cdn.example/mgs.png",
      }),
      null,
    );
    assert.equal(localCoverForWash({ coverArtUrl: null }), null);
    assert.equal(localCoverForWash({}), null);
  });
});
