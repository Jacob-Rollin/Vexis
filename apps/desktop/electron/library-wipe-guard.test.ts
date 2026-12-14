import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  persistLibraryMergeResult,
  shouldRefuseEmptyLibraryWrite,
  shouldSkipEmptyScanMerge,
} from "./library-wipe-guard.ts";

describe("library wipe guards", () => {
  it("refuses empty overwrite of a non-empty library", () => {
    assert.equal(shouldRefuseEmptyLibraryWrite([], 3), true);
    assert.equal(shouldRefuseEmptyLibraryWrite([], 3, true), false);
    assert.equal(shouldRefuseEmptyLibraryWrite([{ id: "a" }], 3), false);
    assert.equal(shouldRefuseEmptyLibraryWrite([], 0), false);
  });

  it("skips empty-scan merge when prior shelf has games", () => {
    assert.equal(shouldSkipEmptyScanMerge(0, 5), true);
    assert.equal(shouldSkipEmptyScanMerge(0, 0), false);
    assert.equal(shouldSkipEmptyScanMerge(2, 5), false);
  });

  it("always persists merge even when cover apply is a no-op", () => {
    const merged = [{ id: "new-rom" }, { id: "kept" }];
    let saved: typeof merged | null = null;
    const out = persistLibraryMergeResult(
      merged,
      (games) => games,
      (games) => {
        saved = games;
        return games;
      },
    );
    assert.deepEqual(out, merged);
    assert.deepEqual(saved, merged);
  });
});
