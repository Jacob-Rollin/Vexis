import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  coalesceSiblingConsoleFolders,
  expandLibraryScanRoots,
  isConsoleShelfFolderName,
  preferParentOverRedundantChildren,
  walkRomFiles,
} from "./library-scan-roots.ts";

const ROM_EXTS = new Set([".nes", ".sfc", ".z64", ".n64", ".v64", ".gba"]);

function makeRomTree(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "rg-rom-scan-"));
  fs.mkdirSync(path.join(root, "NES"));
  fs.mkdirSync(path.join(root, "SNES"));
  fs.mkdirSync(path.join(root, "N64", "Super Mario 64"), { recursive: true });
  fs.writeFileSync(path.join(root, "NES", "Metroid.nes"), "nes");
  fs.writeFileSync(path.join(root, "SNES", "Chrono Trigger.sfc"), "snes");
  fs.writeFileSync(
    path.join(root, "N64", "Super Mario 64", "Super Mario 64.z64"),
    "n64",
  );
  fs.writeFileSync(path.join(root, "readme.txt"), "ignore");
  return root;
}

describe("isConsoleShelfFolderName", () => {
  it("recognizes common console shelf names", () => {
    assert.equal(isConsoleShelfFolderName("N64"), true);
    assert.equal(isConsoleShelfFolderName("nintendo 64"), true);
    assert.equal(isConsoleShelfFolderName("Nintendo_64"), true);
    assert.equal(isConsoleShelfFolderName("NES"), true);
    assert.equal(isConsoleShelfFolderName("SNES"), true);
    assert.equal(isConsoleShelfFolderName("Roms"), false);
    assert.equal(isConsoleShelfFolderName("Downloads"), false);
  });
});

describe("walkRomFiles", () => {
  it("finds ROMs in nested per-console folders under a parent", () => {
    const root = makeRomTree();
    try {
      const found = walkRomFiles(root, ROM_EXTS);
      const basenames = found.map((f) => path.basename(f)).sort();
      assert.deepEqual(basenames, [
        "Chrono Trigger.sfc",
        "Metroid.nes",
        "Super Mario 64.z64",
      ]);
      assert.ok(
        found.some((f) => f.replace(/\\/g, "/").includes("/N64/Super Mario 64/")),
      );
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("expandLibraryScanRoots", () => {
  it("climbs from a single console shelf so sibling N64 is scannable", () => {
    const root = makeRomTree();
    try {
      const nes = path.join(root, "NES");
      const roots = expandLibraryScanRoots([nes]);
      assert.equal(roots.length, 1);
      assert.equal(path.resolve(roots[0]!), path.resolve(root));
      const found = walkRomFiles(roots[0]!, ROM_EXTS);
      assert.ok(found.some((f) => f.toLowerCase().endsWith(".z64")));
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("climbs when parent is named Roms even with one shelf", () => {
    const parent = fs.mkdtempSync(path.join(os.tmpdir(), "rg-roms-root-"));
    const root = path.join(parent, "Roms");
    fs.mkdirSync(path.join(root, "N64"), { recursive: true });
    fs.writeFileSync(path.join(root, "N64", "OoT.z64"), "n64");
    try {
      const roots = expandLibraryScanRoots([path.join(root, "N64")]);
      assert.equal(path.resolve(roots[0]!), path.resolve(root));
    } finally {
      fs.rmSync(parent, { recursive: true, force: true });
    }
  });

  it("does not climb a lone console folder with no ROM-root parent or siblings", () => {
    const parent = fs.mkdtempSync(path.join(os.tmpdir(), "rg-rom-misc-"));
    const n64 = path.join(parent, "N64");
    fs.mkdirSync(n64);
    fs.writeFileSync(path.join(n64, "OoT.z64"), "n64");
    try {
      const roots = expandLibraryScanRoots([n64]);
      assert.deepEqual(
        roots.map((f) => path.resolve(f)),
        [path.resolve(n64)],
      );
    } finally {
      fs.rmSync(parent, { recursive: true, force: true });
    }
  });

  it("coalesces sibling console watches to the shared parent", () => {
    const root = makeRomTree();
    try {
      const roots = expandLibraryScanRoots([
        path.join(root, "NES"),
        path.join(root, "SNES"),
      ]);
      assert.equal(roots.length, 1);
      assert.equal(path.resolve(roots[0]!), path.resolve(root));
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("coalesceSiblingConsoleFolders", () => {
  it("rewrites NES+SNES shelves to parent for Settings persistence", () => {
    const root = makeRomTree();
    try {
      const next = coalesceSiblingConsoleFolders([
        path.join(root, "NES"),
        path.join(root, "SNES"),
      ]);
      assert.deepEqual(
        next.map((f) => path.resolve(f)),
        [path.resolve(root)],
      );
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("preferParentOverRedundantChildren", () => {
  it("drops child paths when parent is present", () => {
    const parent = path.resolve("/roms");
    const child = path.resolve("/roms/N64");
    const out = preferParentOverRedundantChildren([child, parent]);
    assert.deepEqual(out, [parent]);
  });
});
