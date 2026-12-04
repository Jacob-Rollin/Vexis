import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  normalizeLibraryGameRef,
  resolveLibraryGameFrom,
  type ResolvableGame,
} from "./library-resolve.ts";

function game(
  partial: Partial<ResolvableGame> & Pick<ResolvableGame, "id" | "filePath">,
): ResolvableGame {
  return {
    title: "GoldenEye 007",
    consoleSystem: "N64",
    contentSha1: null,
    contentCrc32: null,
    contentMd5: null,
    ...partial,
  };
}

describe("normalizeLibraryGameRef", () => {
  it("accepts string ids and whole-game objects", () => {
    assert.deepEqual(normalizeLibraryGameRef("abc"), { id: "abc" });
    const ref = normalizeLibraryGameRef({
      id: "abc",
      filePath: "C:\\Roms\\ge.z64",
      contentSha1: "deadbeef",
      title: "GoldenEye 007",
      consoleSystem: "N64",
    });
    assert.equal(ref.id, "abc");
    assert.equal(ref.filePath, "C:\\Roms\\ge.z64");
    assert.equal(ref.contentSha1, "deadbeef");
  });
});

describe("resolveLibraryGameFrom", () => {
  const library = [
    game({
      id: "old-archive-id",
      filePath: "C:/Roms/GoldenEye 007.z64",
      contentSha1: "aaa111",
      contentCrc32: "abcd1234",
      contentMd5: "md5aaa",
    }),
    game({
      id: "other",
      title: "Smash Bros",
      filePath: "C:/Roms/smash.z64",
      contentSha1: "bbb222",
    }),
  ];

  it("hits exact id first", () => {
    const hit = resolveLibraryGameFrom(library, { id: "old-archive-id" });
    assert.equal(hit?.id, "old-archive-id");
  });

  it("falls back to normalized filePath when id is stale", () => {
    const hit = resolveLibraryGameFrom(library, {
      id: "stale-ui-id",
      filePath: "c:\\roms\\GoldenEye 007.z64",
    });
    assert.equal(hit?.id, "old-archive-id");
  });

  it("falls back to path-hash id (current path hash ≠ rematched id)", () => {
    const hit = resolveLibraryGameFrom(
      library,
      { id: "nope", filePath: "C:/Roms/GoldenEye 007.z64" },
      { pathHashId: "old-archive-id" },
    );
    assert.equal(hit?.id, "old-archive-id");
  });

  it("falls back to content sha1 / crc / md5", () => {
    assert.equal(
      resolveLibraryGameFrom(library, {
        id: "nope",
        contentSha1: "AAA111",
      })?.id,
      "old-archive-id",
    );
    assert.equal(
      resolveLibraryGameFrom(library, {
        id: "nope",
        contentMd5: "MD5AAA",
      })?.id,
      "old-archive-id",
    );
    assert.equal(
      resolveLibraryGameFrom(library, {
        id: "nope",
        contentCrc32: "ABCD1234",
        consoleSystem: "N64",
      })?.id,
      "old-archive-id",
    );
  });

  it("falls back to basename when folder moved", () => {
    const hit = resolveLibraryGameFrom(library, {
      id: "stale",
      filePath: "D:/Other/GoldenEye 007.z64",
    });
    assert.equal(hit?.id, "old-archive-id");
  });

  it("falls back to loose title + system (GoldenEye)", () => {
    const hit = resolveLibraryGameFrom(library, {
      id: "stale",
      title: "goldeneye_007",
      consoleSystem: "N64",
    });
    assert.equal(hit?.id, "old-archive-id");
  });

  it("strips Windows long-path prefix when matching paths", () => {
    const hit = resolveLibraryGameFrom(library, {
      id: "stale",
      filePath: "\\\\?\\C:\\Roms\\GoldenEye 007.z64",
    });
    assert.equal(hit?.id, "old-archive-id");
  });

  it("returns null when nothing matches", () => {
    assert.equal(
      resolveLibraryGameFrom(library, { id: "missing", filePath: "x.z64" }),
      null,
    );
  });
});
