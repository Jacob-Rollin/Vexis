import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isPs1LibretroThumbnailUrl,
  resolveLibretroThumbnailRepo,
} from "./libretroThumbnails.ts";

describe("resolveLibretroThumbnailRepo", () => {
  it("maps N64 / SNES extensions", () => {
    assert.equal(
      resolveLibretroThumbnailRepo(".z64", null),
      "Nintendo_-_Nintendo_64",
    );
    assert.equal(
      resolveLibretroThumbnailRepo(".sfc", "SNES"),
      "Nintendo_-_Super_Nintendo_Entertainment_System",
    );
  });

  it("prefers PS2 system over .iso → PS1 default", () => {
    assert.equal(
      resolveLibretroThumbnailRepo(".iso", "PS2"),
      "Sony_-_PlayStation_2",
    );
    assert.equal(
      resolveLibretroThumbnailRepo(".chd", "PlayStation 2"),
      "Sony_-_PlayStation_2",
    );
    assert.equal(
      resolveLibretroThumbnailRepo(".cue", "PS1"),
      "Sony_-_PlayStation",
    );
    assert.equal(
      resolveLibretroThumbnailRepo(".iso", null),
      "Sony_-_PlayStation",
    );
  });

  it("maps PSP system for disc dumps", () => {
    assert.equal(
      resolveLibretroThumbnailRepo(".iso", "PSP"),
      "Sony_-_PlayStation_Portable",
    );
  });
});

describe("isPs1LibretroThumbnailUrl", () => {
  it("flags PS1 pack URLs only", () => {
    assert.equal(
      isPs1LibretroThumbnailUrl(
        "https://raw.githubusercontent.com/libretro-thumbnails/Sony_-_PlayStation/master/Named_Boxarts/Gran%20Turismo%20(USA).png",
      ),
      true,
    );
    assert.equal(
      isPs1LibretroThumbnailUrl(
        "https://raw.githubusercontent.com/libretro-thumbnails/Sony_-_PlayStation_2/master/Named_Boxarts/Gran%20Turismo%203.png",
      ),
      false,
    );
    assert.equal(
      isPs1LibretroThumbnailUrl(
        "https://raw.githubusercontent.com/libretro-thumbnails/Sony_-_PlayStation_Portable/master/Named_Boxarts/Game.png",
      ),
      false,
    );
    assert.equal(
      isPs1LibretroThumbnailUrl(
        "https://media.retroachievements.org/Images/001906.png",
      ),
      false,
    );
  });
});
