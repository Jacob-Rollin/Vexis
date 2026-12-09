/**
 * Legacy display / shader preset helpers (UI + session wiring removed
 * 2026-12-08 after quit→relaunch black screens). Kept for unit tests /
 * possible restore — launch path no longer calls these.
 *
 * Soft-fail: missing shader packs fall back to Sharp Pixels (no shader).
 */

import fs from "node:fs";
import path from "node:path";

export type DisplayShaderPresetId = "sharp" | "crt" | "lcd";
export type DisplayAspectPresetId = "original" | "widescreen";

export const DISPLAY_SHADER_PRESETS: Array<{
  id: DisplayShaderPresetId;
  label: string;
  description: string;
}> = [
  {
    id: "sharp",
    label: "Sharp Pixels",
    description: "Nearest-neighbor · no shader",
  },
  {
    id: "crt",
    label: "Classic CRT Scanlines",
    description: "CRT geom / easymode when installed",
  },
  {
    id: "lcd",
    label: "Handheld LCD Grid",
    description: "LCD grid when shader pack is present",
  },
];

export const DISPLAY_ASPECT_PRESETS: Array<{
  id: DisplayAspectPresetId;
  label: string;
  description: string;
}> = [
  {
    id: "original",
    label: "Aspect Original",
    description: "Core-provided ratio",
  },
  {
    id: "widescreen",
    label: "Widescreen Fill",
    description: "Stretch to fill the display",
  },
];

export const DEFAULT_DISPLAY_SHADER: DisplayShaderPresetId = "sharp";
export const DEFAULT_DISPLAY_ASPECT: DisplayAspectPresetId = "original";

/** RetroArch aspect_ratio_index — Core provided / Full (1.16+ enum). */
const ASPECT_CORE = "22";
const ASPECT_FULL = "24";

const CRT_SHADER_CANDIDATES = [
  "shaders/shaders_slang/crt/crt-geom.slangp",
  "shaders/shaders_slang/crt/crt-easymode.slangp",
  "shaders/shaders_slang/crt/crt-royale.slangp",
  "shaders/shaders_glsl/crt/crt-geom.glslp",
  "shaders/crt/crt-geom.slangp",
  "shaders/crt/crt-easymode.glslp",
];

const LCD_SHADER_CANDIDATES = [
  "shaders/shaders_slang/handheld/lcd-grid.slangp",
  "shaders/shaders_slang/handheld/lcd1x.slangp",
  "shaders/shaders_glsl/handheld/lcd-grid.glslp",
  "shaders/handheld/lcd-grid.slangp",
  "shaders/handheld/lcd-grid.glslp",
];

export function normalizeDisplayShaderPreset(
  raw: unknown,
): DisplayShaderPresetId {
  if (raw === "crt" || raw === "lcd" || raw === "sharp") return raw;
  return DEFAULT_DISPLAY_SHADER;
}

export function normalizeDisplayAspectPreset(
  raw: unknown,
): DisplayAspectPresetId {
  if (raw === "widescreen" || raw === "original") return raw;
  return DEFAULT_DISPLAY_ASPECT;
}

function escCfgPath(p: string): string {
  return p.replace(/\\/g, "/").replace(/"/g, '\\"');
}

/**
 * Resolve a shader pack path under the user's RetroArch install.
 * Returns null when none of the candidates exist (soft-fail → Sharp).
 */
export function resolveShaderPath(
  emulatorPath: string | null | undefined,
  candidates: string[],
): string | null {
  const emu = (emulatorPath ?? "").trim();
  if (!emu) return null;
  const root = path.dirname(path.resolve(emu));
  for (const rel of candidates) {
    const abs = path.join(root, rel);
    try {
      if (fs.existsSync(abs) && fs.statSync(abs).isFile()) return abs;
    } catch {
      // try next
    }
  }
  return null;
}

export type DisplayPresetResolveResult = {
  shaderId: DisplayShaderPresetId;
  aspectId: DisplayAspectPresetId;
  /** Effective shader after soft-fail (may differ from requested). */
  appliedShaderId: DisplayShaderPresetId;
  shaderPath: string | null;
  softFailed: boolean;
  body: string;
};

/**
 * Build the appendconfig fragment for the chosen display presets.
 * Soft-fails CRT/LCD to Sharp when the shader file is missing.
 */
export function buildDisplayPresetAppendBody(opts: {
  shader?: DisplayShaderPresetId | string | null;
  aspect?: DisplayAspectPresetId | string | null;
  emulatorPath?: string | null;
}): DisplayPresetResolveResult {
  const shaderId = normalizeDisplayShaderPreset(opts.shader);
  const aspectId = normalizeDisplayAspectPreset(opts.aspect);
  let appliedShaderId: DisplayShaderPresetId = shaderId;
  let shaderPath: string | null = null;
  let softFailed = false;

  if (shaderId === "crt") {
    shaderPath = resolveShaderPath(opts.emulatorPath, CRT_SHADER_CANDIDATES);
    if (!shaderPath) {
      appliedShaderId = "sharp";
      softFailed = true;
    }
  } else if (shaderId === "lcd") {
    shaderPath = resolveShaderPath(opts.emulatorPath, LCD_SHADER_CANDIDATES);
    if (!shaderPath) {
      appliedShaderId = "sharp";
      softFailed = true;
    }
  }

  const lines: string[] = [
    "",
    "# Display preset (local chrome — session only).",
    'video_smooth = "false"',
  ];

  if (appliedShaderId === "sharp" || !shaderPath) {
    lines.push('video_shader_enable = "false"');
    if (softFailed) {
      lines.push(
        `# Soft-fail: ${shaderId} shader pack missing next to RetroArch — using Sharp Pixels.`,
      );
    }
  } else {
    lines.push('video_shader_enable = "true"');
    lines.push(`video_shader = "${escCfgPath(shaderPath)}"`);
  }

  // Never force integer scale — 0.2.72 "Aspect Original" did, and black-booted
  // mupen64plus-next / beetle-psx while snes9x still painted (Jacob 0.2.78).
  lines.push('video_scale_integer = "false"');
  if (aspectId === "widescreen") {
    lines.push(`aspect_ratio_index = "${ASPECT_FULL}"`);
  } else {
    lines.push(`aspect_ratio_index = "${ASPECT_CORE}"`);
  }

  lines.push("");
  return {
    shaderId,
    aspectId,
    appliedShaderId,
    shaderPath,
    softFailed,
    body: lines.join("\n"),
  };
}
