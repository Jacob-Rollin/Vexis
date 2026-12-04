import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mergeLibraryScan, type MergeableGame } from "./library-merge.ts";

/**
 * Refresh/first-run must not re-hash every ROM. Scan rows arrive with null
 * content hashes; merge must keep hashes already stored on the library row.
 */
describe("hash-free library scan merge", () => {
  it("keeps existing content hashes when rescan omits them", () => {
    const existing: MergeableGame[] = [
      {
        id: "ge",
        title: "GoldenEye 007",
        filePath: "C:/Roms/GoldenEye 007.z64",
        extension: ".z64",
        consoleSystem: "N64",
        fileSize: 12_582_912,
        addedAt: "2026-01-01T00:00:00.000Z",
        lastPlayedAt: null,
        remoteGameId: null,
        coverArtUrl: null,
        coverRemoteUrl: null,
        bannerArtUrl: null,
        bannerRemoteUrl: null,
        titleScreenUrl: null,
        raGameId: 10_003,
        contentCrc32: "abcd1234",
        contentSha1: "sha1golden",
        contentMd5: "md5golden",
        developer: "Rare",
        publisher: "Nintendo",
        genre: "Shooter",
        year: "1997",
        description: null,
        metadataSource: "worker:ra",
        customCoverOverride: false,
        screenshotUrls: [],
      },
    ];

    const { games, added, pruned } = mergeLibraryScan(
      existing,
      [
        {
          id: "ge",
          title: "GoldenEye 007",
          filePath: "C:/Roms/GoldenEye 007.z64",
          extension: ".z64",
          consoleSystem: "N64",
          fileSize: 12_582_912,
          contentCrc32: null,
          contentSha1: null,
          contentMd5: null,
          coverArtUrl: null,
        },
      ],
      {
        nowIso: "2026-12-04T00:00:00.000Z",
        pathExists: () => true,
      },
    );

    assert.equal(added, 0);
    assert.equal(pruned, 0);
    assert.equal(games.length, 1);
    assert.equal(games[0]!.contentMd5, "md5golden");
    assert.equal(games[0]!.contentSha1, "sha1golden");
    assert.equal(games[0]!.raGameId, 10_003);
    assert.equal(games[0]!.developer, "Rare");
  });
});
