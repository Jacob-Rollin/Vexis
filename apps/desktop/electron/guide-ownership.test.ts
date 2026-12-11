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

  it("falls back to RetroArch HWND while overlay is prewarming", () => {
    assert.equal(
      resolveGuideStealerRefocusHwnd({
        emulating: true,
        overlayHwnd: null,
        shellHwnd: "222",
        raHwnd: "333",
      }),
      "333",
    );
  });

  it("allows null overlay+RA while emulating (cold prewarm)", () => {
    assert.equal(
      resolveGuideStealerRefocusHwnd({
        emulating: true,
        overlayHwnd: null,
        shellHwnd: "222",
      }),
      null,
    );
  });

  it("prefers overlay HWND over RA fallback while emulating", () => {
    assert.equal(
      resolveGuideStealerRefocusHwnd({
        emulating: true,
        overlayHwnd: "111",
        shellHwnd: "222",
        raHwnd: "333",
      }),
      "111",
    );
  });
});
