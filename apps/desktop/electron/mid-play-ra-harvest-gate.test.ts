import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  _resetMidPlayPadActivityForTests,
  hasRecentMidPlayPadActivity,
  lastMidPlayPadActivityAt,
  noteMidPlayPadActivity,
} from "./mid-play-pad-activity.ts";

describe("mid-play RA harvest pad activity", () => {
  it("notes and reports recent pad activity", () => {
    _resetMidPlayPadActivityForTests();
    assert.equal(hasRecentMidPlayPadActivity(90_000), false);
    noteMidPlayPadActivity(Date.now());
    assert.ok(lastMidPlayPadActivityAt() > 0);
    assert.equal(hasRecentMidPlayPadActivity(90_000), true);
  });

  it("treats stale activity as not recent", () => {
    _resetMidPlayPadActivityForTests();
    noteMidPlayPadActivity(Date.now() - 120_000);
    assert.equal(hasRecentMidPlayPadActivity(90_000), false);
  });
});
