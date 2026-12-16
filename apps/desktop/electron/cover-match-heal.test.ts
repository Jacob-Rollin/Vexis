import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  COVER_MATCH_REV,
  shouldHealWrongConsoleCover,
} from "./cover-match-heal.ts";

describe("shouldHealWrongConsoleCover", () => {
  const ps1Libretro =
    "https://raw.githubusercontent.com/libretro-thumbnails/Sony_-_PlayStation/master/Named_Boxarts/Gran%20Turismo%20(USA).png";
  const ps2Libretro =
    "https://raw.githubusercontent.com/libretro-thumbnails/Sony_-_PlayStation_2/master/Named_Boxarts/Gran%20Turismo%203.png";

  it("heals PS1 Libretro covers on PS2 shelves", () => {
    assert.equal(
      shouldHealWrongConsoleCover(".iso", "PS2", {
        coverRemoteUrl: ps1Libretro,
        coverMatchRev: COVER_MATCH_REV,
      }),
      true,
    );
  });

  it("one-shots rematch when coverMatchRev is stale", () => {
    assert.equal(
      shouldHealWrongConsoleCover(".chd", "PS2", {
        coverRemoteUrl: "https://media.retroachievements.org/Images/001.png",
        coverMatchRev: 0,
      }),
      true,
    );
  });

  it("leaves rematched PS2 covers alone after rev bump", () => {
    assert.equal(
      shouldHealWrongConsoleCover(".iso", "PS2", {
        coverRemoteUrl: ps2Libretro,
        coverMatchRev: COVER_MATCH_REV,
      }),
      false,
    );
  });

  it("never touches N64 or PS1 shelves", () => {
    assert.equal(
      shouldHealWrongConsoleCover(".z64", "N64", {
        coverRemoteUrl: ps1Libretro,
        coverMatchRev: 0,
      }),
      false,
    );
    assert.equal(
      shouldHealWrongConsoleCover(".cue", "PS1", {
        coverRemoteUrl: ps1Libretro,
        coverMatchRev: 0,
      }),
      false,
    );
  });
});
