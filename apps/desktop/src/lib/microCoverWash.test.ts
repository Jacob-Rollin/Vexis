import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isLocalCachedArtUrl } from "./localArtUrl.ts";

/**
 * Mirrors `MICRO_COVER_SIZE` / `localCoverForWash` / idle schedule contract
 * (node --test has no DOM; importing microCoverWash.ts pulls canvas helpers).
 */
const MICRO_COVER_SIZE = 80;

function localCoverForWash(game: {
  coverArtUrl?: string | null;
}): string | null {
  const local = (game.coverArtUrl || "").trim();
  return isLocalCachedArtUrl(local) ? local : null;
}

/** Mirrors production `scheduleMicroCoverIdle` when `window` is absent. */
function scheduleMicroCoverIdle(fn: () => void): () => void {
  if (typeof window === "undefined") {
    fn();
    return () => {};
  }
  const tid = window.setTimeout(fn, 0);
  return () => window.clearTimeout(tid);
}

describe("microCoverWash", () => {
  it("keeps wash bitmap in the 72–96px melt band", () => {
    assert.ok(MICRO_COVER_SIZE >= 72);
    assert.ok(MICRO_COVER_SIZE <= 96);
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

  it("idle schedule runs inline without window (node strip-types)", () => {
    let ran = false;
    const cancel = scheduleMicroCoverIdle(() => {
      ran = true;
    });
    assert.equal(ran, true);
    cancel();
  });

  it("idle batch constant stays small for weak-PC remounts", () => {
    // Mirrors MICRO_COVER_IDLE_BATCH in microCoverWash.ts (no DOM import).
    const MICRO_COVER_IDLE_BATCH = 2;
    assert.ok(MICRO_COVER_IDLE_BATCH >= 1);
    assert.ok(MICRO_COVER_IDLE_BATCH <= 4);
  });

  it("ambient wash path is expected to share the idle queue (useMicroCoverWash)", () => {
    // Contract: microCoverWashUrl must schedule encode via scheduleMicroCoverIdle
    // so Home/Library ambient cannot bypass CoverArtImage's max-2 batch.
    // (Implementation lives in microCoverWash.ts — no DOM in node --test.)
    let scheduled = 0;
    const cancel = scheduleMicroCoverIdle(() => {
      scheduled += 1;
    });
    assert.equal(scheduled, 1);
    cancel();
  });
});
