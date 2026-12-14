import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { shell } from "electron";
import {
  ensureCoreForRom,
  managedCoresDirectory,
  resolveInstalledCore,
} from "./core-download";
import {
  expectedCoreNames,
  isRetroArchPath,
  LEGACY_DEFAULT_ARGS,
  preferPs1CueContent,
  resolveCoreForRom,
} from "./cores";
import {
  clearSeamlessAppendConfig,
  writeSeamlessAppendConfig,
} from "./retroarch-session";
import {
  buildNetplayArgv,
  resolveRelayHostname,
  type NetplayLaunchOptions,
} from "./netplay";
import {
  buildAutoCoreArgv,
  expandArgs,
  formatArgvForDisplay,
} from "./launch-argv";
import { injectSeamlessFlags } from "./seamless-session-cfg";
import {
  loadRetroArchStateSlot,
  saveOrLoadViaSlotHoming,
  saveRetroArchStateSlot,
} from "./retroarch-network-cmd";
import { loadSettings } from "./settings";
import {
  findGameByContentHash,
  markPlayed,
  resolveLibraryGameOrHeal,
  type LibraryGameRef,
  type LocalGame,
} from "./library";
import {
  contentBasenameFromRomPath,
  listStateSlots,
  type StateSlotInfo,
} from "./user-save-paths";
import { ensureUserSaveRoots } from "./user-save-paths-fs";
import { getVexisUserId } from "./session-user"; // pragma: allowlist secret
import {
  forceKillEmulatorTree,
  forceKillRetroArchByImage,
} from "./emulator-kill";

export { expandArgs, formatArgvForDisplay } from "./launch-argv";
export {
  injectSeamlessFlags,
  stripExclusiveFullscreenFlags,
} from "./seamless-session-cfg";
export { isPidAlive } from "./emulator-kill";

/** How long we wait to see if RetroArch exits immediately (silent failure). */
const STABLE_MS = 1800;

export type LaunchResult = {
  ok: boolean;
  mode: "emulator" | "associate" | "error";
  message: string;
  game: LocalGame | null;
  /** True when Play needs the setup wizard / Settings → Emulator. */
  needsSetup?: boolean;
  /**
   * True when a core could not be resolved/downloaded.
   * Soft failure — UI should show the message + let Play retry (no RetroArch menus).
   */
  needsCore?: boolean;
  /** True when the failure is likely network/download — Play again retries. */
  coreDownloadFailed?: boolean;
  /** PID when emulator is tracked (for Guide / Close game). */
  pid?: number;
  /** Libretro core basename (no extension) when known — for session payload. */
  coreName?: string | null;
  /** Absolute core path when known. */
  corePath?: string | null;
  /** True when a matching local ROM could not be found for guest join. */
  needsRom?: boolean;
};

export type LaunchNetplayOptions = {
  role: "host" | "client";
  nick: string;
  password?: string | null;
  port?: number | null;
  mode?: "host" | "relay" | null;
  relayServer?: string | null;
  /** Direct IP for mode=host clients; ignored for relay (uses MITM hostname). */
  connectHost?: string | null;
};

export type EmulatorSessionEvent =
  | {
      type: "started";
      gameId: string;
      title: string;
      pid: number;
    }
  | {
      type: "exited";
      gameId: string;
      title: string;
      code: number | null;
      reason: "natural" | "quit" | "guide";
    };

type ActiveLaunch = {
  gameId: string;
  title: string;
  pid: number;
  child: ChildProcess;
  /** Absolute emulator exe path (for hard-kill by image name). */
  exePath: string;
  /** Basename e.g. retroarch.exe — taskkill /IM escalation. */
  exeName: string;
  appendConfigPath: string | null;
  quitReason: "natural" | "quit" | "guide";
  /** True when this spawn used RetroArch netplay host/client args. */
  netplay: boolean;
  /** ROM basename without extension — RetroArch state file stem. */
  contentBasename: string;
  /** Absolute per-user savestate directory for this session (if RetroArch). */
  savestateDirectory: string | null;
  /** Absolute per-user savefile directory for this session (if RetroArch). */
  savefileDirectory: string | null;
  userScopeId: string | null;
};

let activeLaunch: ActiveLaunch | null = null;
let sessionHandler: ((event: EmulatorSessionEvent) => void) | null = null;
/**
 * Armed for the whole Close/Quit window (incl. overlay hide → kill).
 * Blocks Guide reopen, RA resume/focus, and fail-closed unpause that otherwise
 * race the first Close and leave RetroArch alive (second Close then works).
 */
let quitInFlight = false;
let quitLatchTimer: ReturnType<typeof setTimeout> | null = null;

export function isEmulatorQuitting(): boolean {
  return quitInFlight;
}

/** Call before overlay hide on Close — onHidden otherwise resumes/focuses RA. */
export function armEmulatorQuit(): void {
  quitInFlight = true;
  if (quitLatchTimer) {
    clearTimeout(quitLatchTimer);
    quitLatchTimer = null;
  }
}

function clearEmulatorQuitLatchNow(): void {
  if (quitLatchTimer) {
    clearTimeout(quitLatchTimer);
    quitLatchTimer = null;
  }
  quitInFlight = false;
}

function releaseEmulatorQuitLatch(holdMs = 1600): void {
  if (quitLatchTimer) clearTimeout(quitLatchTimer);
  quitLatchTimer = setTimeout(() => {
    quitInFlight = false;
    quitLatchTimer = null;
  }, Math.max(0, holdMs));
}

export function setEmulatorSessionHandler(
  handler: ((event: EmulatorSessionEvent) => void) | null,
): void {
  sessionHandler = handler;
}

export function getActiveEmulatorSession(): {
  gameId: string;
  title: string;
  pid: number;
  netplay: boolean;
  contentBasename: string | null;
  savestateDirectory: string | null;
  userScopeId: string | null;
} | null {
  if (!activeLaunch) return null;
  return {
    gameId: activeLaunch.gameId,
    title: activeLaunch.title,
    pid: activeLaunch.pid,
    netplay: activeLaunch.netplay,
    contentBasename: activeLaunch.contentBasename || null,
    savestateDirectory: activeLaunch.savestateDirectory,
    userScopeId: activeLaunch.userScopeId,
  };
}

/** Guide overlay: list Save/Load slots for the active content. */
export function listActiveStateSlots(count = 3): StateSlotInfo[] {
  const launch = activeLaunch;
  if (!launch?.savestateDirectory || !launch.contentBasename) return [];
  return listStateSlots(
    launch.savestateDirectory,
    launch.contentBasename,
    count,
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * NCI may reply before (older RA) or after (modern deferred reply) the write.
 * Poll until the slot file looks fresh. One stable size hit is enough — waiting
 * for two with backoff made Guide Save feel frozen even when the file was ready.
 */
async function waitForSavedSlotFile(
  slot: number,
  before: { mtimeMs: number; existed: boolean; size: number },
  timeoutMs = 4_000,
): Promise<{ slots: StateSlotInfo[]; wrote: boolean }> {
  const deadline = Date.now() + timeoutMs;
  let lastSize = -1;
  let delay = 25;

  while (Date.now() < deadline) {
    const slots = listActiveStateSlots(3);
    const info = slots.find((s) => s.slot === slot);
    if (info?.exists && info.path) {
      let size = 0;
      try {
        size = fs.statSync(info.path).size;
      } catch {
        size = 0;
      }
      const mtime = info.mtimeMs ?? 0;
      // Fresh write: new file, newer mtime, or size changed after NCI save.
      // Also accept same-size overwrite when mtime advanced (common on NTFS).
      const looksFresh =
        size > 0 &&
        (mtime > before.mtimeMs + 0.5 ||
          size !== before.size ||
          !before.existed);
      if (looksFresh) {
        // New file: accept on first sight. Overwrite: require one stable size
        // re-read so we don't catch a half-written replace.
        if (!before.existed && size > 0) {
          return { slots, wrote: true };
        }
        if (size === lastSize && size > 0) {
          return { slots, wrote: true };
        }
        lastSize = size;
      }
    }
    await sleep(delay);
    delay = Math.min(Math.floor(delay * 1.25), 120);
  }

  const slots = listActiveStateSlots(3);
  const info = slots.find((s) => s.slot === slot);
  let size = 0;
  if (info?.exists && info.path) {
    try {
      size = fs.statSync(info.path).size;
    } catch {
      size = 0;
    }
  }
  const wrote =
    Boolean(info?.exists) &&
    size > 0 &&
    ((info?.mtimeMs ?? 0) > before.mtimeMs + 0.5 ||
      size !== before.size ||
      !before.existed);
  return { slots, wrote };
}

function slotDiskSize(info: StateSlotInfo | undefined): number {
  if (!info?.exists || !info.path) return 0;
  try {
    return fs.statSync(info.path).size;
  } catch {
    return 0;
  }
}

/** Cap thumb embeds so Guide / Details IPC stays light. */
const MAX_THUMB_BYTES = 350_000;

function thumbDataUrlForSlot(info: StateSlotInfo): string | null {
  const thumb = info.thumbPath;
  if (!thumb || !info.exists) return null;
  try {
    const st = fs.statSync(thumb);
    if (!st.isFile() || st.size <= 0 || st.size > MAX_THUMB_BYTES) return null;
    const buf = fs.readFileSync(thumb);
    return `data:image/png;base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

export type OverlaySlotRow = {
  slot: number;
  exists: boolean;
  mtimeMs: number | null;
  thumbDataUrl?: string | null;
};

/** Map slot rows for the overlay renderer (no absolute paths). */
function slotsForOverlay(slots: StateSlotInfo[]): OverlaySlotRow[] {
  return slots.map((s) => ({
    slot: s.slot,
    exists: s.exists,
    mtimeMs: s.mtimeMs,
    thumbDataUrl: thumbDataUrlForSlot(s),
  }));
}

/** Overlay: serializable slot rows with optional RA thumbs. */
export function listActiveStateSlotsForUi(count = 3): OverlaySlotRow[] {
  return slotsForOverlay(listActiveStateSlots(count));
}

/**
 * Game Details: probe per-user states for a library ROM (no active session).
 */
export function listGameStateSlotsForUi(
  romPath: string,
  count = 3,
): OverlaySlotRow[] {
  const base = contentBasenameFromRomPath(romPath || "");
  if (!base) return [];
  const roots = ensureUserSaveRoots(getVexisUserId()); // pragma: allowlist secret
  return slotsForOverlay(listStateSlots(roots.states, base, count));
}

/** Guide overlay: SAVE_STATE_SLOT (0–2) then re-probe disk until the slot fills. */
export async function saveActiveStateSlot(
  slot: number,
): Promise<{
  ok: boolean;
  message: string;
  slots: Array<{ slot: number; exists: boolean; mtimeMs: number | null }>;
}> {
  if (!isEmulatorRunning() || !activeLaunch?.savestateDirectory) {
    return {
      ok: false,
      message: "No RetroArch session — Save is only available while playing.",
      slots: [],
    };
  }
  const n = Math.max(0, Math.min(2, Math.floor(Number(slot) || 0)));
  const before = listActiveStateSlots(3);
  const beforeInfo = before.find((s) => s.slot === n);
  const beforeSnap = {
    mtimeMs: beforeInfo?.mtimeMs ?? 0,
    existed: Boolean(beforeInfo?.exists),
    size: slotDiskSize(beforeInfo),
  };
  // Race NCI with disk probe — modern RA replies only after the write, so
  // awaiting NCI first froze the Guide UI for the full save duration.
  const nciPromise = saveRetroArchStateSlot(n, { timeoutMs: 8_000 });
  let { slots, wrote } = await waitForSavedSlotFile(n, beforeSnap, 3_500);
  if (wrote) {
    void nciPromise;
    return {
      ok: true,
      message: `Saved to slot ${n + 1}`,
      slots: slotsForOverlay(slots),
    };
  }
  const result = await nciPromise;
  if (!wrote) {
    const retry = await waitForSavedSlotFile(n, beforeSnap, 1_500);
    slots = retry.slots;
    wrote = retry.wrote;
  }
  // Timed out with no NCI reply — try older SAVE_STATE slot-homing once.
  // (Unknown-command path already homes inside saveRetroArchStateSlot.)
  if (!wrote && !result.reply) {
    await saveOrLoadViaSlotHoming(n, "save");
    const homed = await waitForSavedSlotFile(n, beforeSnap, 4_000);
    slots = homed.slots;
    wrote = homed.wrote;
  }
  if (wrote) {
    return {
      ok: true,
      message: `Saved to slot ${n + 1}`,
      slots: slotsForOverlay(slots),
    };
  }
  // Do not flash "Saved" when the slot file is missing or unchanged.
  return {
    ok: false,
    message: result.message || "Could not save state.",
    slots: slotsForOverlay(slots),
  };
}

/** Guide overlay: LOAD_STATE_SLOT for an existing file. */
export async function loadActiveStateSlot(
  slot: number,
): Promise<{
  ok: boolean;
  message: string;
  slots: Array<{ slot: number; exists: boolean; mtimeMs: number | null }>;
}> {
  if (!isEmulatorRunning() || !activeLaunch?.savestateDirectory) {
    return {
      ok: false,
      message: "No RetroArch session — Load is only available while playing.",
      slots: [],
    };
  }
  const n = Math.max(0, Math.min(2, Math.floor(slot)));
  const before = listActiveStateSlots(3);
  const info = before.find((s) => s.slot === n);
  if (!info?.exists) {
    return {
      ok: false,
      message: `Slot ${n + 1} is empty.`,
      slots: slotsForOverlay(before),
    };
  }
  const result = await loadRetroArchStateSlot(n);
  // Re-probe so UI stays in sync; LOAD does not change mtime but keeps exists.
  const slots = listActiveStateSlots(3);
  return {
    ok: result.ok,
    message: result.ok
      ? `Loaded slot ${n + 1}`
      : result.message || `Could not load slot ${n + 1}`,
    slots: slotsForOverlay(slots),
  };
}

export function isEmulatorRunning(): boolean {
  return activeLaunch != null && activeLaunch.child.exitCode == null;
}

function emit(event: EmulatorSessionEvent): void {
  try {
    sessionHandler?.(event);
  } catch {
    // Renderer handlers must not break main.
  }
}

function clearActive(reason: ActiveLaunch["quitReason"], code: number | null): void {
  const prev = activeLaunch;
  if (!prev) return;
  activeLaunch = null;
  clearSeamlessAppendConfig(prev.appendConfigPath);
  emit({
    type: "exited",
    gameId: prev.gameId,
    title: prev.title,
    code,
    reason: prev.quitReason !== "natural" ? prev.quitReason : reason,
  });
}

function attachExitTracking(launch: ActiveLaunch): void {
  const { child } = launch;
  child.once("exit", (code) => {
    if (activeLaunch?.pid !== launch.pid) return;
    clearActive(launch.quitReason, code ?? 0);
  });
  child.once("error", () => {
    if (activeLaunch?.pid !== launch.pid) return;
    clearActive(launch.quitReason, null);
  });
}

/**
 * Force-quit the running emulator (Close game / Guide / Quit app).
 * Always hard-kills RetroArch by PID + image name — even when tracking was
 * lost (activeLaunch null). Soft close alone leaves RA in the taskbar with
 * sticky Now Playing + a dead shell pad.
 *
 * Arms quitInFlight for the kill + a short hold so overlay onHidden cannot
 * unpause/focus RA and Guide-steal cannot reopen mid-kill (first-Close race).
 */
export async function quitActiveEmulator(
  reason: "quit" | "guide" = "quit",
): Promise<boolean> {
  armEmulatorQuit();
  try {
    const launch = activeLaunch;

    if (launch) {
      launch.quitReason = reason;
      const { pid } = launch;
      try {
        await forceKillEmulatorTree({
          pid: launch.pid,
          child: launch.child,
          exeName: launch.exeName,
        });
      } catch {
        try {
          launch.child.kill();
        } catch {
          /* ignore */
        }
        await forceKillRetroArchByImage().catch(() => undefined);
      }

      // Detached children often skip the ChildProcess "exit" event after taskkill.
      // Emit exited once the tree is dead (or after best-effort kill).
      if (activeLaunch?.pid === pid) {
        clearActive(reason, null);
      }
      // Belt-and-suspenders — survivors after PID race.
      await forceKillRetroArchByImage().catch(() => undefined);
      return true;
    }

    // Tracking lost / false exit — still nuke RA and tell the renderer to
    // clear Now Playing + reclaim the pad.
    try {
      await forceKillRetroArchByImage();
    } catch {
      /* ignore */
    }
    emit({
      type: "exited",
      gameId: "",
      title: "game",
      code: null,
      reason,
    });
    return true;
  } finally {
    releaseEmulatorQuitLatch(1600);
  }
}

function isLegacyDefaultArgs(args: string): boolean {
  const t = args.trim();
  return t.length === 0 || t === LEGACY_DEFAULT_ARGS || t === "{rom}";
}

function absoluteExistingPath(p: string | null | undefined): string | null {
  if (!p) return null;
  const resolved = path.resolve(p);
  return fs.existsSync(resolved) ? resolved : null;
}

/**
 * Build RetroArch/emulator argv. Exported for unit tests.
 * Always uses absolute core + ROM paths when auto-resolving.
 */
export function buildArgv(
  emulatorPath: string,
  romPath: string,
  romExt: string,
  template: string,
  consoleSystem?: string | null,
):
  | {
      ok: true;
      args: string[];
      corePath: string | null;
      usedAutoCore: boolean;
    }
  | { ok: false; needsCore: true; message: string } {
  const romAbs = path.resolve(romPath);
  const wantsCoreToken = template.includes("{core}");
  const autoCore =
    isRetroArchPath(emulatorPath) &&
    (isLegacyDefaultArgs(template) || wantsCoreToken);

  const coreSearchDirs = [
    path.join(path.dirname(path.resolve(emulatorPath)), "cores"),
    managedCoresDirectory(),
  ];

  let corePath: string | null = null;
  if (autoCore || wantsCoreToken) {
    corePath = absoluteExistingPath(
      resolveInstalledCore(emulatorPath, romExt, consoleSystem) ??
        resolveCoreForRom(
          emulatorPath,
          romExt,
          coreSearchDirs,
          consoleSystem,
        ),
    );
  }

  if (isRetroArchPath(emulatorPath) && isLegacyDefaultArgs(template)) {
    if (!corePath) {
      const names = expectedCoreNames(romExt, consoleSystem);
      const hint =
        names.length > 0
          ? `Vexis will try to download one of: ${names.join(", ")}. Press Play again to retry.`
          : `Set Arguments in Settings → Emulator to include -L "path\\to\\core" "{rom}".`;
      return {
        ok: false,
        needsCore: true,
        message: `No libretro core ready for ${romExt || "this ROM"}. ${hint}`,
      };
    }
    // Prefer argv array (no shell) — correct for paths with spaces.
    return {
      ok: true,
      args: buildAutoCoreArgv(corePath, romAbs),
      corePath,
      usedAutoCore: true,
    };
  }

  if (wantsCoreToken && !corePath) {
    return {
      ok: false,
      needsCore: true,
      message: `Arguments use {core} but no matching core was found for ${romExt}. Press Play to retry download, or replace {core} with a full core path.`,
    };
  }

  return {
    ok: true,
    args: expandArgs(template || LEGACY_DEFAULT_ARGS, {
      rom: romAbs,
      core: corePath ?? "",
    }),
    corePath,
    usedAutoCore: false,
  };
}

function waitForStableProcess(
  child: ChildProcess,
  ms: number,
): Promise<{ alive: boolean; code: number | null; err: Error | null }> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (
      alive: boolean,
      code: number | null,
      err: Error | null,
    ) => {
      if (settled) return;
      settled = true;
      resolve({ alive, code, err });
    };

    child.once("error", (err) => finish(false, null, err));
    child.once("exit", (code) => finish(false, code ?? 0, null));

    // Already exited before listeners (rare race).
    if (child.exitCode != null || child.signalCode != null) {
      finish(false, child.exitCode, null);
      return;
    }

    setTimeout(() => finish(true, null, null), ms);
  });
}

function coreBasename(corePath: string | null | undefined): string | null {
  if (!corePath) return null;
  const base = path.basename(corePath);
  return base.replace(/\.(dll|so|dylib)$/i, "") || null;
}

function resolveNetplayOpts(
  netplay: LaunchNetplayOptions | null | undefined,
): NetplayLaunchOptions | null {
  if (!netplay) return null;
  const mode = netplay.mode ?? "relay";
  let connectHost = netplay.connectHost?.trim() || null;
  if (netplay.role === "client") {
    if (mode === "relay") {
      connectHost = resolveRelayHostname(netplay.relayServer);
    } else if (!connectHost) {
      throw new Error(
        "Direct netplay join needs the host address. Ask the host to share it, or use relay mode.",
      );
    }
  }
  return {
    role: netplay.role,
    nick: netplay.nick,
    password: netplay.password,
    port: netplay.port,
    mode,
    relayServer: netplay.relayServer,
    connectHost,
  };
}

/** Launch via configured emulator with RetroArch-aware defaults. */
export type LaunchPlayOptions = {
  /** Resume into Guide save slot 0–2 after content load (savestate_auto_load). */
  resumeSlot?: number | null;
  /**
   * Per-launch Hardcore override for session appendconfig (this Play only).
   * When omitted: Hardcore for normal Play; softcore when `resumeSlot` is set.
   */
  hardcoreMode?: boolean | null;
};

export async function launchGame(
  gameRef: string | LibraryGameRef,
  netplay?: LaunchNetplayOptions | null,
  playOpts?: LaunchPlayOptions | null,
): Promise<LaunchResult> {
  const game = resolveLibraryGameOrHeal(gameRef);
  if (!game) {
    return {
      ok: false,
      mode: "error",
      message: "Game not found in local library.",
      game: null,
    };
  }
  const gameId = game.id;

  if (!fs.existsSync(game.filePath)) {
    return {
      ok: false,
      mode: "error",
      needsRom: true,
      message: `ROM file missing: ${game.filePath}. Add your own copy — Vexis never downloads ROMs.`,
      game,
    };
  }

  const settings = loadSettings();
  const emu = settings.emulatorPath.trim();

  if (emu && !fs.existsSync(emu)) {
    return {
      ok: false,
      mode: "error",
      needsSetup: true,
      message: `Emulator not found at ${emu}. Re-run Setup or browse to retroarch.exe in Settings → Emulator.`,
      game,
    };
  }

  if (emu && fs.existsSync(emu)) {
    // Crash / PS1: launch .cue when a sibling exists so we don't feed raw .bin
    // into Genesis-first core candidates.
    const content = preferPs1CueContent(
      game.filePath,
      game.extension,
      game.consoleSystem,
    );
    const launchPath = content.filePath;
    const launchExt = content.extension;

    let ensuredCorePath: string | null = null;
    // Drop ROM → play: silently fetch a preferred core when RetroArch + auto args.
    if (
      isRetroArchPath(emu) &&
      (isLegacyDefaultArgs(settings.emulatorArgs) ||
        settings.emulatorArgs.includes("{core}"))
    ) {
      const ensured = await ensureCoreForRom(
        emu,
        launchExt,
        game.consoleSystem,
      );
      if (!ensured.ok) {
        return {
          ok: false,
          mode: "error",
          needsCore: true,
          coreDownloadFailed: ensured.retryable,
          message: ensured.message,
          game,
        };
      }
      ensuredCorePath = absoluteExistingPath(ensured.corePath);
      if (!ensuredCorePath) {
        return {
          ok: false,
          mode: "error",
          needsCore: true,
          coreDownloadFailed: true,
          message: `Core install missing after download: ${ensured.corePath}. Press Play to retry.`,
          game,
        };
      }
    }

    const built = buildArgv(
      emu,
      launchPath,
      launchExt,
      settings.emulatorArgs,
      game.consoleSystem,
    );
    if (!built.ok) {
      return {
        ok: false,
        mode: "error",
        needsCore: true,
        message: built.message,
        game,
      };
    }

    // Prefer the just-ensured absolute install path (RetroArch cores/ or
    // userData/libretro-cores) over a stale relative basename.
    if (
      ensuredCorePath &&
      (built.corePath == null ||
        path.resolve(built.corePath) !== ensuredCorePath)
    ) {
      built.corePath = ensuredCorePath;
      if (built.usedAutoCore) {
        built.args = buildAutoCoreArgv(
          ensuredCorePath,
          path.resolve(launchPath),
        );
      } else if (settings.emulatorArgs.includes("{core}")) {
        built.args = expandArgs(settings.emulatorArgs, {
          rom: path.resolve(launchPath),
          core: ensuredCorePath,
        });
      }
    }

    let netplayOpts: NetplayLaunchOptions | null = null;
    try {
      netplayOpts = resolveNetplayOpts(netplay);
    } catch (err) {
      return {
        ok: false,
        mode: "error",
        message:
          err instanceof Error ? err.message : "Invalid netplay options.",
        game,
      };
    }

    if (netplayOpts && !isRetroArchPath(emu)) {
      return {
        ok: false,
        mode: "error",
        needsSetup: true,
        message:
          "Netplay requires RetroArch. Set Settings → Emulator to retroarch.exe.",
        game,
      };
    }

    // One active session — close prior game before launching another.
    if (isEmulatorRunning() || isEmulatorQuitting()) {
      await quitActiveEmulator("quit");
    }
    // New Play must not inherit the Close latch (blocks Guide / pause).
    clearEmulatorQuitLatchNow();

    let appendConfigPath: string | null = null;
    let savestateDirectory: string | null = null;
    let savefileDirectory: string | null = null;
    let userScopeId: string | null = null;
    const contentBasename = contentBasenameFromRomPath(game.filePath);
    if (isRetroArchPath(emu)) {
      try {
        const resumeSlot =
          typeof playOpts?.resumeSlot === "number" &&
          Number.isFinite(playOpts.resumeSlot)
            ? Math.max(0, Math.min(2, Math.floor(playOpts.resumeSlot)))
            : null;
        // Default Hardcore. Quick-Resume / explicit override → softcore session.
        const hardcoreMode =
          typeof playOpts?.hardcoreMode === "boolean"
            ? playOpts.hardcoreMode
            : resumeSlot == null;
        const written = writeSeamlessAppendConfig({
          ...(netplayOpts
            ? {
                netplay: netplayOpts,
                consoleSystem: game.consoleSystem,
                coreBasename: coreBasename(built.corePath),
              }
            : {}),
          resumeSlot,
          hardcoreMode,
        });
        appendConfigPath = written.appendConfigPath;
        savestateDirectory = written.savestateDirectory;
        savefileDirectory = written.savefileDirectory;
        userScopeId = written.userScopeId;
      } catch (err) {
        // Fail closed — launching without appendconfig dual-drives Vexis Guide
        // with RetroArch Quick Menu (Start+Select / menu combo still live).
        return {
          ok: false,
          mode: "error",
          message:
            err instanceof Error
              ? `Could not prepare RetroArch session config (${err.message}). Free disk space / check permissions, then try again.`
              : "Could not prepare RetroArch session config for Guide isolation. Free disk space / check permissions, then try again.",
          game,
        };
      }
    }

    let args = injectSeamlessFlags(built.args, emu, appendConfigPath);
    if (netplayOpts && isRetroArchPath(emu)) {
      try {
        args = [...args, ...buildNetplayArgv(netplayOpts)];
      } catch (err) {
        clearSeamlessAppendConfig(appendConfigPath);
        return {
          ok: false,
          mode: "error",
          message:
            err instanceof Error ? err.message : "Could not build netplay args.",
          game,
        };
      }
    }

    const cwd = path.dirname(path.resolve(emu));
    try {
      const child = spawn(emu, args, {
        detached: true,
        stdio: "ignore",
        windowsHide: false,
        shell: false,
        cwd,
      });

      const stable = await waitForStableProcess(child, STABLE_MS);
      if (!stable.alive) {
        clearSeamlessAppendConfig(appendConfigPath);
        const detail = stable.err
          ? stable.err.message
          : `process exited immediately (code ${stable.code ?? "?"})`;
        const netplayHint = netplayOpts
          ? " Netplay host/join args were included — try solo Play first, or Host party only when you want friends."
          : "";
        return {
          ok: false,
          mode: "error",
          needsCore: isRetroArchPath(emu),
          message: `Emulator failed to stay running: ${detail}. RetroArch usually needs -L <core> plus the ROM. Current args: ${formatArgvForDisplay(args)}. Check Settings → Emulator (core path / Online Updater cores).${netplayHint}`,
          game,
        };
      }

      const pid = child.pid;
      if (pid == null) {
        clearSeamlessAppendConfig(appendConfigPath);
        return {
          ok: false,
          mode: "error",
          message: "Emulator spawned without a PID.",
          game,
        };
      }

      const exePath = path.resolve(emu);
      const launch: ActiveLaunch = {
        gameId: game.id,
        title: game.title,
        pid,
        child,
        exePath,
        exeName: path.basename(exePath),
        appendConfigPath,
        quitReason: "natural",
        netplay: Boolean(netplayOpts),
        contentBasename,
        savestateDirectory,
        savefileDirectory,
        userScopeId,
      };
      activeLaunch = launch;
      attachExitTracking(launch);

      // Detach from Electron lifetime but keep our ChildProcess handle for tracking.
      child.unref();

      emit({
        type: "started",
        gameId: game.id,
        title: game.title,
        pid,
      });

      const updated = markPlayed(gameId);
      const coreName = coreBasename(built.corePath);
      const coreNote = built.corePath
        ? ` · core ${path.basename(built.corePath)}`
        : "";
      const netplayNote = netplayOpts
        ? netplayOpts.role === "host"
          ? " · netplay host"
          : " · netplay join"
        : "";
      return {
        ok: true,
        mode: "emulator",
        message: `Launched fullscreen with ${emu}${coreNote}${netplayNote}`,
        game: updated ?? game,
        pid,
        coreName,
        corePath: built.corePath,
      };
    } catch (err) {
      clearSeamlessAppendConfig(appendConfigPath);
      const message =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: string }).message)
          : "Failed to spawn emulator.";
      return { ok: false, mode: "error", message, game };
    }
  }

  return {
    ok: false,
    mode: "error",
    needsSetup: true,
    message:
      "No emulator path set. Finish Setup or open Settings → Emulator, browse to RetroArch (retroarch.exe), then try Play again.",
    game,
  };
}

export type JoinNetplaySessionInput = {
  romSha1?: string | null;
  romCrc?: string | null;
  consoleSystem?: string | null;
  title?: string | null;
  nick: string;
  password?: string | null;
  port?: number | null;
  mode?: "host" | "relay" | null;
  relayServer?: string | null;
  connectHost?: string | null;
};

/**
 * Guest join: match local ROM by content hash, ensure same core path, spawn
 * RetroArch as netplay client (MITM relay by default).
 */
export async function joinNetplaySession(
  input: JoinNetplaySessionInput,
): Promise<LaunchResult> {
  const game = findGameByContentHash({
    sha1: input.romSha1,
    crc32: input.romCrc,
    consoleSystem: input.consoleSystem,
    title: input.title,
  });
  if (!game) {
    const hint = input.title
      ? `Add the same ROM dump for “${input.title}”`
      : "Add the matching ROM";
    return {
      ok: false,
      mode: "error",
      needsRom: true,
      message: `${hint} to your library (BYO — Vexis never downloads ROMs), then Accept again.`,
      game: null,
    };
  }

  // Netplay always softcore — Hardcore + netplay is a bad combo / RA policy.
  return launchGame(
    game.id,
    {
      role: "client",
      nick: input.nick,
      password: input.password,
      port: input.port,
      mode: input.mode ?? "relay",
      relayServer: input.relayServer,
      connectHost: input.connectHost,
    },
    { hardcoreMode: false },
  );
}

/** Optional OS association path kept for advanced Settings use. */
export async function launchViaAssociation(
  gameRef: string | LibraryGameRef,
): Promise<LaunchResult> {
  const game = resolveLibraryGameOrHeal(gameRef);
  if (!game) {
    return {
      ok: false,
      mode: "error",
      message: "Game not found in local library.",
      game: null,
    };
  }
  const errMsg = await shell.openPath(game.filePath);
  if (errMsg) {
    return {
      ok: false,
      mode: "error",
      message: errMsg,
      game,
    };
  }
  const updated = markPlayed(game.id);
  return {
    ok: true,
    mode: "associate",
    message: "Opened via OS file association.",
    game: updated ?? game,
  };
}
