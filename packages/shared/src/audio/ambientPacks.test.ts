import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AMBIENT_PAD_PACKS,
  DEFAULT_AMBIENT_PAD_PACK,
  normalizeAmbientPadPack,
} from "./ambientPacks.ts";

describe("ambientPadPacks", () => {
  it("defaults to Obsidian Drift", () => {
    assert.equal(DEFAULT_AMBIENT_PAD_PACK, "obsidian-drift");
    assert.equal(normalizeAmbientPadPack(null), "obsidian-drift");
    assert.equal(normalizeAmbientPadPack("nope"), "obsidian-drift");
    const drift = AMBIENT_PAD_PACKS.find((p) => p.id === "obsidian-drift");
    assert.ok(drift);
    assert.equal(drift!.label, "Obsidian Drift");
  });

  it("accepts Obsidian Drift, Midnight Cartridge, and Off", () => {
    for (const id of [
      "obsidian-drift",
      "midnight-cartridge",
      "off",
    ] as const) {
      assert.equal(normalizeAmbientPadPack(id), id);
    }
  });

  it("migrates legacy warm-pad ids to Obsidian Drift", () => {
    for (const id of ["hearth", "plaza", "arcade-glow", "crt-hum"]) {
      assert.equal(normalizeAmbientPadPack(id), "obsidian-drift");
    }
  });
});
