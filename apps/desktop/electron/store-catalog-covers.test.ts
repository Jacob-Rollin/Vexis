import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applyStoreCatalogCovers,
  matchCatalogEntryForGame,
  type StoreCoverGame,
} from "./store-catalog-covers.ts";
import type { StoreCatalogEntry } from "./store-install.ts";

function game(
  partial: Partial<StoreCoverGame> &
    Pick<StoreCoverGame, "id" | "title" | "filePath">,
): StoreCoverGame {
  return {
    coverArtUrl: null,
    coverRemoteUrl: null,
    developer: null,
    publisher: null,
    metadataSource: null,
    customCoverOverride: false,
    ...partial,
  };
}

const felineEntry = {
  id: "feline",
  title: "Feline",
  console: "gba",
  developer: "foopod",
  license: "MIT",
  downloadUrl: "https://example.com/feline-88.gba",
  downloadKind: "direct_rom",
  romFilename: "feline-88.gba",
  redistributionAllowed: true,
  coverUrl:
    "https://raw.githubusercontent.com/foopod/gbaGamejam2021/main/feline/bg/house.png",
  confidence: "high",
  phase: 1,
} as StoreCatalogEntry;

describe("matchCatalogEntryForGame", () => {
  it("matches by rom filename", () => {
    const hit = matchCatalogEntryForGame(
      game({
        id: "1",
        title: "feline-88",
        filePath: "D:/Docs/Vexis Games/feline-88.gba",
      }),
      [felineEntry],
    );
    assert.equal(hit?.id, "feline");
  });
});

describe("applyStoreCatalogCovers", () => {
  it("fills catalog cover for installed store ROM without art", () => {
    const { games, changed } = applyStoreCatalogCovers(
      [
        game({
          id: "1",
          title: "feline-88",
          filePath: "D:/Docs/Vexis Games/feline-88.gba",
        }),
      ],
      [felineEntry],
    );
    assert.equal(changed, true);
    assert.equal(games[0]!.coverArtUrl, felineEntry.coverUrl);
    assert.equal(games[0]!.coverRemoteUrl, felineEntry.coverUrl);
    assert.equal(games[0]!.metadataSource, "vexis-store");
  });

  it("accepts bundled /store-covers paths when https is unavailable", () => {
    const apotris = {
      ...felineEntry,
      id: "apotris",
      title: "Apotris",
      romFilename: "Apotris.gba",
      coverUrl: "/store-covers/apotris.png",
    } as StoreCatalogEntry;
    const { games, changed } = applyStoreCatalogCovers(
      [
        game({
          id: "2",
          title: "Apotris",
          filePath: "D:/Docs/Vexis Games/Apotris.gba",
        }),
      ],
      [apotris],
    );
    assert.equal(changed, true);
    assert.equal(games[0]!.coverArtUrl, "/store-covers/apotris.png");
    assert.equal(games[0]!.coverRemoteUrl, "/store-covers/apotris.png");
  });

  it("does not override custom covers", () => {
    const { games, changed } = applyStoreCatalogCovers(
      [
        game({
          id: "1",
          title: "Feline",
          filePath: "D:/Docs/Vexis Games/feline-88.gba",
          coverArtUrl: "vexis-art://local/custom",
          customCoverOverride: true,
        }),
      ],
      [felineEntry],
    );
    assert.equal(changed, false);
    assert.equal(games[0]!.coverArtUrl, "vexis-art://local/custom");
  });
});
