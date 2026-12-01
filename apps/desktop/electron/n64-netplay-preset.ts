/**
 * Locked mupen64plus-next core-options + cfg overrides for N64 netplay.
 * Applied only when RetroArch is spawned as netplay host/guest — never on
 * single-player Play — so host/guest share the same plugins and freeze common
 * desync sources without rewriting the user's main retroarch.cfg.
 *
 * Option keys use the documented `mupen64plus-` prefix (CORE_NAME default) and
 * duplicate `mupen64plus-next-` for builds that redefine CORE_NAME.
 */

/** Console systems that get the N64 determinism preset under netplay. */
export const N64_NETPLAY_SYSTEMS = new Set(["N64"]);

/** Core basenames (no extension) that trigger the preset under netplay. */
export const N64_NETPLAY_CORE_BASENAMES = new Set([
  "mupen64plus_next_libretro",
  "mupen64plus_next",
]);

export function shouldApplyN64NetplayPreset(opts: {
  consoleSystem?: string | null;
  coreBasename?: string | null;
}): boolean {
  const system = opts.consoleSystem?.trim() ?? "";
  if (system && N64_NETPLAY_SYSTEMS.has(system)) return true;
  const core = (opts.coreBasename ?? "")
    .trim()
    .replace(/\.(dll|so|dylib)$/i, "");
  if (!core) return false;
  if (N64_NETPLAY_CORE_BASENAMES.has(core)) return true;
  return /mupen64plus.?next/i.test(core);
}

/**
 * Core-options body for a temporary `core_options_path` file.
 * Same plugins + disable divergent accuracy/perf toggles that cause host/guest drift.
 */
export function n64NetplayCoreOptionsBody(): string {
  const pairs: Array<[string, string]> = [
    // Same plugins on both sides (GLideN64 + HLE is the Play default path).
    ["rdp-plugin", "gliden64"],
    ["rsp-plugin", "hle"],
    // Cached interpreter: more cross-host deterministic than dynarec.
    ["cpucore", "cached_interpreter"],
    // Freeze timing / overclock / frame-dup desync sources.
    ["FrameDuping", "False"],
    ["Framerate", "Original"],
    ["virefresh", "Auto"],
    ["CountPerOp", "0"],
    ["CountPerOpDenomPot", "0"],
    ["ForceDisableExtraMem", "False"],
    ["IgnoreTLBExceptions", "False"],
    // GLideN64: no threaded renderer, no hi-res packs, lock native-ish size.
    ["ThreadedRenderer", "False"],
    ["txHiresEnable", "False"],
    ["txFilterMode", "None"],
    ["txEnhancementMode", "None"],
    ["EnableFBEmulation", "True"],
    ["EnableCopyColorToRDRAM", "Async"],
    ["EnableCopyDepthToRDRAM", "Software"],
    ["43screensize", "640x480"],
    ["EnableNativeResFactor", "0"],
    ["MultiSampling", "0"],
    ["FXAA", "0"],
    ["EnableShadersStorage", "False"],
  ];

  const prefixes = ["mupen64plus", "mupen64plus-next"];
  const lines = [
    "# Vexis N64 netplay determinism preset (mupen64plus-next).",
    "# Temporary — written per netplay session; does not rewrite user core options.",
    "# Dual key prefixes cover default CORE_NAME and mupen64plus-next builds.",
  ];
  for (const [key, value] of pairs) {
    for (const prefix of prefixes) {
      lines.push(`${prefix}-${key} = "${value}"`);
    }
  }
  return lines.join("\n") + "\n";
}

/**
 * Extra retroarch.cfg keys merged into the seamless `--appendconfig` when the
 * N64 netplay preset is active (points at the locked core-options file).
 */
export function n64NetplayAppendConfigBody(coreOptionsPath: string): string {
  const normalized = coreOptionsPath.replace(/\\/g, "/");
  return [
    "",
    "# Vexis N64 netplay — locked core options (host/guest parity)",
    `core_options_path = "${normalized}"`,
    'game_specific_options = "false"',
    'global_core_options = "true"',
    'autosave_interval = "0"',
  ].join("\n") + "\n";
}
