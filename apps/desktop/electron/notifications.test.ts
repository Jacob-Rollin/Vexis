import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { medalIdFromNotification } from "../src/lib/notifications.ts";

describe("medalIdFromNotification", () => {
  it("prefers explicit medalId", () => {
    assert.equal(
      medalIdFromNotification({
        kind: "medal",
        id: "medal-sys_first_friend-1",
        medalId: "sys_first_friend",
      }),
      "sys_first_friend",
    );
  });

  it("parses medal-${id}-${timestamp} ids", () => {
    assert.equal(
      medalIdFromNotification({
        kind: "medal",
        id: "medal-sys_first_boot-1733000000000",
      }),
      "sys_first_boot",
    );
  });

  it("parses ra-${achievementId} medal notification ids", () => {
    assert.equal(
      medalIdFromNotification({
        kind: "medal",
        id: "medal-ra-85541-1733000000000",
      }),
      "ra-85541",
    );
  });

  it("returns null for non-medal kinds", () => {
    assert.equal(
      medalIdFromNotification({
        kind: "friendship",
        id: "friendship-abc",
      }),
      null,
    );
  });
});
