import assert from "node:assert/strict";
import test from "node:test";
import {
  expectedCoreNames,
  isPs1ConsoleSystem,
  preferPs1CueContent,
  PS1_CORE_CANDIDATES,
} from "./cores.ts";

test("isPs1ConsoleSystem recognizes PS1 labels", () => {
  assert.equal(isPs1ConsoleSystem("PS1"), true);
  assert.equal(isPs1ConsoleSystem("PlayStation"), true);
  assert.equal(isPs1ConsoleSystem("N64"), false);
});

test("expectedCoreNames: PS1 .bin prefers SwanStation not Genesis", () => {
  const names = expectedCoreNames(".bin", "PS1");
  assert.deepEqual(names, [...PS1_CORE_CANDIDATES]);
  assert.equal(names[0], "swanstation_libretro");
});

test("expectedCoreNames: unlabeled .bin still prefers Genesis", () => {
  const names = expectedCoreNames(".bin");
  assert.equal(names[0], "genesis_plus_gx_libretro");
});

test("expectedCoreNames: .cue prefers SwanStation before pcsx_rearmed", () => {
  const names = expectedCoreNames(".cue");
  assert.equal(names[0], "swanstation_libretro");
  assert.ok(names.includes("pcsx_rearmed_libretro"));
});

test("preferPs1CueContent no-ops for N64", () => {
  const hit = preferPs1CueContent(
    "C:\\Roms\\N64\\game.z64",
    ".z64",
    "N64",
  );
  assert.equal(hit.extension, ".z64");
  assert.match(hit.filePath, /game\.z64$/i);
});
