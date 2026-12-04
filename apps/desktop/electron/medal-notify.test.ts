import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { OverlayMedalToastPayload } from "./medal-notify.ts";

describe("OverlayMedalToastPayload", () => {
  it("carries fields the Guide overlay toast renders", () => {
    const payload: OverlayMedalToastPayload = {
      medalId: "ra-8047",
      title: "Mastodon",
      description: "Beat Stage Clear as Zach",
      vxValue: 10,
      tier: "standard",
      vxScore: 120,
      syncLevel: 2,
    };
    assert.equal(payload.medalId.startsWith("ra-"), true);
    assert.ok(payload.title.length > 0);
    assert.equal(typeof payload.vxValue, "number");
  });
});
