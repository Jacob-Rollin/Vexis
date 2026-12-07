import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  buildUserSaveRoots,
  contentBasenameFromRomPath,
  listStateSlots,
  resolveStateSlotThumbnail,
  sanitizeUserScopeId,
  stateFileNameForSlot,
  stateFilePath,
} from "./user-save-paths.ts";

describe("sanitizeUserScopeId", () => {
  it("maps empty / null to local guest scope", () => {
    assert.equal(sanitizeUserScopeId(null), "local");
    assert.equal(sanitizeUserScopeId(""), "local");
    assert.equal(sanitizeUserScopeId("   "), "local");
  });

  it("keeps Appwrite-like ids and strips odd characters", () => {
    assert.equal(sanitizeUserScopeId("abc123XYZ"), "abc123XYZ");
    assert.equal(sanitizeUserScopeId("user/../evil"), "user____evil");
  });
});

describe("buildUserSaveRoots", () => {
  it("nests saves/states under users/<id>", () => {
    const roots = buildUserSaveRoots("/tmp/vexis-data", "u_42");
    assert.equal(roots.userScopeId, "u_42");
    assert.equal(roots.saves, path.join("/tmp/vexis-data", "users", "u_42", "saves"));
    assert.equal(
      roots.states,
      path.join("/tmp/vexis-data", "users", "u_42", "states"),
    );
  });
});

describe("state file naming", () => {
  it("uses libretro slot 0 / N convention", () => {
    assert.equal(stateFileNameForSlot("Mario64", 0), "Mario64.state");
    assert.equal(stateFileNameForSlot("Mario64", 1), "Mario64.state1");
    assert.equal(stateFileNameForSlot("Mario64", 2), "Mario64.state2");
  });

  it("strips ROM extension for content basename", () => {
    assert.equal(
      contentBasenameFromRomPath("/roms/n64/Super Mario 64.z64"),
      "Super Mario 64",
    );
    assert.equal(contentBasenameFromRomPath("/games/foo.nes"), "foo");
  });
});

describe("listStateSlots", () => {
  it("reports exists + mtime for present files", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vexis-states-"));
    try {
      const p1 = stateFilePath(dir, "Demo", 1);
      fs.writeFileSync(p1, "x");
      const slots = listStateSlots(dir, "Demo", 3);
      assert.equal(slots.length, 3);
      assert.equal(slots[0]?.exists, false);
      assert.equal(slots[1]?.exists, true);
      assert.ok((slots[1]?.mtimeMs ?? 0) > 0);
      assert.equal(slots[2]?.exists, false);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("uses slot 0 → .state and slot 2 → .state2 (Guide Save UI)", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vexis-states-"));
    try {
      fs.writeFileSync(stateFilePath(dir, "Demo", 0), "a");
      fs.writeFileSync(stateFilePath(dir, "Demo", 2), "c");
      const slots = listStateSlots(dir, "Demo", 3);
      assert.equal(slots[0]?.exists, true);
      assert.equal(slots[0]?.path.endsWith("Demo.state"), true);
      assert.equal(slots[1]?.exists, false);
      assert.equal(slots[2]?.exists, true);
      assert.equal(slots[2]?.path.endsWith("Demo.state2"), true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("finds slot files one level under a core sort subdir", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vexis-states-"));
    try {
      const coreDir = path.join(dir, "Mupen64Plus-Next");
      fs.mkdirSync(coreDir);
      fs.writeFileSync(path.join(coreDir, "Demo.state1"), "nested");
      const slots = listStateSlots(dir, "Demo", 3);
      assert.equal(slots[0]?.exists, false);
      assert.equal(slots[1]?.exists, true);
      assert.ok(slots[1]?.path.includes("Mupen64Plus-Next"));
      assert.equal(slots[2]?.exists, false);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("resolveStateSlotThumbnail", () => {
  it("finds sibling .png for a state file", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rc-thumb-"));
    try {
      const state = path.join(dir, "Demo.state");
      const thumb = `${state}.png`;
      fs.writeFileSync(state, "x");
      fs.writeFileSync(thumb, "png");
      assert.equal(resolveStateSlotThumbnail(state), thumb);
      const slots = listStateSlots(dir, "Demo", 1);
      assert.equal(slots[0]?.thumbPath, thumb);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
