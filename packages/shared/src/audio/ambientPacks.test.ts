import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AMBIENT_PAD_PACKS,
  DEFAULT_AMBIENT_PAD_PACK,
  normalizeAmbientPadPack,
} from "./ambientPacks.ts";

describe("ambientPadPacks", () => {
  it("defaults to Cartridge Wave", () => {
    assert.equal(DEFAULT_AMBIENT_PAD_PACK, "cartridge-wave");
    assert.equal(normalizeAmbientPadPack(null), "cartridge-wave");
    assert.equal(normalizeAmbientPadPack("nope"), "cartridge-wave");
    const cart = AMBIENT_PAD_PACKS.find((p) => p.id === "cartridge-wave");
    assert.ok(cart);
    assert.equal(cart!.label, "Cartridge Wave");
  });

  it("accepts Cartridge Wave, Glass Pad, Chip Hush, and Off", () => {
    for (const id of [
      "cartridge-wave",
      "glass-pad",
      "chip-hush",
      "off",
    ] as const) {
      assert.equal(normalizeAmbientPadPack(id), id);
    }
  });

  it("migrates legacy pack ids to Cartridge Wave", () => {
    for (const id of [
      "hearth",
      "plaza",
      "arcade-glow",
      "crt-hum",
      "obsidian-drift",
      "midnight-cartridge",
    ]) {
      assert.equal(normalizeAmbientPadPack(id), "cartridge-wave");
    }
  });
});
