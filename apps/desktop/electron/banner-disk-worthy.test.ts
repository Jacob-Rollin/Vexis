import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isHeroBannerWorthyDims,
  readRasterImageSize,
} from "./banner-disk-worthy.ts";

describe("banner disk worthy (RGU-473)", () => {
  it("rejects KI-sized Named_Titles dims", () => {
    assert.equal(isHeroBannerWorthyDims(256, 224), false);
    assert.equal(isHeroBannerWorthyDims(320, 240), false);
  });

  it("accepts SGDB-class wide heroes", () => {
    assert.equal(isHeroBannerWorthyDims(1920, 620), true);
    assert.equal(isHeroBannerWorthyDims(1280, 720), true);
  });

  it("reads PNG IHDR size", () => {
    // Minimal PNG header + IHDR with 256×224
    const buf = Buffer.alloc(24);
    buf[0] = 0x89;
    buf[1] = 0x50;
    buf[2] = 0x4e;
    buf[3] = 0x47;
    buf.writeUInt32BE(256, 16);
    buf.writeUInt32BE(224, 20);
    assert.deepEqual(readRasterImageSize(buf), { width: 256, height: 224 });
  });
});
