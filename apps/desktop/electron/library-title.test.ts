import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";
import {
  deriveLibraryTitleFromPath,
  isJunkLibraryFolderTitle,
  isJunkTitleParentFolderName,
} from "./library-scan-roots.ts";

describe("isJunkTitleParentFolderName", () => {
  it("flags RetroArch downloads and common dump buckets", () => {
    assert.equal(isJunkTitleParentFolderName("downloads"), true);
    assert.equal(isJunkTitleParentFolderName("Downloads"), true);
    assert.equal(isJunkTitleParentFolderName("download"), true);
    assert.equal(isJunkTitleParentFolderName("tmp"), true);
    assert.equal(isJunkTitleParentFolderName("extracted"), true);
    assert.equal(isJunkTitleParentFolderName("New Folder"), true);
  });

  it("leaves real per-game folders alone", () => {
    assert.equal(isJunkTitleParentFolderName("Killer Instinct"), false);
    assert.equal(isJunkTitleParentFolderName("Super Mario 64"), false);
    assert.equal(isJunkLibraryFolderTitle("Killer Instinct"), false);
    assert.equal(isJunkLibraryFolderTitle("downloads"), true);
  });
});

describe("deriveLibraryTitleFromPath", () => {
  it("ignores RetroArch downloads parent and uses cleaned filename", () => {
    const rom = path.join(
      "C:",
      "RetroArch",
      "downloads",
      "Killer_Instinct_(USA).sfc",
    );
    assert.equal(deriveLibraryTitleFromPath(rom), "Killer Instinct");
  });

  it("still prefers a real per-game folder under a console shelf", () => {
    const rom = path.join(
      "D:",
      "Roms",
      "N64",
      "Killer Instinct",
      "ki_u.z64",
    );
    assert.equal(deriveLibraryTitleFromPath(rom), "Killer Instinct");
  });

  it("skips console shelf and ROM root parents", () => {
    assert.equal(
      deriveLibraryTitleFromPath(
        path.join("D:", "Roms", "SNES", "Killer_Instinct_(USA).sfc"),
      ),
      "Killer Instinct",
    );
    assert.equal(
      deriveLibraryTitleFromPath(
        path.join("D:", "Roms", "Chrono_Trigger_(USA).sfc"),
      ),
      "Chrono Trigger",
    );
  });

  it("ignores other junk parents (tmp / extracted)", () => {
    assert.equal(
      deriveLibraryTitleFromPath(
        path.join("C:", "Users", "Jacob", "tmp", "Super_Mario_64_(U).z64"),
      ),
      "Super Mario 64",
    );
    assert.equal(
      deriveLibraryTitleFromPath(
        path.join("C:", "extracted", "Banjo-Kazooie (USA).z64"),
      ),
      "Banjo-Kazooie",
    );
  });
});
