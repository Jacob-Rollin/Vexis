import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { findSidecarScreenshots } from "./rom-sidecars.ts";

describe("findSidecarScreenshots", () => {
  it("finds snap.png and screenshots/ beside a nested N64 ROM", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "rg-sidecar-snaps-"));
    const gameDir = path.join(root, "ROMs", "N64", "Super Mario 64");
    const shots = path.join(gameDir, "screenshots");
    fs.mkdirSync(shots, { recursive: true });
    const rom = path.join(gameDir, "sm64.z64");
    fs.writeFileSync(rom, "n64");
    fs.writeFileSync(path.join(gameDir, "cover.png"), "cover");
    fs.writeFileSync(path.join(gameDir, "snap.png"), "snap");
    fs.writeFileSync(path.join(shots, "01.png"), "shot1");
    fs.writeFileSync(path.join(shots, "02.png"), "shot2");
    try {
      const found = findSidecarScreenshots(rom, 8);
      const bases = found.map((f) => path.basename(f)).sort();
      assert.ok(bases.includes("snap.png"));
      assert.ok(bases.includes("01.png"));
      assert.ok(bases.includes("02.png"));
      assert.ok(!bases.includes("cover.png"));
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
