import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveGuideStealerRefocusHwnd } from "./guide-stealer-refocus.ts";

describe("resolveGuideStealerRefocusHwnd", () => {
  it("uses overlay HWND while emulating", () => {
    assert.equal(
      resolveGuideStealerRefocusHwnd({
        emulating: true,
        overlayHwnd: "111",
        shellHwnd: "222",
      }),
      "111",
    );
  });

  it("uses shell HWND when not emulating (never stale overlay)", () => {
    assert.equal(
      resolveGuideStealerRefocusHwnd({
        emulating: false,
        overlayHwnd: "111",
        shellHwnd: "222",
      }),
      "222",
    );
  });

  it("returns null when the shell HWND is missing off-emulator", () => {
    assert.equal(
      resolveGuideStealerRefocusHwnd({
        emulating: false,
        overlayHwnd: "111",
        shellHwnd: null,
      }),
      null,
    );
  });

  it("allows null overlay while emulating (prewarm race)", () => {
    assert.equal(
      resolveGuideStealerRefocusHwnd({
        emulating: true,
        overlayHwnd: null,
        shellHwnd: "222",
      }),
      null,
    );
  });
});
