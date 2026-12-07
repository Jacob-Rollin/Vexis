/**
 * Display / shader preset catalog for Settings + Guide (renderer-safe).
 * Session appendconfig resolution lives in electron/display-preset.ts.
 */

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
    description: "CRT geom when your RetroArch shader pack is installed",
  },
  {
    id: "lcd",
    label: "Handheld LCD Grid",
    description: "LCD grid when your RetroArch shader pack is installed",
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
    description: "Core-provided ratio · integer scale",
  },
  {
    id: "widescreen",
    label: "Widescreen Fill",
    description: "Stretch to fill the display",
  },
];

export function normalizeDisplayShaderPreset(
  raw: unknown,
): DisplayShaderPresetId {
  if (raw === "crt" || raw === "lcd" || raw === "sharp") return raw;
  return "sharp";
}

export function normalizeDisplayAspectPreset(
  raw: unknown,
): DisplayAspectPresetId {
  if (raw === "widescreen" || raw === "original") return raw;
  return "original";
}
