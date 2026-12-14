import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  RA_VIRTUAL_INCOMPATIBLE_BASE,
  RA_VIRTUAL_PATCH_REQUIRED_BASE,
  RA_VIRTUAL_UNTESTED_BASE,
  canonicalizeRaGameId,
  decodeRaVirtualGameId,
  isRaVirtualGameId,
  inferRaHashCompatibilityFromMd5,
  snesHasCopierHeader,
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

describe("snesHasCopierHeader", () => {
  it("detects 512-byte copier header by size modulo", () => {
    assert.equal(snesHasCopierHeader(4_194_304), false);
    assert.equal(snesHasCopierHeader(4_194_304 + 512), true);
    assert.equal(snesHasCopierHeader(512), false);
  });
});

describe("inferRaHashCompatibilityFromMd5", () => {
  it("flags KI USA v1.0 / Europe as untested and Rev 1 as compatible", () => {
    assert.equal(
      inferRaHashCompatibilityFromMd5("2bb72e91f9b2ac505d917607c23e92ce"),
      "untested",
    );
    assert.equal(
      inferRaHashCompatibilityFromMd5("9d0c50c8c1c5970c67c0fc41a23fb8b8"),
      "untested",
    );
    assert.equal(
      inferRaHashCompatibilityFromMd5("c9b698cf98f1aede7a87c1e449384632"),
      "compatible",
    );
    assert.equal(inferRaHashCompatibilityFromMd5("deadbeef"), null);
  });
});
