import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  _resetGameBarSuppressForTests,
  _stealerBurstTestState,
  dismissOsGuideStealersBurst,
  getGameBarGuideHookStatus,
  getGuideConflictsStatus,
  isGameBarNexusSessionApplied,
  parseRegDword,
  prewarmOsGuideStealers,
  stopOsGuideStealersWorker,
} from "./game-bar-suppress.ts";

describe("parseRegDword", () => {
  it("parses enabled nexus DWORD", () => {
    const stdout = `
HKEY_CURRENT_USER\\Software\\Microsoft\\GameBar
    UseNexusForGameBarEnabled    REG_DWORD    0x1
`;
    assert.equal(parseRegDword(stdout), 1);
  });

  it("parses disabled nexus DWORD", () => {
    const stdout = `
HKEY_CURRENT_USER\\Software\\Microsoft\\GameBar
    UseNexusForGameBarEnabled    REG_DWORD    0x0
`;
    assert.equal(parseRegDword(stdout), 0);
  });

  it("parses Steam Guide DWORD by value name", () => {
    const stdout = `
HKEY_CURRENT_USER\\Software\\Valve\\Steam
    bUseXboxGuideButton    REG_DWORD    0x1
`;
    assert.equal(parseRegDword(stdout, "bUseXboxGuideButton"), 1);
    assert.equal(parseRegDword(stdout, "UseNexusForGameBarEnabled"), null);
  });

  it("returns null when the value is missing", () => {
    assert.equal(parseRegDword("ERROR: The system was unable to find"), null);
    assert.equal(parseRegDword(""), null);
  });
});

describe("dismissOsGuideStealersBurst coalesce", () => {
  it("starts one burst and collapses rapid re-entry to a single pass", () => {
    _resetGameBarSuppressForTests();
    dismissOsGuideStealersBurst({ delaysMs: [0, 50, 100] });
    const first = _stealerBurstTestState();
    assert.equal(first.generation, 1);
    assert.equal(first.pendingTimers, 2);

    dismissOsGuideStealersBurst({ delaysMs: [0, 50, 100, 200, 400] });
    const second = _stealerBurstTestState();
    // Coalesced — generation stays 1; no extra delayed timers scheduled.
    assert.equal(second.generation, 1);
    assert.equal(second.pendingTimers, 2);
    assert.ok(second.lastAt > 0);
  });
});

describe("prewarmOsGuideStealers", () => {
  it("is safe to call on any platform", () => {
    _resetGameBarSuppressForTests();
    assert.doesNotThrow(() => {
      prewarmOsGuideStealers();
      stopOsGuideStealersWorker();
    });
  });
});

describe("getGameBarGuideHookStatus", () => {
  it("reports sessionApplied false after reset", async () => {
    _resetGameBarSuppressForTests();
    assert.equal(isGameBarNexusSessionApplied(), false);
    const status = await getGameBarGuideHookStatus();
    assert.equal(status.sessionApplied, false);
    assert.equal(status.platform, process.platform);
    if (process.platform !== "win32") {
      assert.equal(status.useNexus, null);
      assert.equal(status.claimed, false);
    }
  });
});

describe("getGuideConflictsStatus", () => {
  it("reports no Steam / XboxPcApp on non-Windows after reset", async () => {
    _resetGameBarSuppressForTests();
    const status = await getGuideConflictsStatus();
    assert.equal(status.platform, process.platform);
    assert.equal(status.steamGuideSuppressApplied, false);
    if (process.platform !== "win32") {
      assert.equal(status.steamRunning, false);
      assert.equal(status.steamGuideDword, null);
      assert.equal(status.xboxPcAppRunning, false);
      assert.equal(status.xboxStealerRunning, false);
    } else {
      assert.equal(typeof status.xboxPcAppRunning, "boolean");
      assert.equal(status.xboxStealerRunning, status.xboxPcAppRunning);
    }
  });
});
