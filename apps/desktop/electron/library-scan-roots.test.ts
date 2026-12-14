import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  coalesceSiblingConsoleFolders,
  expandLibraryScanRoots,
  isConsoleShelfFolderName,
  isJunkTitleParentFolderName,
  liftPerGameFoldersToConsoleShelf,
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
    assert.equal(isConsoleShelfFolderName("PS2"), true);
    assert.equal(isConsoleShelfFolderName("PlayStation 2"), true);
    assert.equal(isConsoleShelfFolderName("playstation-2"), true);
    assert.equal(isConsoleShelfFolderName("Roms"), false);
    assert.equal(isConsoleShelfFolderName("Downloads"), false);
  });
});

describe("isJunkTitleParentFolderName", () => {
  it("treats Downloads as a junk title parent, not a game folder", () => {
    assert.equal(isJunkTitleParentFolderName("Downloads"), true);
    assert.equal(isJunkTitleParentFolderName("roms"), false);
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
        found.some((f) =>
          f.replace(/\\/g, "/").includes("/N64/Super Mario 64/"),
        ),
      );
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("scopes N64 shelf walk to N64 only (Add Games selected folder)", () => {
    const root = makeRomTree();
    try {
      const found = walkRomFiles(path.join(root, "N64"), ROM_EXTS);
      assert.deepEqual(
        found.map((f) => path.basename(f)),
        ["Super Mario 64.z64"],
      );
      assert.ok(!found.some((f) => f.toLowerCase().endsWith(".nes")));
      assert.ok(!found.some((f) => f.toLowerCase().endsWith(".sfc")));
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("expandLibraryScanRoots", () => {
  it("does not climb a single console shelf under a ROM tree", () => {
    const root = makeRomTree();
    try {
      const nes = path.join(root, "NES");
      const roots = expandLibraryScanRoots([nes]);
      assert.deepEqual(
        roots.map((f) => path.resolve(f)),
        [path.resolve(nes)],
      );
      const found = walkRomFiles(roots[0]!, ROM_EXTS);
      assert.ok(found.every((f) => f.toLowerCase().endsWith(".nes")));
      assert.ok(!found.some((f) => f.toLowerCase().endsWith(".z64")));
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("does not climb a lone N64 shelf when parent is named Roms", () => {
    const parent = fs.mkdtempSync(path.join(os.tmpdir(), "rg-roms-root-"));
    const root = path.join(parent, "Roms");
    fs.mkdirSync(path.join(root, "N64"), { recursive: true });
    fs.mkdirSync(path.join(root, "SNES"), { recursive: true });
    fs.writeFileSync(path.join(root, "N64", "OoT.z64"), "n64");
    fs.writeFileSync(path.join(root, "SNES", "Chrono.sfc"), "snes");
    try {
      const n64 = path.join(root, "N64");
      const roots = expandLibraryScanRoots([n64]);
      assert.deepEqual(
        roots.map((f) => path.resolve(f)),
        [path.resolve(n64)],
      );
    } finally {
      fs.rmSync(parent, { recursive: true, force: true });
    }
  });

  it("does not climb when two console shelves are watched", () => {
    const root = makeRomTree();
    try {
      const roots = expandLibraryScanRoots([
        path.join(root, "NES"),
        path.join(root, "SNES"),
      ]);
      assert.deepEqual(
        roots.map((f) => path.resolve(f)).sort(),
        [path.resolve(root, "NES"), path.resolve(root, "SNES")].sort(),
      );
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("keeps an explicit Roms parent watch", () => {
    const parent = fs.mkdtempSync(path.join(os.tmpdir(), "rg-roms-parent-"));
    const root = path.join(parent, "Roms");
    fs.mkdirSync(path.join(root, "N64"), { recursive: true });
    fs.writeFileSync(path.join(root, "N64", "OoT.z64"), "n64");
    try {
      const roots = expandLibraryScanRoots([root]);
      assert.deepEqual(
        roots.map((f) => path.resolve(f)),
        [path.resolve(root)],
      );
      const found = walkRomFiles(roots[0]!, ROM_EXTS);
      assert.ok(found.some((f) => f.toLowerCase().endsWith(".z64")));
    } finally {
      fs.rmSync(parent, { recursive: true, force: true });
    }
  });
});

describe("coalesceSiblingConsoleFolders", () => {
  it("does not rewrite NES+SNES shelves to parent", () => {
    const root = makeRomTree();
    try {
      const next = coalesceSiblingConsoleFolders([
        path.join(root, "NES"),
        path.join(root, "SNES"),
      ]);
      assert.deepEqual(
        next.map((f) => path.resolve(f)).sort(),
        [path.resolve(root, "NES"), path.resolve(root, "SNES")].sort(),
      );
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("keeps a lone N64 shelf under Roms (does not promote to Roms)", () => {
    const parent = fs.mkdtempSync(path.join(os.tmpdir(), "rg-coalesce-n64-"));
    const root = path.join(parent, "Roms");
    fs.mkdirSync(path.join(root, "N64"), { recursive: true });
    fs.mkdirSync(path.join(root, "SNES"), { recursive: true });
    fs.writeFileSync(path.join(root, "N64", "OoT.z64"), "n64");
    try {
      const n64 = path.join(root, "N64");
      const next = coalesceSiblingConsoleFolders([n64]);
      assert.deepEqual(
        next.map((f) => path.resolve(f)),
        [path.resolve(n64)],
      );
    } finally {
      fs.rmSync(parent, { recursive: true, force: true });
    }
  });

  it("keeps SNES+N64 as separate watches (Add Games must not climb)", () => {
    const root = makeRomTree();
    try {
      const next = preferParentOverRedundantChildren([
        path.join(root, "SNES"),
        path.join(root, "N64"),
      ]);
      assert.deepEqual(
        next.map((f) => path.resolve(f)).sort(),
        [path.resolve(root, "N64"), path.resolve(root, "SNES")].sort(),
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

describe("liftPerGameFoldersToConsoleShelf", () => {
  it("lifts ROMs/N64/<Game> watches up to the N64 shelf", () => {
    const parent = fs.mkdtempSync(path.join(os.tmpdir(), "rg-per-game-"));
    const n64 = path.join(parent, "ROMs", "N64");
    const mario = path.join(n64, "Super Mario 64");
    const ge = path.join(n64, "GoldenEye 007");
    fs.mkdirSync(mario, { recursive: true });
    fs.mkdirSync(ge, { recursive: true });
    fs.writeFileSync(path.join(mario, "sm64.z64"), "n64");
    fs.writeFileSync(path.join(ge, "ge.z64"), "n64");
    try {
      const lifted = liftPerGameFoldersToConsoleShelf([mario, ge]);
      assert.deepEqual(
        lifted.map((f) => path.resolve(f)),
        [path.resolve(n64)],
      );
      const coalesced = coalesceSiblingConsoleFolders([mario, ge]);
      assert.deepEqual(
        coalesced.map((f) => path.resolve(f)),
        [path.resolve(n64)],
      );
      const roots = expandLibraryScanRoots([mario]);
      assert.deepEqual(
        roots.map((f) => path.resolve(f)),
        [path.resolve(n64)],
      );
      const found = walkRomFiles(roots[0]!, ROM_EXTS);
      assert.equal(found.length, 2);
    } finally {
      fs.rmSync(parent, { recursive: true, force: true });
    }
  });

  it("does not lift Roms/N64 up to Roms", () => {
    const parent = fs.mkdtempSync(path.join(os.tmpdir(), "rg-no-lift-roms-"));
    const roms = path.join(parent, "Roms");
    const n64 = path.join(roms, "N64");
    fs.mkdirSync(n64, { recursive: true });
    fs.writeFileSync(path.join(n64, "OoT.z64"), "n64");
    try {
      const lifted = liftPerGameFoldersToConsoleShelf([n64]);
      assert.deepEqual(
        lifted.map((f) => path.resolve(f)),
        [path.resolve(n64)],
      );
    } finally {
      fs.rmSync(parent, { recursive: true, force: true });
    }
  });
});
