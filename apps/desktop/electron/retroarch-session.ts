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
import {
  loadRaCredentialsForSession,
  tryImportCheevosFromRetroArch,
} from "./ra-credentials";
import { loadSettings } from "./settings";
import { getVexisUserId } from "./session-user";
import { ensureUserSaveRoots } from "./user-save-paths-fs";

export { GUIDE_EXIT } from "./seamless-session-cfg";

/**
 * Documented ways to leave a game and return to Vexis (v1).
 *
 * Xbox Guide / PS while RetroArch is focused is often swallowed by Windows
 * Game Bar or Steam Big Picture. In-game stack (Steam-like without in-process hook):
 * 1. Guide (primary, XInputGetStateEx) / Start+Select (fallback) / Ctrl+Shift+G
 *    → Guide overlay on the game's monitor only (pause RA via network_cmd;
 *    never focus the shell or other-monitor apps)
 * 2. F12 inside RetroArch (appendconfig) → emergency process exit
 * 3. On any tracked process exit → restore fullscreen + clearPresence
 * 4. Guide / Y / Start+Select while shell focused → left Guide Menu flyout
 *    (System power modal is a Menu item — never auto-opened by Guide reclaim)
 * 5. guide-ownership.ts — shell reclaim only when not emulating
 *
 * Residual: true exclusive Guide needs driver/Steam Input; we implement the
 * strongest practical path. Disable Steam BPM Guide + Game Bar for best results.
 */

export type SeamlessAppendOptions = {
  /** When set, enable RetroArch netplay host or client via appendconfig + argv. */
  netplay?: NetplayLaunchOptions | null;
  /** Library console label (e.g. N64) — used for netplay core-option presets. */
  consoleSystem?: string | null;
  /** Libretro core basename without extension (e.g. mupen64plus_next_libretro). */
  coreBasename?: string | null;
  /** Game Details quick-resume into Guide slot 0–2 (auto-load this session). */
  resumeSlot?: number | null;
  /**
   * Per-launch Hardcore override (session only). When set, wins over
   * DesktopSettings.hardcoreMode for `cheevos_hardcore_mode_enable`.
   * Used after "Switch & Load" so this Play is Casual even if settings race.
   */
  hardcoreMode?: boolean | null;
  /**
   * Override signed-in user for save/state dirs. Defaults to the id pushed via
   * `session:set-vexis-user` (or guest `local`).
   */
  vexisUserId?: string | null;
};

export type SeamlessAppendResult = {
  appendConfigPath: string;
  savefileDirectory: string;
  savestateDirectory: string;
  userScopeId: string;
};

/**
 * Temporary `--appendconfig` for a seamless play session.
 * Does not overwrite the user's main retroarch.cfg (config_save_on_exit=false).
 * Never references ROMs/BIOS — paths stay with the user's RetroArch install.
 * Save/state dirs are per signed-in Vexis user under userData/users/<id>/.
 */
export function writeSeamlessAppendConfig(
  opts?: SeamlessAppendOptions,
): SeamlessAppendResult {
  const dir = path.join(app.getPath("userData"), "retroarch-session");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "vexis-seamless.cfg");

  const userId =
    opts?.vexisUserId !== undefined ? opts.vexisUserId : getVexisUserId();
  const roots = ensureUserSaveRoots(userId);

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

  // Prefer stored Vexis token; silently import from RetroArch.cfg when missing.
  let cheevos = loadRaCredentialsForSession();
  if (!cheevos) {
    tryImportCheevosFromRetroArch();
    cheevos = loadRaCredentialsForSession();
  }

  // Hardcore SoT: DesktopSettings.hardcoreMode (default true). Per-launch
  // opts.hardcoreMode overrides for "Switch & Load" Casual session without
  // racing the settings write. Credentials.hardcoreEnabled is legacy only.
  const settingsHardcore = loadSettings().hardcoreMode !== false;
  const launchHardcore =
    typeof opts?.hardcoreMode === "boolean"
      ? opts.hardcoreMode
      : settingsHardcore;

  // Display shader/aspect presets removed (Jacob 2026-12-08) — session uses the
  // single pre-options appendconfig only. Changing CRT/widescreen mid-dogfood
  // left RetroArch black on quit→relaunch while the Guide overlay still worked.
  const body = buildSeamlessSessionCfgBody({
    extra: extra || undefined,
    platform: process.platform,
    savefileDirectory: roots.saves,
    savestateDirectory: roots.states,
    resumeSlot: opts?.resumeSlot ?? null,
    cheevos: cheevos
      ? {
          username: cheevos.username,
          token: cheevos.token,
          hardcoreEnabled: launchHardcore,
        }
      : null,
  });
  fs.writeFileSync(file, body, "utf8");
  return {
    appendConfigPath: file,
    savefileDirectory: roots.saves,
    savestateDirectory: roots.states,
    userScopeId: roots.userScopeId,
  };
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
