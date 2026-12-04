import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { libraryUiChanged } from "./scraper-ui-changed.ts";

describe("libraryUiChanged", () => {
  const base = {
    coverArtUrl: "https://cdn.example/box.png",
    coverRemoteUrl: "https://cdn.example/box.png",
    bannerArtUrl: null,
    bannerRemoteUrl: null,
    titleScreenUrl: null,
    raGameId: 10003,
    title: "Super Mario 64",
    customCoverOverride: false,
    developer: null,
    publisher: null,
    genre: null,
    year: null,
    description: null,
    screenshotUrls: [] as string[],
  };

  it("is true on first update", () => {
    assert.equal(libraryUiChanged(null, base), true);
  });

  it("ignores identical rows", () => {
    assert.equal(libraryUiChanged(base, { ...base }), false);
  });

  it("broadcasts cold DETAILS / screenshot fills (N64 dogfood)", () => {
    assert.equal(
      libraryUiChanged(base, {
        ...base,
        developer: "Nintendo EAD",
        publisher: "Nintendo",
        year: "1996",
      }),
      true,
    );
    assert.equal(
      libraryUiChanged(base, {
        ...base,
        screenshotUrls: [
          "https://raw.githubusercontent.com/libretro-thumbnails/Nintendo_-_Nintendo_64/master/Named_Snaps/Super%20Mario%2064%20(USA).png",
        ],
      }),
      true,
    );
  });

  it("still broadcasts cover changes", () => {
    assert.equal(
      libraryUiChanged(base, {
        ...base,
        coverArtUrl: "https://cdn.example/other.png",
      }),
      true,
    );
  });
});
