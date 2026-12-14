import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildAutoCoreArgv,
  expandArgs,
  formatArgvForDisplay,
} from "./launch-argv.ts";
import { buildNetplayArgv } from "./netplay.ts";

describe("expandArgs — spaced ROM / core paths", () => {
  it("keeps unquoted {core} and {rom} as single argv tokens", () => {
    const core =
      "C:\\Users\\Jacob\\AppData\\Roaming\\Vexis\\libretro-cores\\mupen64plus_next_libretro.dll";
    const rom = "D:\\Roms\\N64\\Super Mario 64 (USA).z64";
    const args = expandArgs("-L {core} {rom}", { rom, core });
    assert.deepEqual(args, ["-L", core, rom]);
  });

  it("still supports quoted placeholders", () => {
    const core = "/home/user/cores/mupen64plus_next_libretro.so";
    const rom = "/home/user/roms/Super Mario 64.z64";
    const args = expandArgs('-L "{core}" "{rom}"', { rom, core });
    assert.deepEqual(args, ["-L", core, rom]);
  });

  it("does not split spaces inside substituted paths", () => {
    const rom = "/roms/Path With Spaces/game.z64";
    const args = expandArgs("{rom}", { rom });
    assert.deepEqual(args, [rom]);
    assert.equal(args.length, 1);
  });
});

describe("buildAutoCoreArgv", () => {
  it("emits -L core rom without shell quoting", () => {
    assert.deepEqual(
      buildAutoCoreArgv(
        "C:\\cores\\mupen64plus_next_libretro.dll",
        "D:\\Roms\\Super Mario 64.z64",
      ),
      [
        "-L",
        "C:\\cores\\mupen64plus_next_libretro.dll",
        "D:\\Roms\\Super Mario 64.z64",
      ],
    );
  });
});

describe("formatArgvForDisplay", () => {
  it("quotes tokens with whitespace for readable errors", () => {
    const shown = formatArgvForDisplay([
      "-f",
      "-L",
      "C:\\cores\\mupen64plus_next_libretro.dll",
      "D:\\Roms\\Super Mario 64.z64",
      "--appendconfig",
      "C:\\Users\\Jacob\\AppData\\Roaming\\Vexis\\retroarch-session\\vexis-seamless.cfg",
    ]);
    assert.match(shown, /"D:\\Roms\\Super Mario 64\.z64"/);
    assert.doesNotMatch(shown, /--host/);
  });
});

describe("solo Play vs netplay argv", () => {
  it("buildNetplayArgv adds host flags only when called", () => {
    const host = buildNetplayArgv({
      role: "host",
      nick: "Jacob",
      password: "abc123",
      mode: "relay",
    });
    assert.ok(host.includes("--host"));
    assert.ok(host.some((a) => a.startsWith("--nick=")));
    assert.ok(host.some((a) => a.startsWith("--port=")));
    // RA has no --password CLI; password stays in appendconfig only.
    assert.equal(
      host.some((a) => a.startsWith("--password")),
      false,
    );
  });

  it("solo launch argv stays free of netplay flags", () => {
    const solo = buildAutoCoreArgv(
      "C:\\cores\\mupen64plus_next_libretro.dll",
      "D:\\Roms\\Super Mario 64.z64",
    );
    const display = formatArgvForDisplay(["-f", ...solo]);
    assert.equal(solo.includes("--host"), false);
    assert.doesNotMatch(display, /--nick|--port|--password|--host|--connect/);
  });
});
