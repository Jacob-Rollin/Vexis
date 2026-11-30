import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  NETPLAY_ALLOWLIST_SYSTEMS,
  isNetplayAllowlistedSystem,
} from "./netplay.ts";

describe("netplay allowlist", () => {
  it("includes 8/16-bit, handhelds, and N64", () => {
    assert.deepEqual([...NETPLAY_ALLOWLIST_SYSTEMS], [
      "NES",
      "SNES",
      "Genesis",
      "N64",
      "Game Boy",
      "Game Boy Color",
      "GBA",
    ]);
  });

  it("accepts library console labels and GB/GBC aliases", () => {
    for (const system of [
      "NES",
      "SNES",
      "Genesis",
      "N64",
      "Game Boy",
      "Game Boy Color",
      "GBA",
      "GB",
      "GBC",
      "Game Boy Advance",
    ]) {
      assert.equal(isNetplayAllowlistedSystem(system), true, system);
    }
  });

  it("rejects PSP, PS1, and DS", () => {
    for (const system of ["PSP", "PS1", "PlayStation", "DS", "3DS"]) {
      assert.equal(isNetplayAllowlistedSystem(system), false, system);
    }
  });
});
