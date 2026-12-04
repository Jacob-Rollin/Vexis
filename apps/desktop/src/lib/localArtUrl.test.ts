import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isLocalCachedArtUrl } from "./localArtUrl.ts";

describe("isLocalCachedArtUrl", () => {
  it("accepts Electron art protocol and file URLs", () => {
    // Generic *-art:// host — matches desktop cover-art protocol shape.
    assert.equal(isLocalCachedArtUrl("console-art://banner/abc"), true);
    assert.equal(isLocalCachedArtUrl("console-art://local/abc"), true);
    assert.equal(isLocalCachedArtUrl("file:///tmp/banner.png"), true);
  });

  it("rejects https and empty (Worker / CDN burn)", () => {
    assert.equal(
      isLocalCachedArtUrl("https://cdn.example/banner.jpg"),
      false,
    );
    assert.equal(isLocalCachedArtUrl("http://cdn.example/banner.jpg"), false);
    assert.equal(isLocalCachedArtUrl(""), false);
    assert.equal(isLocalCachedArtUrl(null), false);
    assert.equal(isLocalCachedArtUrl("data:image/png;base64,xx"), false);
  });
});
