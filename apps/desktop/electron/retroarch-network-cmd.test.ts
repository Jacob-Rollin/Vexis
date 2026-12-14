import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  parseRetroArchStatus,
  resetOverlayPauseState,
  wasPausedByOverlay,
} from "./retroarch-network-cmd.ts";

describe("parseRetroArchStatus", () => {
  it("detects PLAYING / PAUSED / CONTENTLESS", () => {
    assert.equal(
      parseRetroArchStatus("GET_STATUS PLAYING nes,rom,crc32=0"),
      "PLAYING",
    );
    assert.equal(
      parseRetroArchStatus("GET_STATUS PAUSED snes,game,crc32=1"),
      "PAUSED",
    );
    assert.equal(parseRetroArchStatus("GET_STATUS CONTENTLESS"), "CONTENTLESS");
  });

  it("returns UNKNOWN for empty or odd replies", () => {
    assert.equal(parseRetroArchStatus(null), "UNKNOWN");
    assert.equal(parseRetroArchStatus(""), "UNKNOWN");
    assert.equal(parseRetroArchStatus("huh"), "UNKNOWN");
  });
});

describe("overlay pause flag", () => {
  it("resets cleanly", () => {
    resetOverlayPauseState();
    assert.equal(wasPausedByOverlay(), false);
  });

  it("exports pauseRetroArchForOverlay for Guide open / hold watchdog", async () => {
    const mod = await import("./retroarch-network-cmd.ts");
    assert.equal(typeof mod.pauseRetroArchForOverlay, "function");
    assert.equal(typeof mod.wasPausedByOverlay, "function");
    assert.equal(typeof mod.clearOverlaySpectateLatch, "function");
    assert.equal(typeof mod.wasSpectatingByOverlay, "function");
  });
});

describe("resume helpers are exported", () => {
  it("exposes close/ensure helpers for Guide Resume", async () => {
    const mod = await import("./retroarch-network-cmd.ts");
    assert.equal(typeof mod.closeRetroArchMenuIfOpen, "function");
    assert.equal(typeof mod.ensureRetroArchPlaying, "function");
    assert.equal(typeof mod.resumeRetroArchAfterOverlay, "function");
  });
});
