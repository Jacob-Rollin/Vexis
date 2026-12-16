import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  binBasenameOwnedByCue,
  collapseLibraryMultiFileSets,
  dedupeBinWhenCueExists,
  displayConsoleSystem,
  gameDisplayTitle,
  listMultiDiscPlayOptions,
  multiDiscStemAndNumber,
  multiTrackStemAndNumber,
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
    const visible = collapseLibraryMultiFileSets(games);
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
    const visible = collapseLibraryMultiFileSets(games);
    assert.equal(visible.length, 2);
    assert.ok(visible.some((g) => g.filePath.endsWith(".cue")));
    assert.ok(visible.some((g) => g.filePath.endsWith("Alone.bin")));
    assert.equal(
      visible.some((g) => /\(Track/i.test(g.filePath)),
      false,
    );
  });

  it("collapses cue-less multi-track packs to the lowest track (Play entry)", () => {
    assert.deepEqual(multiTrackStemAndNumber("Army Men 3D (Track 02)"), {
      stem: "Army Men 3D",
      track: 2,
    });
    assert.equal(multiTrackStemAndNumber("Army Men 3D (Disc 1)"), null);

    const games = [
      {
        filePath: "C:/Roms/PS1/Army Men 3D (Track 02).bin",
        extension: ".bin",
        title: "Army Men 3D",
      },
      {
        filePath: "C:/Roms/PS1/Army Men 3D (Track 01).bin",
        extension: ".bin",
        title: "Army Men 3D",
      },
      {
        filePath: "C:/Roms/PS1/Army Men 3D (Track 03).bin",
        extension: ".bin",
        title: "Army Men 3D",
      },
    ];
    // Cue-only helper still leaves packs alone —
    assert.equal(dedupeBinWhenCueExists(games).length, 3);
    const visible = collapseLibraryMultiFileSets(games);
    assert.equal(visible.length, 1);
    assert.match(visible[0]!.filePath, /Track 01/i);
  });

  it("collapses multi-disc Disc 1 / Disc 2 to one Library tile (Disc 1)", () => {
    assert.deepEqual(multiDiscStemAndNumber("Metal Gear Solid (Disc 2)"), {
      stem: "Metal Gear Solid",
      disc: 2,
    });
    const games = [
      {
        id: "d2",
        filePath: "C:/Roms/PS1/Metal Gear Solid (Disc 2).cue",
        extension: ".cue",
        title: "Metal Gear Solid",
      },
      {
        id: "d1",
        filePath: "C:/Roms/PS1/Metal Gear Solid (Disc 1).cue",
        extension: ".cue",
        title: "Metal Gear Solid",
      },
    ];
    const visible = collapseLibraryMultiFileSets(games);
    assert.equal(visible.length, 1);
    assert.match(visible[0]!.filePath, /Disc 1/i);

    const opts = listMultiDiscPlayOptions(visible[0]!, games);
    assert.equal(opts.length, 2);
    assert.equal(opts[0]!.disc, 1);
    assert.equal(opts[1]!.disc, 2);
    assert.equal(opts[0]!.label, "Disc 1");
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
    const visible = collapseLibraryMultiFileSets(games);
    assert.equal(visible.length, 2);
  });

  it("romBasename strips extension", () => {
    assert.equal(romBasename("C:\\Roms\\Game.cue"), "Game");
  });
});
