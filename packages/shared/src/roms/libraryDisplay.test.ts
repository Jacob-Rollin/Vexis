import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  binBasenameOwnedByCue,
  dedupeBinWhenCueExists,
  displayConsoleSystem,
  gameDisplayTitle,
  romBasename,
} from "./libraryDisplay.ts";

describe("libraryDisplay", () => {
  it("formats trailing article titles", () => {
    assert.equal(
      gameDisplayTitle("Legend of Zelda, The"),
      "The Legend of Zelda",
    );
  });

  it("maps legacy disc pills to PS1/PSP", () => {
    assert.equal(
      displayConsoleSystem({
        extension: ".bin",
        consoleSystem: "Binary / disc",
      }),
      "PS1",
    );
    assert.equal(
      displayConsoleSystem({
        extension: ".cue",
        consoleSystem: "Disc image",
      }),
      "PS1",
    );
    assert.equal(
      displayConsoleSystem({
        extension: ".iso",
        consoleSystem: "Disc image",
      }),
      "PS1",
    );
    assert.equal(
      displayConsoleSystem({
        extension: ".cso",
        consoleSystem: "Disc image",
      }),
      "PSP",
    );
    assert.equal(
      displayConsoleSystem({ extension: ".z64", consoleSystem: "N64" }),
      "N64",
    );
  });

  it("heals PS2 shelf dumps mistagged as PS1", () => {
    assert.equal(
      displayConsoleSystem({
        extension: ".iso",
        consoleSystem: "PS1",
        filePath: "C:/Roms/PS2/Shadow of the Colossus.iso",
      }),
      "PS2",
    );
    assert.equal(
      displayConsoleSystem({
        extension: ".chd",
        consoleSystem: "Disc image",
        filePath: "/roms/playstation-2/Ico.chd",
      }),
      "PS2",
    );
    assert.equal(
      displayConsoleSystem({
        extension: ".cue",
        consoleSystem: "PS1",
        filePath: "C:/Roms/PS1/Crash.cue",
      }),
      "PS1",
    );
  });

  it("never paints PS1/psx/PlayStation as PlayStation 2", () => {
    assert.equal(
      displayConsoleSystem({ extension: "", consoleSystem: "psx" }),
      "PS1",
    );
    assert.equal(
      displayConsoleSystem({ extension: "", consoleSystem: "PS1" }),
      "PS1",
    );
    assert.equal(
      displayConsoleSystem({ extension: "", consoleSystem: "PlayStation" }),
      "PS1",
    );
    assert.equal(
      displayConsoleSystem({
        extension: ".cue",
        consoleSystem: "psx",
        filePath: "C:/Roms/PS1/Spyro.cue",
      }),
      "PS1",
    );
    assert.equal(
      displayConsoleSystem({ extension: "", consoleSystem: "PlayStation 2" }),
      "PS2",
    );
  });

  it("hides .bin when matching .cue exists", () => {
    const games = [
      {
        filePath: "C:/Roms/Crash Bandicoot.cue",
        extension: ".cue",
        title: "Crash",
      },
      {
        filePath: "C:/Roms/Crash Bandicoot.bin",
        extension: ".bin",
        title: "Crash",
      },
      {
        filePath: "C:/Roms/Other.bin",
        extension: ".bin",
        title: "Other",
      },
    ];
    const visible = dedupeBinWhenCueExists(games);
    assert.equal(visible.length, 2);
    assert.ok(visible.some((g) => g.extension === ".cue"));
    assert.ok(visible.some((g) => g.filePath.endsWith("Other.bin")));
    assert.equal(
      visible.some((g) => g.filePath.endsWith("Crash Bandicoot.bin")),
      false,
    );
  });

  it("hides Redump multi-track .bins when the .cue stem exists", () => {
    assert.equal(
      binBasenameOwnedByCue("Army Men 3D (Track 02)", "Army Men 3D"),
      true,
    );
    assert.equal(
      binBasenameOwnedByCue("Army Men 3D - Track 01", "Army Men 3D"),
      true,
    );
    assert.equal(
      binBasenameOwnedByCue("Army Men 3D Special Edition", "Army Men 3D"),
      false,
    );

    const games = [
      {
        filePath: "C:/Roms/PS1/Army Men 3D.cue",
        extension: ".cue",
        title: "Army Men 3D",
      },
      {
        filePath: "C:/Roms/PS1/Army Men 3D (Track 01).bin",
        extension: ".bin",
        title: "Army Men 3D",
      },
      {
        filePath: "C:/Roms/PS1/Army Men 3D (Track 02).bin",
        extension: ".bin",
        title: "Army Men 3D",
      },
      {
        filePath: "C:/Roms/PS1/Alone.bin",
        extension: ".bin",
        title: "Alone",
      },
    ];
    const visible = dedupeBinWhenCueExists(games);
    assert.equal(visible.length, 2);
    assert.ok(visible.some((g) => g.filePath.endsWith(".cue")));
    assert.ok(visible.some((g) => g.filePath.endsWith("Alone.bin")));
    assert.equal(
      visible.some((g) => /\(Track/i.test(g.filePath)),
      false,
    );
  });

  it("leaves multi-bin packs alone when no .cue is present", () => {
    const games = [
      {
        filePath: "C:/Roms/PS1/Army Men 3D (Track 01).bin",
        extension: ".bin",
        title: "Army Men 3D",
      },
      {
        filePath: "C:/Roms/PS1/Army Men 3D (Track 02).bin",
        extension: ".bin",
        title: "Army Men 3D",
      },
    ];
    assert.equal(dedupeBinWhenCueExists(games).length, 2);
  });

  it("does not hide track bins in a different folder from the .cue", () => {
    const games = [
      {
        filePath: "C:/Roms/PS1/Army Men 3D.cue",
        extension: ".cue",
        title: "Army Men 3D",
      },
      {
        filePath: "C:/Roms/Other/Army Men 3D (Track 01).bin",
        extension: ".bin",
        title: "Army Men 3D",
      },
    ];
    const visible = dedupeBinWhenCueExists(games);
    assert.equal(visible.length, 2);
  });

  it("romBasename strips extension", () => {
    assert.equal(romBasename("C:\\Roms\\Game.cue"), "Game");
  });
});
