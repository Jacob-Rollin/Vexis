import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { libraryScrapeKeeperIds } from "./library-scrape-keepers.ts";

describe("libraryScrapeKeeperIds", () => {
  it("keeps the .cue and drops sibling Track bins", () => {
    const ids = libraryScrapeKeeperIds([
      {
        id: "cue",
        filePath: "C:/Roms/PS1/Army Men 3D.cue",
        extension: ".cue",
      },
      {
        id: "t1",
        filePath: "C:/Roms/PS1/Army Men 3D (Track 01).bin",
        extension: ".bin",
      },
      {
        id: "t2",
        filePath: "C:/Roms/PS1/Army Men 3D (Track 02).bin",
        extension: ".bin",
      },
    ]);
    assert.deepEqual([...ids].sort(), ["cue"]);
  });

  it("keeps lowest Track for cue-less packs; drops the rest", () => {
    const ids = libraryScrapeKeeperIds([
      {
        id: "t2",
        filePath: "C:/Roms/PS1/Army Men 3D (Track 02).bin",
        extension: ".bin",
      },
      {
        id: "t1",
        filePath: "C:/Roms/PS1/Army Men 3D (Track 01).bin",
        extension: ".bin",
      },
      {
        id: "t3",
        filePath: "C:/Roms/PS1/Army Men 3D (Track 03).bin",
        extension: ".bin",
      },
    ]);
    assert.deepEqual([...ids], ["t1"]);
  });

  it("does not drop Disc 1 / Disc 2", () => {
    const ids = libraryScrapeKeeperIds([
      {
        id: "d1",
        filePath: "C:/Roms/PS1/MGS (Disc 1).bin",
        extension: ".bin",
      },
      {
        id: "d2",
        filePath: "C:/Roms/PS1/MGS (Disc 2).bin",
        extension: ".bin",
      },
    ]);
    assert.equal(ids.size, 2);
    assert.ok(ids.has("d1"));
    assert.ok(ids.has("d2"));
  });
});
