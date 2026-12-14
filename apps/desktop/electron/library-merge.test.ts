import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  inheritGameIdentity,
  isArchiveGame,
  mergeLibraryScan,
  pruneMissingGames,
  type MergeableGame,
  type ScannedRom,
} from "./library-merge.ts";

function baseGame(partial: Partial<MergeableGame> & Pick<
  MergeableGame,
  "id" | "title" | "filePath" | "extension" | "consoleSystem"
>): MergeableGame {
  return {
    fileSize: 1000,
    addedAt: "2024-01-01T00:00:00.000Z",
    lastPlayedAt: null,
    remoteGameId: null,
    coverArtUrl: null,
    coverRemoteUrl: null,
    bannerArtUrl: null,
    bannerRemoteUrl: null,
    titleScreenUrl: null,
    raGameId: null,
    raHashCompatibility: null,
    contentCrc32: null,
    contentSha1: null,
    contentMd5: null,
    developer: null,
    publisher: null,
    genre: null,
    year: null,
    description: null,
    metadataSource: null,
    customCoverOverride: false,
    screenshotUrls: [],
    ...partial,
  };
}

function scanned(
  partial: Partial<ScannedRom> &
    Pick<
      ScannedRom,
      "id" | "title" | "filePath" | "extension" | "consoleSystem"
    >,
): ScannedRom {
  return {
    fileSize: 1000,
    contentCrc32: null,
    contentSha1: null,
    contentMd5: null,
    coverArtUrl: null,
    ...partial,
  };
}

describe("isArchiveGame", () => {
  it("detects zip/7z and Archive console label", () => {
    assert.equal(isArchiveGame({ extension: ".zip", consoleSystem: "NES" }), true);
    assert.equal(isArchiveGame({ extension: ".7z", consoleSystem: "SNES" }), true);
    assert.equal(
      isArchiveGame({ extension: ".nes", consoleSystem: "Archive" }),
      true,
    );
    assert.equal(
      isArchiveGame({ extension: ".nes", consoleSystem: "NES" }),
      false,
    );
  });
});

describe("mergeLibraryScan — Jacob ARCHIVE orphan bug", () => {
  it("prunes library rows whose filePath no longer exists", () => {
    const existing = [
      baseGame({
        id: "zip1",
        title: "Super Mario 64",
        filePath: "C:/Roms/Super Mario 64.zip",
        extension: ".zip",
        consoleSystem: "Archive",
      }),
      baseGame({
        id: "alive",
        title: "Kirby",
        filePath: "C:/Roms/Kirby.nes",
        extension: ".nes",
        consoleSystem: "NES",
      }),
    ];
    const onDisk = new Set(["C:/Roms/Kirby.nes"]);
    const result = mergeLibraryScan(existing, [], {
      nowIso: "2026-04-02T00:00:00.000Z",
      pathExists: (p) => onDisk.has(p),
    });
    assert.equal(result.pruned, 1);
    assert.equal(result.games.length, 1);
    assert.equal(result.games[0]!.id, "alive");
    assert.equal(
      result.games.some((g) => g.consoleSystem === "Archive"),
      false,
    );
  });

  it("rematches deleted zip → extracted ROM and keeps playtime + id", () => {
    const existing = [
      baseGame({
        id: "archive-row",
        title: "Super Mario 64",
        filePath: "C:/Roms/Super Mario 64.zip",
        extension: ".zip",
        consoleSystem: "Archive",
        lastPlayedAt: "2026-03-01T12:00:00.000Z",
        coverRemoteUrl: "https://example.test/sm64.png",
        raGameId: 100,
      }),
    ];
    const rom = scanned({
      id: "new-path-id",
      title: "Super Mario 64",
      filePath: "C:/Roms/Super Mario 64.z64",
      extension: ".z64",
      consoleSystem: "N64",
      contentMd5: "abc",
    });
    const onDisk = new Set([rom.filePath]);
    const result = mergeLibraryScan(existing, [rom], {
      nowIso: "2026-04-02T00:00:00.000Z",
      pathExists: (p) => onDisk.has(p),
    });

    assert.equal(result.rematched, 1);
    assert.equal(result.added, 0);
    assert.equal(result.pruned, 0);
    assert.equal(result.games.length, 1);
    const game = result.games[0]!;
    assert.equal(game.id, "archive-row"); // favorites stay linked
    assert.equal(game.filePath, rom.filePath);
    assert.equal(game.consoleSystem, "N64");
    assert.equal(game.extension, ".z64");
    assert.equal(game.lastPlayedAt, "2026-03-01T12:00:00.000Z");
    assert.equal(game.coverRemoteUrl, "https://example.test/sm64.png");
    assert.equal(game.raGameId, 100);
    assert.equal(game.contentMd5, "abc");
  });

  it("drops Archive when real ROM of same title already exists", () => {
    const existing = [
      baseGame({
        id: "zip1",
        title: "Sonic",
        filePath: "C:/Roms/Sonic.zip",
        extension: ".zip",
        consoleSystem: "Archive",
      }),
      baseGame({
        id: "gen1",
        title: "Sonic",
        filePath: "C:/Roms/Sonic.md",
        extension: ".md",
        consoleSystem: "Genesis",
      }),
    ];
    const onDisk = new Set([
      "C:/Roms/Sonic.zip",
      "C:/Roms/Sonic.md",
    ]);
    const result = mergeLibraryScan(
      existing,
      [
        scanned({
          id: "zip1",
          title: "Sonic",
          filePath: "C:/Roms/Sonic.zip",
          extension: ".zip",
          consoleSystem: "Archive",
        }),
        scanned({
          id: "gen1",
          title: "Sonic",
          filePath: "C:/Roms/Sonic.md",
          extension: ".md",
          consoleSystem: "Genesis",
        }),
      ],
      {
        nowIso: "2026-04-02T00:00:00.000Z",
        pathExists: (p) => onDisk.has(p),
      },
    );
    assert.equal(result.games.length, 1);
    assert.equal(result.games[0]!.consoleSystem, "Genesis");
    assert.equal(result.games[0]!.id, "gen1");
  });

  it("rematches title+system when a non-archive ROM moves path", () => {
    const existing = [
      baseGame({
        id: "old",
        title: "Metroid",
        filePath: "C:/Old/Metroid.nes",
        extension: ".nes",
        consoleSystem: "NES",
        lastPlayedAt: "2026-02-01T00:00:00.000Z",
      }),
    ];
    const rom = scanned({
      id: "new",
      title: "Metroid",
      filePath: "C:/New/Metroid.nes",
      extension: ".nes",
      consoleSystem: "NES",
    });
    const result = mergeLibraryScan(existing, [rom], {
      nowIso: "2026-04-02T00:00:00.000Z",
      pathExists: (p) => p === rom.filePath,
    });
    assert.equal(result.rematched, 1);
    assert.equal(result.games[0]!.id, "old");
    assert.equal(result.games[0]!.filePath, rom.filePath);
    assert.equal(result.games[0]!.lastPlayedAt, "2026-02-01T00:00:00.000Z");
  });

  it("does not rematch different systems with the same title", () => {
    const existing = [
      baseGame({
        id: "gba",
        title: "Tetris",
        filePath: "C:/Gone/Tetris.gba",
        extension: ".gba",
        consoleSystem: "GBA",
      }),
    ];
    const rom = scanned({
      id: "nes",
      title: "Tetris",
      filePath: "C:/Roms/Tetris.nes",
      extension: ".nes",
      consoleSystem: "NES",
    });
    const result = mergeLibraryScan(existing, [rom], {
      nowIso: "2026-04-02T00:00:00.000Z",
      pathExists: (p) => p === rom.filePath,
    });
    assert.equal(result.rematched, 0);
    assert.equal(result.added, 1);
    assert.equal(result.pruned, 1);
    assert.equal(result.games.length, 1);
    assert.equal(result.games[0]!.id, "nes");
  });
});

describe("inheritGameIdentity", () => {
  it("keeps previous id and play fields", () => {
    const prev = baseGame({
      id: "keep-me",
      title: "Old",
      filePath: "C:/a.zip",
      extension: ".zip",
      consoleSystem: "Archive",
      lastPlayedAt: "2026-01-01T00:00:00.000Z",
      customCoverOverride: true,
      coverArtUrl: "vexis-art://local/keep-me",
    });
    const next = scanned({
      id: "ignore",
      title: "New Title",
      filePath: "C:/a.nes",
      extension: ".nes",
      consoleSystem: "NES",
      coverArtUrl: null,
    });
    const out = inheritGameIdentity(prev, next, "2026-04-02T00:00:00.000Z");
    assert.equal(out.id, "keep-me");
    assert.equal(out.customCoverOverride, true);
    assert.equal(out.coverArtUrl, "vexis-art://local/keep-me");
    assert.equal(out.consoleSystem, "NES");
  });

  it("clears hashes + Named_Titles banner on path/size change (KI Rev swap)", () => {
    const prev = baseGame({
      id: "ki",
      title: "Killer Instinct",
      filePath: "C:/Roms/SNES/Killer Instinct/old.sfc",
      extension: ".sfc",
      consoleSystem: "SNES",
      fileSize: 4_194_304,
      contentMd5: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      contentSha1: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
      contentCrc32: "cccccccc",
      bannerArtUrl: "local-art://banner/ki",
      bannerRemoteUrl:
        "https://raw.githubusercontent.com/libretro-thumbnails/Nintendo_-_Super_Nintendo_Entertainment_System/master/Named_Titles/Killer%20Instinct%20(USA).png",
    });
    const next = scanned({
      id: "new-path-hash",
      title: "Killer Instinct",
      filePath: "C:/Roms/SNES/Killer Instinct/rev1.sfc",
      extension: ".sfc",
      consoleSystem: "SNES",
      fileSize: 4_194_400,
    });
    const out = inheritGameIdentity(prev, next, "2026-12-14T00:00:00.000Z");
    assert.equal(out.id, "ki");
    assert.equal(out.filePath, next.filePath);
    assert.equal(out.contentMd5, null);
    assert.equal(out.contentSha1, null);
    assert.equal(out.contentCrc32, null);
    assert.equal(out.bannerArtUrl, null);
    assert.equal(out.bannerRemoteUrl, null);
  });

  it("keeps wide SGDB remote across rematch but clears local banner disk", () => {
    const sgdb =
      "https://cdn2.steamgriddb.com/hero/6aed000af86a084f9cb0264161e29dd3.jpg";
    const prev = baseGame({
      id: "ki",
      title: "Killer Instinct",
      filePath: "C:/Roms/SNES/KI/a.sfc",
      extension: ".sfc",
      consoleSystem: "SNES",
      fileSize: 100,
      bannerArtUrl: "local-art://banner/ki",
      bannerRemoteUrl: sgdb,
      contentMd5: "oldhasholdhasholdhasholdhasholdh",
    });
    const next = scanned({
      id: "x",
      title: "Killer Instinct",
      filePath: "C:/Roms/SNES/KI/b.sfc",
      extension: ".sfc",
      consoleSystem: "SNES",
      fileSize: 200,
    });
    const out = inheritGameIdentity(prev, next, "2026-12-14T00:00:00.000Z");
    assert.equal(out.bannerRemoteUrl, sgdb);
    assert.equal(out.bannerArtUrl, null);
    assert.equal(out.contentMd5, null);
  });
});

describe("pruneMissingGames", () => {
  it("filters only missing paths", () => {
    const games = [
      baseGame({
        id: "1",
        title: "A",
        filePath: "/a.nes",
        extension: ".nes",
        consoleSystem: "NES",
      }),
      baseGame({
        id: "2",
        title: "B",
        filePath: "/b.nes",
        extension: ".nes",
        consoleSystem: "NES",
      }),
    ];
    const { games: next, pruned } = pruneMissingGames(
      games,
      (p) => p === "/a.nes",
    );
    assert.equal(pruned, 1);
    assert.deepEqual(
      next.map((g) => g.id),
      ["1"],
    );
  });
});

describe("mergeLibraryScan — PS2 console heal", () => {
  it("updates PS1 → PS2 on refresh when scan re-infers the shelf", () => {
    const existing = [
      baseGame({
        id: "colossus",
        title: "Shadow of the Colossus",
        filePath: "C:/Roms/PS2/Shadow of the Colossus.iso",
        extension: ".iso",
        consoleSystem: "PS1",
      }),
    ];
    const roms = [
      scanned({
        id: "colossus",
        title: "Shadow of the Colossus",
        filePath: "C:/Roms/PS2/Shadow of the Colossus.iso",
        extension: ".iso",
        consoleSystem: "PS2",
      }),
    ];
    const result = mergeLibraryScan(existing, roms, {
      nowIso: "2026-12-04T00:00:00.000Z",
      pathExists: () => true,
    });
    assert.equal(result.added, 0);
    assert.equal(result.games.length, 1);
    assert.equal(result.games[0]!.consoleSystem, "PS2");
    assert.equal(result.games[0]!.id, "colossus");
  });
});

describe("mergeLibraryScan — exclusion list", () => {
  it("does not re-add excluded ROM paths on rescan", () => {
    const existing: MergeableGame[] = [];
    const roms = [
      scanned({
        id: "feline",
        title: "Feline",
        filePath: "C:/Vexis Games/feline-88.gba",
        extension: ".gba",
        consoleSystem: "GBA",
      }),
      scanned({
        id: "kirby",
        title: "Kirby",
        filePath: "C:/Roms/Kirby.nes",
        extension: ".nes",
        consoleSystem: "NES",
      }),
    ];
    const excluded = new Set([
      "c:/vexis games/feline-88.gba",
    ]);
    const result = mergeLibraryScan(existing, roms, {
      nowIso: "2026-12-03T00:00:00.000Z",
      pathExists: () => true,
      isExcluded: (p) =>
        excluded.has(p.replace(/\\/g, "/").toLowerCase()),
    });
    assert.equal(result.added, 1);
    assert.equal(result.games.length, 1);
    assert.equal(result.games[0]!.id, "kirby");
  });

  it("adds a new ROM while keeping a removed path excluded", () => {
    const existing: MergeableGame[] = [
      baseGame({
        id: "kept",
        title: "Kept",
        filePath: "C:/Roms/N64/Kept/kept.z64",
        extension: ".z64",
        consoleSystem: "N64",
      }),
    ];
    const excluded = new Set(["c:/roms/n64/gone/gone.z64"]);
    const result = mergeLibraryScan(
      existing,
      [
        scanned({
          id: "kept",
          title: "Kept",
          filePath: "C:/Roms/N64/Kept/kept.z64",
          extension: ".z64",
          consoleSystem: "N64",
        }),
        scanned({
          id: "gone",
          title: "Gone",
          filePath: "C:/Roms/N64/Gone/gone.z64",
          extension: ".z64",
          consoleSystem: "N64",
        }),
        scanned({
          id: "fresh",
          title: "Fresh",
          filePath: "C:/Roms/N64/Fresh/fresh.z64",
          extension: ".z64",
          consoleSystem: "N64",
        }),
      ],
      {
        nowIso: "2026-12-14T00:00:00.000Z",
        pathExists: () => true,
        isExcluded: (p) =>
          excluded.has(p.replace(/\\/g, "/").toLowerCase()),
      },
    );
    assert.equal(result.added, 1);
    assert.equal(result.pruned, 0);
    assert.equal(result.games.length, 2);
    assert.ok(result.games.some((g) => g.id === "kept"));
    assert.ok(result.games.some((g) => g.id === "fresh"));
    assert.ok(!result.games.some((g) => g.id === "gone"));
  });
});
