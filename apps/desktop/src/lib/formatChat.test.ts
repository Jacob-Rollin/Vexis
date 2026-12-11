import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CHAT_STAMP_GAP_MS,
  formatBubbleClock,
  formatTimeCluster,
  shouldShowChatDivider,
  shouldShowTimeCluster,
} from "./format.ts";

function isoAt(ms: number): string {
  return new Date(ms).toISOString();
}

describe("friends chat time clusters", () => {
  it("opens a cluster on the first message and after a 5m gap", () => {
    const t0 = Date.parse("2026-12-11T20:00:00.000Z");
    assert.equal(shouldShowTimeCluster(isoAt(t0), null), true);
    assert.equal(
      shouldShowTimeCluster(isoAt(t0 + CHAT_STAMP_GAP_MS - 1), isoAt(t0)),
      false,
    );
    assert.equal(
      shouldShowTimeCluster(isoAt(t0 + CHAT_STAMP_GAP_MS), isoAt(t0)),
      true,
    );
  });

  it("keeps quiet day dividers only across calendar days", () => {
    const morning = Date.parse("2026-12-10T16:00:00.000Z");
    const laterSameDay = morning + 3 * 60 * 1000;
    const nextDay = Date.parse("2026-12-11T16:00:00.000Z");
    assert.equal(
      shouldShowChatDivider(isoAt(laterSameDay), isoAt(morning)),
      false,
    );
    assert.equal(shouldShowChatDivider(isoAt(nextDay), isoAt(morning)), true);
    assert.equal(shouldShowChatDivider(isoAt(morning), null), false);
  });

  it("formats today clusters and soft clocks", () => {
    const now = new Date();
    const todayIso = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      14,
      56,
    ).toISOString();
    const label = formatTimeCluster(todayIso);
    assert.match(label, /^Today at /);
    const clock = formatBubbleClock(todayIso);
    assert.ok(clock.length > 0);
  });
});
