import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseRegDword } from "./game-bar-suppress.ts";

describe("parseRegDword", () => {
  it("parses enabled nexus DWORD", () => {
    const stdout = `
HKEY_CURRENT_USER\\Software\\Microsoft\\GameBar
    UseNexusForGameBarEnabled    REG_DWORD    0x1
`;
    assert.equal(parseRegDword(stdout), 1);
  });

  it("parses disabled nexus DWORD", () => {
    const stdout = `
HKEY_CURRENT_USER\\Software\\Microsoft\\GameBar
    UseNexusForGameBarEnabled    REG_DWORD    0x0
`;
    assert.equal(parseRegDword(stdout), 0);
  });

  it("parses Steam Guide DWORD by value name", () => {
    const stdout = `
HKEY_CURRENT_USER\\Software\\Valve\\Steam
    bUseXboxGuideButton    REG_DWORD    0x1
`;
    assert.equal(parseRegDword(stdout, "bUseXboxGuideButton"), 1);
    assert.equal(parseRegDword(stdout, "UseNexusForGameBarEnabled"), null);
  });

  it("returns null when the value is missing", () => {
    assert.equal(parseRegDword("ERROR: The system was unable to find"), null);
    assert.equal(parseRegDword(""), null);
  });
});
