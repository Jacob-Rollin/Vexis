import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  RA_VIRTUAL_INCOMPATIBLE_BASE,
  RA_VIRTUAL_PATCH_REQUIRED_BASE,
  RA_VIRTUAL_UNTESTED_BASE,
  canonicalizeRaGameId,
  decodeRaVirtualGameId,
  isRaVirtualGameId,
} from "./raVirtualGameId.ts";

describe("isRaVirtualGameId", () => {
  it("flags Connect virtual bases", () => {
    assert.equal(isRaVirtualGameId(279), false);
    assert.equal(isRaVirtualGameId(RA_VIRTUAL_INCOMPATIBLE_BASE), false);
    assert.equal(isRaVirtualGameId(RA_VIRTUAL_INCOMPATIBLE_BASE + 279), true);
    assert.equal(isRaVirtualGameId(RA_VIRTUAL_UNTESTED_BASE + 279), true);
    assert.equal(isRaVirtualGameId(RA_VIRTUAL_PATCH_REQUIRED_BASE + 1), true);
  });
});

describe("decodeRaVirtualGameId", () => {
  it("decodes Killer Instinct USA untested hash id to 279", () => {
    const decoded = decodeRaVirtualGameId(1_100_000_279);
    assert.equal(decoded.gameId, 279);
    assert.equal(decoded.compatibility, "untested");
  });

  it("keeps compatible ids unchanged", () => {
    assert.deepEqual(decodeRaVirtualGameId(279), {
      gameId: 279,
      compatibility: "compatible",
    });
  });

  it("decodes incompatible and patch-required bases", () => {
    assert.deepEqual(decodeRaVirtualGameId(1_000_000_100), {
      gameId: 100,
      compatibility: "incompatible",
    });
    assert.deepEqual(decodeRaVirtualGameId(1_200_000_050), {
      gameId: 50,
      compatibility: "patch-required",
    });
  });
});

describe("canonicalizeRaGameId", () => {
  it("maps KI USA virtual id to the 53-cheev set", () => {
    assert.equal(canonicalizeRaGameId(1_100_000_279), 279);
    assert.equal(canonicalizeRaGameId(279), 279);
  });

  it("returns null for missing / non-positive", () => {
    assert.equal(canonicalizeRaGameId(null), null);
    assert.equal(canonicalizeRaGameId(undefined), null);
    assert.equal(canonicalizeRaGameId(0), null);
    assert.equal(canonicalizeRaGameId(-1), null);
  });
});
