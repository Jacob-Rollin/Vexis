import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cleanRomTitle, looksLikeDumpTitle } from "./cleanTitle.ts";

describe("cleanRomTitle", () => {
  it("strips GoodTools USA + [!] from Super Mario 64", () => {
    assert.equal(
      cleanRomTitle("Super_Mario_64_(U)_[!].z64"),
      "Super Mario 64",
    );
  });

  it("strips (USA) and (Rev 1)", () => {
    assert.equal(
      cleanRomTitle("Sonic The Hedgehog (USA) (Rev 1).md"),
      "Sonic The Hedgehog",
    );
  });

  it("strips Europe region and bad-dump [b1]", () => {
    assert.equal(
      cleanRomTitle("Legend_of_Zelda,_The_(Europe)_[b1].nes"),
      "Legend of Zelda, The",
    );
  });

  it("handles full paths and keeps non-tag parentheses content conservatively", () => {
    assert.equal(
      cleanRomTitle("C:/Roms/N64/Banjo-Kazooie (USA).z64"),
      "Banjo-Kazooie",
    );
  });

  it("strips Japan shorthand and proto tags", () => {
    assert.equal(
      cleanRomTitle("Metal_Gear_Solid_(J)_(Proto).bin"),
      "Metal Gear Solid",
    );
  });

  it("leaves already-clean titles alone", () => {
    assert.equal(cleanRomTitle("Celeste.nes"), "Celeste");
    assert.equal(cleanRomTitle("Super Mario 64"), "Super Mario 64");
  });
});

describe("looksLikeDumpTitle", () => {
  it("detects underscores and region tags", () => {
    assert.equal(looksLikeDumpTitle("Super_Mario_64_(U)"), true);
    assert.equal(looksLikeDumpTitle("Super Mario 64 (USA)"), true);
    assert.equal(looksLikeDumpTitle("Super Mario 64"), false);
  });
});
