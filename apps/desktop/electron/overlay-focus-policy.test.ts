import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  classifyOverlayBlurFocus,
  isGuideFocusStealerProcess,
  isRetroArchLikeProcess,
  shouldRefocusOverlayAfterStealerDismiss,
  shouldSkipElectronShowForOverlayReassert,
  shouldSkipOverlayBlurReclaim,
  shouldUseQuietOverlayForeground,
} from "./overlay-focus-policy.ts";

describe("overlay focus policy (Guide open)", () => {
  it("flags Game Bar / Steam / Start as stealers", () => {
    assert.equal(isGuideFocusStealerProcess("GameBar"), true);
    assert.equal(isGuideFocusStealerProcess("steam.exe"), true);
    assert.equal(isGuideFocusStealerProcess("StartMenuExperienceHost"), true);
    assert.equal(isGuideFocusStealerProcess("Cursor"), false);
  });

  it("flags RetroArch as reclaim target", () => {
    assert.equal(isRetroArchLikeProcess("retroarch"), true);
    assert.equal(isRetroArchLikeProcess("retroarch_qt"), true);
    assert.equal(isRetroArchLikeProcess("notepad"), false);
  });

  it("yields when FG is an intentional second-monitor app", () => {
    assert.equal(
      classifyOverlayBlurFocus({
        fgProcessName: "Cursor",
        fgPid: 4242,
        overlayPid: 100,
      }),
      "yield",
    );
    assert.equal(
      classifyOverlayBlurFocus({
        fgProcessName: "chrome",
        fgPid: 9,
        overlayPid: 100,
      }),
      "yield",
    );
  });

  it("reclaims for stealers, RA, same PID, or unknown FG", () => {
    assert.equal(
      classifyOverlayBlurFocus({
        fgProcessName: "GameBar",
        fgPid: 1,
        overlayPid: 100,
      }),
      "reclaim",
    );
    assert.equal(
      classifyOverlayBlurFocus({
        fgProcessName: "retroarch",
        fgPid: 2,
        overlayPid: 100,
      }),
      "reclaim",
    );
    assert.equal(
      classifyOverlayBlurFocus({
        fgProcessName: "electron",
        fgPid: 100,
        overlayPid: 100,
      }),
      "reclaim",
    );
    assert.equal(
      classifyOverlayBlurFocus({
        fgProcessName: null,
        fgPid: null,
        overlayPid: 100,
      }),
      "reclaim",
    );
    // Foreign PID with empty name (probe flake) must still yield.
    assert.equal(
      classifyOverlayBlurFocus({
        fgProcessName: null,
        fgPid: 4242,
        overlayPid: 100,
      }),
      "yield",
    );
  });

  it("skips overlay SetForeground after stealer dismiss while user yielded", () => {
    assert.equal(
      shouldRefocusOverlayAfterStealerDismiss({ userYieldedFocus: true }),
      false,
    );
    assert.equal(
      shouldRefocusOverlayAfterStealerDismiss({ userYieldedFocus: false }),
      true,
    );
  });

  it("skips Electron show() when Guide overlay is already visible", () => {
    assert.equal(
      shouldSkipElectronShowForOverlayReassert({ alreadyVisible: true }),
      true,
    );
    assert.equal(
      shouldSkipElectronShowForOverlayReassert({ alreadyVisible: false }),
      false,
    );
  });

  it("uses quiet FG when Guide overlay is already visible", () => {
    assert.equal(
      shouldUseQuietOverlayForeground({ alreadyVisible: true }),
      true,
    );
    // First Guide open after Play — strong FG required (0.2.129 blank blade).
    assert.equal(
      shouldUseQuietOverlayForeground({ alreadyVisible: false }),
      false,
    );
  });

  it("skips blur reclaim when overlay still focused or same-PID flap", () => {
    assert.equal(
      shouldSkipOverlayBlurReclaim({
        overlayIsFocused: true,
        decision: "reclaim",
        samePid: false,
      }),
      true,
    );
    assert.equal(
      shouldSkipOverlayBlurReclaim({
        overlayIsFocused: false,
        decision: "reclaim",
        samePid: true,
      }),
      true,
    );
    assert.equal(
      shouldSkipOverlayBlurReclaim({
        overlayIsFocused: false,
        decision: "reclaim",
        samePid: false,
      }),
      false,
    );
  });
});
