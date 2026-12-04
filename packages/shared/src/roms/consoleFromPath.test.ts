import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  inferConsoleSystemFromFilename,
  inferConsoleSystemFromPath,
  isGenericPs1DiscLabel,
  resolveConsoleSystem,
} from "./consoleFromPath.ts";

describe("inferConsoleSystemFromPath", () => {
  it("labels PS2 shelf dumps as PS2", () => {
    assert.equal(
      inferConsoleSystemFromPath("C:/Roms/PS2/Shadow of the Colossus.iso"),
      "PS2",
    );
    assert.equal(
      inferConsoleSystemFromPath("/home/user/roms/playstation-2/Game.chd"),
      "PS2",
    );
    assert.equal(
      inferConsoleSystemFromPath("D:\\Games\\PlayStation 2\\Ico.cue"),
      "PS2",
    );
  });

  it("keeps PS1 shelves as PS1", () => {
    assert.equal(
      inferConsoleSystemFromPath("C:/Roms/PS1/Crash Bandicoot.cue"),
      "PS1",
    );
    assert.equal(
      inferConsoleSystemFromPath("/roms/psx/Spyro.bin"),
      "PS1",
    );
    assert.equal(
      inferConsoleSystemFromPath("/roms/PlayStation/FF7.cue"),
      "PS1",
    );
  });

  it("prefers PS2 when both PS shelves appear", () => {
    assert.equal(
      inferConsoleSystemFromPath("/Roms/PS2/PS1 Classics/Fake.iso"),
      "PS2",
    );
  });

  it("returns null without console shelves", () => {
    assert.equal(inferConsoleSystemFromPath("/Roms/dumps/Game.iso"), null);
  });
});

describe("inferConsoleSystemFromFilename", () => {
  it("reads (PS2) tags", () => {
    assert.equal(
      inferConsoleSystemFromFilename("/Roms/Game (PS2).iso"),
      "PS2",
    );
    assert.equal(
      inferConsoleSystemFromFilename("/Roms/Game [PS2].chd"),
      "PS2",
    );
  });
});

describe("resolveConsoleSystem", () => {
  it("overrides PS1 extension default with PS2 folder", () => {
    assert.equal(
      resolveConsoleSystem({
        extension: ".iso",
        filePath: "/Roms/PS2/God of War.iso",
        extensionSystem: "PS1",
      }),
      "PS2",
    );
  });

  it("keeps extension default without path hints", () => {
    assert.equal(
      resolveConsoleSystem({
        extension: ".iso",
        filePath: "/Roms/misc/Game.iso",
        extensionSystem: "PS1",
      }),
      "PS1",
    );
  });

  it("does not override unique cartridge extensions", () => {
    assert.equal(
      resolveConsoleSystem({
        extension: ".z64",
        filePath: "/Roms/PS2/not-a-ps2.z64",
        extensionSystem: "N64",
      }),
      "N64",
    );
  });
});

describe("isGenericPs1DiscLabel", () => {
  it("matches PS1 family guesses", () => {
    assert.equal(isGenericPs1DiscLabel("PS1"), true);
    assert.equal(isGenericPs1DiscLabel("PlayStation"), true);
    assert.equal(isGenericPs1DiscLabel("PS2"), false);
    assert.equal(isGenericPs1DiscLabel("N64"), false);
  });
});
