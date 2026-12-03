import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AMBIENT_PAD_PACKS,
  DEFAULT_AMBIENT_PAD_PACK,
  normalizeAmbientPadPack,
} from "./ambientPacks.ts";

describe("ambientPadPacks", () => {
  it("defaults to warmest hearth pack", () => {
    assert.equal(DEFAULT_AMBIENT_PAD_PACK, "hearth");
    assert.equal(normalizeAmbientPadPack(null), "hearth");
    assert.equal(normalizeAmbientPadPack("nope"), "hearth");
    const hearth = AMBIENT_PAD_PACKS.find((p) => p.id === "hearth");
    assert.ok(hearth);
    assert.equal(hearth!.warmthRank, 0);
  });

  it("accepts the four warm console beds", () => {
    for (const id of ["hearth", "plaza", "arcade-glow", "crt-hum"] as const) {
      assert.equal(normalizeAmbientPadPack(id), id);
    }
  });
});
