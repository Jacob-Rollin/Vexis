import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isLocalCachedArtUrl } from "./localArtUrl.ts";

/**
 * Old Attract picker (pre-fix): local `*-art://` / `file:` only.
 * Dropped scrape/Store remotes and https coverArtUrl — only Change Cover
 * local overrides tended to float (dogfood ~0.2.93 idle screen).
 */
function legacyLocalOnlyCover(game: {
  coverArtUrl?: string | null;
}): string | null {
  const url = (game.coverArtUrl || "").trim();
  return isLocalCachedArtUrl(url) ? url : null;
}

/** Mirrors renderer `displayCoverUrl` (Attract / Jump Back In / Library). */
function attractDisplayCover(opts: {
  customCoverOverride?: boolean | null;
  coverArtUrl?: string | null;
  coverRemoteUrl?: string | null;
}): string | null {
  const remote = (opts.coverRemoteUrl || "").trim();
  const local = (opts.coverArtUrl || "").trim();
  if (opts.customCoverOverride) return local || remote || null;
  if (isLocalCachedArtUrl(local)) return local;
  return remote || local || null;
}

describe("Attract Mode cover picker", () => {
  it("includes scrape/Store remotes that legacy local-only dropped", () => {
    const scraped = {
      coverArtUrl: null as string | null,
      coverRemoteUrl: "https://cdn.example/mario-kart-ds.png",
      customCoverOverride: false,
    };
    assert.equal(legacyLocalOnlyCover(scraped), null);
    assert.equal(
      attractDisplayCover(scraped),
      "https://cdn.example/mario-kart-ds.png",
    );
  });

  it("includes https coverArtUrl (sidecar / pre-cache) that local-only rejected", () => {
    const httpsLocal = {
      coverArtUrl: "https://cdn.example/star-fox-64.png",
      coverRemoteUrl: "https://cdn.example/star-fox-64.png",
      customCoverOverride: false,
    };
    assert.equal(legacyLocalOnlyCover(httpsLocal), null);
    assert.equal(
      attractDisplayCover(httpsLocal),
      "https://cdn.example/star-fox-64.png",
    );
  });

  it("still prefers Change Cover local art over remote", () => {
    const custom = {
      coverArtUrl: "console-art://local/zelda?v=2",
      coverRemoteUrl: "https://cdn.example/zelda-scrape.png",
      customCoverOverride: true,
    };
    assert.equal(
      legacyLocalOnlyCover(custom),
      "console-art://local/zelda?v=2",
    );
    assert.equal(
      attractDisplayCover(custom),
      "console-art://local/zelda?v=2",
    );
  });

  it("paints disk-cached scrape art when remote is absent", () => {
    const cached = {
      coverArtUrl: "console-art://local/crash?v=1",
      coverRemoteUrl: null as string | null,
      customCoverOverride: false,
    };
    assert.equal(
      attractDisplayCover(cached),
      "console-art://local/crash?v=1",
    );
  });

  it("prefers local disk cache over https remote (large-lib paint)", () => {
    assert.equal(
      attractDisplayCover({
        coverArtUrl: "console-art://local/crash?v=1",
        coverRemoteUrl: "https://cdn.example/crash.png",
        customCoverOverride: false,
      }),
      "console-art://local/crash?v=1",
    );
  });
});
