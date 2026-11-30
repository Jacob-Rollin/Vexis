import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  n64NetplayAppendConfigBody,
  n64NetplayCoreOptionsBody,
  shouldApplyN64NetplayPreset,
} from "./n64-netplay-preset.ts";

describe("N64 netplay preset", () => {
  it("applies for N64 console or mupen64plus_next core only", () => {
    assert.equal(shouldApplyN64NetplayPreset({ consoleSystem: "N64" }), true);
    assert.equal(
      shouldApplyN64NetplayPreset({
        coreBasename: "mupen64plus_next_libretro",
      }),
      true,
    );
    assert.equal(
      shouldApplyN64NetplayPreset({ consoleSystem: "SNES" }),
      false,
    );
    assert.equal(
      shouldApplyN64NetplayPreset({
        consoleSystem: "Game Boy",
        coreBasename: "gambatte_libretro",
      }),
      false,
    );
  });

  it("locks identical plugins and disables FrameDuping / hi-res / threaded", () => {
    const body = n64NetplayCoreOptionsBody();
    assert.match(body, /mupen64plus-rdp-plugin = "gliden64"/);
    assert.match(body, /mupen64plus-next-rdp-plugin = "gliden64"/);
    assert.match(body, /mupen64plus-rsp-plugin = "hle"/);
    assert.match(body, /mupen64plus-cpucore = "cached_interpreter"/);
    assert.match(body, /mupen64plus-FrameDuping = "False"/);
    assert.match(body, /mupen64plus-ThreadedRenderer = "False"/);
    assert.match(body, /mupen64plus-txHiresEnable = "False"/);
    assert.match(body, /mupen64plus-Framerate = "Original"/);
  });

  it("points appendconfig at core_options_path without rewriting user cfg", () => {
    const cfg = n64NetplayAppendConfigBody(
      "C:\\Users\\test\\retroarch-session\\vexis-n64-netplay-core-options.cfg",
    );
    assert.match(cfg, /core_options_path = "C:\/Users\/test\//);
    assert.match(cfg, /game_specific_options = "false"/);
  });
});
