import { app } from "electron";
import fs from "node:fs";
import path from "node:path";
import {
  netplayAppendConfigBody,
  type NetplayLaunchOptions,
} from "./netplay";
import {
  n64NetplayAppendConfigBody,
  n64NetplayCoreOptionsBody,
  shouldApplyN64NetplayPreset,
} from "./n64-netplay-preset";
import {
  GUIDE_EXIT,
  buildSeamlessSessionCfgBody,
} from "./seamless-session-cfg";

export { GUIDE_EXIT } from "./seamless-session-cfg";

/**
 * Documented ways to leave a game and return to Vexis (v1).
 *
 * Xbox Guide / PS while RetroArch is focused is often swallowed by Windows
 * Game Bar or Steam Big Picture. Shell-side ownership (minimize reclaim +
 * XInput poll when "Vexis owns Guide" is on) helps while Vexis itself is
 * focused; in-game Guide still needs a chord. Best-effort stack:
 * 1. Ctrl+Shift+G (global Electron accelerator) → quit emulator + restore shell
 * 2. Hold Select + Start / F12 inside RetroArch (appendconfig) → process exit
 * 3. On any tracked process exit → restore fullscreen + brief always-on-top +
 *    clearPresence in the renderer (avoid minimize-to-Steam)
 * 4. Guide / Y while Vexis shell has pad focus → System (Power) menu
 * 5. guide-ownership.ts — reclaim if Steam minimizes Vexis on Guide
 *
 * Residual: no exclusive Guide capture; disable Steam BPM Guide, Game Bar,
 * and optionally Steam overlay for Vexis for the cleanest living-room result.
 */

export type SeamlessAppendOptions = {
  /** When set, enable RetroArch netplay host or client via appendconfig + argv. */
  netplay?: NetplayLaunchOptions | null;
  /** Library console label (e.g. N64) — used for netplay core-option presets. */
  consoleSystem?: string | null;
  /** Libretro core basename without extension (e.g. mupen64plus_next_libretro). */
  coreBasename?: string | null;
};

/**
 * Temporary `--appendconfig` for a seamless play session.
 * Does not overwrite the user's main retroarch.cfg (config_save_on_exit=false).
 * Never references ROMs/BIOS — paths stay with the user's RetroArch install.
 */
export function writeSeamlessAppendConfig(
  opts?: SeamlessAppendOptions,
): string {
  const dir = path.join(app.getPath("userData"), "retroarch-session");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "vexis-seamless.cfg");

  let extra = "";
  if (opts?.netplay) {
    extra += netplayAppendConfigBody(opts.netplay);

    // N64 netplay only: lock mupen64plus-next plugins/options for host/guest parity.
    // Single-player N64 Play is unchanged (no core_options_path override).
    if (
      shouldApplyN64NetplayPreset({
        consoleSystem: opts.consoleSystem,
        coreBasename: opts.coreBasename,
      })
    ) {
      const optFile = path.join(dir, "vexis-n64-netplay-core-options.cfg");
      fs.writeFileSync(optFile, n64NetplayCoreOptionsBody(), "utf8");
      extra += n64NetplayAppendConfigBody(optFile);
    }
  }

  const body = buildSeamlessSessionCfgBody({
    extra: extra || undefined,
    platform: process.platform,
  });
  fs.writeFileSync(file, body, "utf8");
  return file;
}

/** Best-effort cleanup of a previous session cfg (optional). */
export function clearSeamlessAppendConfig(filePath: string | null): void {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch {
    // ignore
  }
}
