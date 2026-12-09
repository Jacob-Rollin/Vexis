import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  buildDisplayPresetAppendBody,
  normalizeDisplayAspectPreset,
  normalizeDisplayShaderPreset,
  resolveShaderPath,
} from "./display-preset.ts";

describe("display preset normalize", () => {
  it("defaults unknown shader/aspect to sharp / original", () => {
    assert.equal(normalizeDisplayShaderPreset("nope"), "sharp");
    assert.equal(normalizeDisplayAspectPreset("nope"), "original");
    assert.equal(normalizeDisplayShaderPreset("crt"), "crt");
    assert.equal(normalizeDisplayAspectPreset("widescreen"), "widescreen");
  });
});

describe("buildDisplayPresetAppendBody", () => {
  it("emits sharp nearest-neighbor without shader enable", () => {
    const result = buildDisplayPresetAppendBody({
      shader: "sharp",
      aspect: "original",
    });
    assert.equal(result.appliedShaderId, "sharp");
    assert.equal(result.softFailed, false);
    assert.match(result.body, /video_smooth = "false"/);
    assert.match(result.body, /video_shader_enable = "false"/);
    assert.match(result.body, /aspect_ratio_index = "22"/);
    // Integer scale must stay false — blacks mupen / beetle-psx (0.2.72 trap).
    assert.match(result.body, /video_scale_integer = "false"/);
    assert.doesNotMatch(result.body, /video_shader = "/);
  });

  it("widescreen fill uses full aspect and keeps integer scale off", () => {
    const result = buildDisplayPresetAppendBody({
      shader: "sharp",
      aspect: "widescreen",
    });
    assert.match(result.body, /aspect_ratio_index = "24"/);
    assert.match(result.body, /video_scale_integer = "false"/);
  });

  it("soft-fails CRT to sharp when shader pack is missing", () => {
    const result = buildDisplayPresetAppendBody({
      shader: "crt",
      aspect: "original",
      emulatorPath: path.join(os.tmpdir(), "missing-ra", "retroarch.exe"),
    });
    assert.equal(result.shaderId, "crt");
    assert.equal(result.appliedShaderId, "sharp");
    assert.equal(result.softFailed, true);
    assert.match(result.body, /video_shader_enable = "false"/);
    assert.match(result.body, /Soft-fail/);
  });

  it("enables CRT shader when pack exists beside RetroArch", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "rc-display-"));
    try {
      const emu = path.join(root, "retroarch.exe");
      fs.writeFileSync(emu, "");
      const shaderRel = path.join(
        "shaders",
        "shaders_slang",
        "crt",
        "crt-geom.slangp",
      );
      const shaderAbs = path.join(root, shaderRel);
      fs.mkdirSync(path.dirname(shaderAbs), { recursive: true });
      fs.writeFileSync(shaderAbs, "# stub\n");

      const result = buildDisplayPresetAppendBody({
        shader: "crt",
        aspect: "original",
        emulatorPath: emu,
      });
      assert.equal(result.appliedShaderId, "crt");
      assert.equal(result.softFailed, false);
      assert.ok(result.shaderPath);
      assert.match(result.body, /video_shader_enable = "true"/);
      assert.match(result.body, /video_shader = "/);
      assert.match(result.body, /crt-geom\.slangp"/);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("resolveShaderPath", () => {
  it("returns null for empty emulator path", () => {
    assert.equal(resolveShaderPath("", ["shaders/x.slangp"]), null);
  });
});
