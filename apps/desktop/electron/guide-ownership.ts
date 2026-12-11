/**
 * Best-effort Xbox Guide / PS (primary) + Start+Select (fallback) ownership
 * while Vexis is the living-room shell.
 *
 * Reality check (Windows):
 * - True exclusive Guide capture needs an in-process XInput/Steam Input hook
 *   inside the game. Electron cannot detour RetroArch. Steam BPM may still
 *   see Guide.
 * - Strongest practical path (Steam-like without the hook):
 *   1. Poll undocumented XInputGetStateEx (ordinal 100) for Guide bit 0x0400
 *      — standard XInputGetState often strips Guide.
 *   2. Prefer Guide as primary open/close; Start+Select (Back+Start) remains
 *      the reliable fallback when Guide is OS-swallowed.
 *   3. While emulating: chords toggle the Guide overlay ONLY — never focus the
 *      Vexis shell (that leaked LB/RB tab changes and other-monitor apps).
 *   4. Overlay focus + RetroArch pause → exclusive pad for the menu.
 *   5. While ownership is on: disable controller→Game Bar nexus
 *      (`UseNexusForGameBarEnabled=0`), best-effort Steam
 *      `bUseXboxGuideButton=0`, dismiss Game Bar windows, and minimize Steam
 *      Big Picture that still spawns — then re-focus the overlay HWND so
 *      minimize does not hand the pad to RetroArch.
 *   6. Shell Guide (Home / Library / …): dismiss stealers must re-focus the
 *      **main window** HWND — never a hidden overlay left over from a prior
 *      session. Refocusing the wrong HWND flashes the taskbar (fullscreen
 *      focus loss) and kills Chromium Gamepad on the Guide Menu flyout.
 *
 * Tips: disable Steam “Xbox button opens Big Picture” (registry suppress is
 * best-effort; dismiss + overlay refocus remains the reactive path).
 */

import { BrowserWindow, ipcMain } from "electron";
import { spawn, type ChildProcess } from "node:child_process";
import {
  applyOsGuideSuppressors,
  dismissOsGuideStealersBurst,
  isSteamRunningCached,
  prewarmOsGuideStealers,
  querySteamRunning,
  restoreOsGuideSuppressors,
} from "./game-bar-suppress";
import { resolveGuideStealerRefocusHwnd } from "./guide-stealer-refocus";
import { noteMidPlayPadActivity } from "./mid-play-pad-activity";
import {
  forceForegroundWindow,
  hwndFromNativeHandle,
} from "./overlay-focus";
import { shouldEnsureLivingRoomFullscreen } from "./living-room-fs-intent";
import { loadSettings } from "./settings";

export { resolveGuideStealerRefocusHwnd } from "./guide-stealer-refocus";

export type GuideWhileEmulatingReason = "chord" | "steal";

export type GuideOwnershipController = {
  setEnabled: (value: boolean) => void;
  /**
   * Suppress minimize/blur reclaim for a window (ms).
   * Use before intentional quit, and around Play → RetroArch handoff so a
   * fullscreen spawn does not look like Steam Guide stealing focus.
   */
  ignoreNextMinimize: (ms?: number) => void;
  /** True once XInputGetStateEx has reported a Guide edge this session. */
  guideButtonSeen: () => boolean;
  /**
   * Optional HWND (decimal) of the in-game overlay — stealer dismiss passes
   * re-foreground it so Steam minimize does not land focus on RetroArch.
   */
  setOverlayHwndProvider: (provider: (() => string | null) | null) => void;
  dispose: () => void;
};

type RestoreFn = () => void;
type OpenGuideFn = () => void;

const RECLAIM_COOLDOWN_MS = 900;
const FOCUS_BURST_MS = [0, 80, 200, 450, 900] as const;
const XINPUT_FOCUS_GRACE_MS = 60;
/**
 * Guide-scoped reclaim window (blur → stealer fight / optional AOT pulse).
 * Matches the soft-hold ignoreMinimize window so Steam taskbar steal after
 * Guide is still fought — #309 general blur reclaim stays off outside this.
 */
const GUIDE_EDGE_MS = 1500;
/** One-shot screen-saver AOT clear after Guide-scoped residual Steam steal. */
const GUIDE_SCOPED_AOT_MS = 150;
/** Debounce duplicate GUIDE + SELECT_START edges from the same physical press. */
const CHORD_DEBOUNCE_MS = 360;

type XInputPoller = {
  stop: () => void;
};

export type ChordKind = "GUIDE" | "SELECT_START";

/**
 * Long-lived PowerShell helper that polls XInput for:
 * - Guide bit via XInputGetStateEx ordinal 100 (0x0400) — primary
 * - Back (Select) + Start together (0x0020 | 0x0010) — fallback
 *
 * Falls back to stock XInputGetState if GetStateEx is unavailable.
 * No native npm addon — loads xinput1_4 / xinput1_3 via Add-Type. Windows only.
 */
function startXInputChordPoller(
  onChord: (kind: ChordKind) => void,
): XInputPoller | null {
  if (process.platform !== "win32") return null;

  const script = `
$ErrorActionPreference = 'SilentlyContinue'
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class VexisXInput {
  [StructLayout(LayoutKind.Sequential)]
  public struct XINPUT_GAMEPAD {
    public ushort wButtons;
    public byte bLeftTrigger;
    public byte bRightTrigger;
    public short sThumbLX;
    public short sThumbLY;
    public short sThumbRX;
    public short sThumbRY;
  }
  [StructLayout(LayoutKind.Sequential)]
  public struct XINPUT_STATE {
    public uint dwPacketNumber;
    public XINPUT_GAMEPAD Gamepad;
  }
  // Undocumented: ordinal 100 returns the Guide bit (Steam / Xbox apps use this).
  [DllImport("xinput1_4.dll", EntryPoint="#100")]
  public static extern uint XInputGetStateEx4(uint dwUserIndex, ref XINPUT_STATE pState);
  [DllImport("xinput1_3.dll", EntryPoint="#100")]
  public static extern uint XInputGetStateEx3(uint dwUserIndex, ref XINPUT_STATE pState);
  [DllImport("xinput1_4.dll", EntryPoint="XInputGetState")]
  public static extern uint XInputGetState4(uint dwUserIndex, ref XINPUT_STATE pState);
  [DllImport("xinput1_3.dll", EntryPoint="XInputGetState")]
  public static extern uint XInputGetState3(uint dwUserIndex, ref XINPUT_STATE pState);

  public static ushort ButtonsEx() {
    XINPUT_STATE st = new XINPUT_STATE();
    for (uint i = 0; i < 4; i++) {
      uint r = 0xFFFFFFFF;
      try { r = XInputGetStateEx4(i, ref st); } catch { r = 0xFFFFFFFF; }
      if (r != 0) {
        try { r = XInputGetStateEx3(i, ref st); } catch { r = 0xFFFFFFFF; }
      }
      if (r != 0) {
        try { r = XInputGetState4(i, ref st); } catch { r = 0xFFFFFFFF; }
      }
      if (r != 0) {
        try { r = XInputGetState3(i, ref st); } catch { r = 0xFFFFFFFF; }
      }
      if (r == 0) return st.Gamepad.wButtons;
    }
    return 0;
  }
}
"@
$prevGuide = $false
$prevCombo = $false
$prevPad = $false
$lastPadOut = 0
while ($true) {
  $btn = [VexisXInput]::ButtonsEx()
  $guide = ($btn -band 0x0400) -ne 0
  $combo = (($btn -band 0x0020) -ne 0) -and (($btn -band 0x0010) -ne 0)
  # Prefer Guide when both fire on the same edge (Guide often arrives with Start).
  if ($guide -and -not $prevGuide) { Write-Output 'GUIDE' }
  elseif ($combo -and -not $prevCombo) { Write-Output 'SELECT_START' }
  # Throttled pad activity for mid-play RA harvest gating (not every 20ms).
  $pad = $btn -ne 0
  $now = [Environment]::TickCount
  if ($pad -and ((-not $prevPad) -or (($now - $lastPadOut) -gt 2000))) {
    Write-Output 'PAD'
    $lastPadOut = $now
  }
  $prevGuide = $guide
  $prevCombo = $combo
  $prevPad = $pad
  Start-Sleep -Milliseconds 20
}
`;

  let child: ChildProcess | null = null;
  try {
    child = spawn(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-Command",
        script,
      ],
      {
        windowsHide: true,
        stdio: ["ignore", "pipe", "ignore"],
      },
    );
  } catch {
    return null;
  }

  const proc = child;
  let buffer = "";
  proc.stdout?.setEncoding("utf8");
  proc.stdout?.on("data", (chunk: string) => {
    buffer += chunk;
    let idx: number;
    while ((idx = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);
      if (line === "PAD") {
        noteMidPlayPadActivity();
        continue;
      }
      if (line === "GUIDE" || line === "SELECT_START") {
        noteMidPlayPadActivity();
        onChord(line);
      }
    }
  });
  proc.on("error", () => {
    /* ignore spawn failures */
  });

  return {
    stop: () => {
      if (!child) return;
      try {
        child.kill();
      } catch {
        /* ignore */
      }
      child = null;
    },
  };
}

export function attachGuideOwnership(options: {
  getWindow: () => BrowserWindow | null;
  restoreShell: RestoreFn;
  openGuide: OpenGuideFn;
  /**
   * In-game Guide overlay path — must NOT focus the shell or other apps.
   * `chord` = intentional toggle; `steal` = Game Bar / BPM stole focus —
   * reassert overlay visibility without toggling closed.
   */
  onGuideWhileEmulating?: (reason: GuideWhileEmulatingReason) => void;
  isEmulatorRunning?: () => boolean;
  /**
   * Play → RA handoff before `activeLaunch` is set (or briefly after).
   * Guide must dismiss Start stealers / never open shell Menu (0.2.87).
   */
  isPlayHandoff?: () => boolean;
  /** Cached RetroArch HWND — stealer refocus when overlay is still cold. */
  raHwndProvider?: () => string | null;
}): GuideOwnershipController {
  let enabled = loadSettings().vexisOwnsGuide !== false;
  let ignoreMinimizeUntil = 0;
  let lastReclaimAt = 0;
  let disposed = false;
  let attachedWin: BrowserWindow | null = null;
  /** Guide edge seen recently (renderer or XInput) — allows soft blur reclaim. */
  let guideEdgeUntil = 0;
  let lastChordAt = 0;
  let guideButtonSeen = false;
  /** One brief AOT pulse per Guide edge (Steam residual only). */
  let guideScopedAotUsed = false;
  let overlayHwndProvider: (() => string | null) | null = null;

  const inGameGuidePath = () =>
    Boolean(options.isEmulatorRunning?.()) || Boolean(options.isPlayHandoff?.());

  const markGuideEdge = () => {
    guideEdgeUntil = Date.now() + GUIDE_EDGE_MS;
    guideScopedAotUsed = false;
    // Warm Steam-running cache for Controllers + AOT gate (TTL, not spam).
    void querySteamRunning();
  };

  /** Main-window HWND for shell Guide stealer dismiss (exclusive fullscreen hold). */
  const shellHwnd = (): string | null => {
    const win = options.getWindow();
    if (!win || win.isDestroyed()) return null;
    try {
      return hwndFromNativeHandle(win.getNativeWindowHandle());
    } catch {
      return null;
    }
  };

  /**
   * Soft shell focus — Electron restore + soft FS ensure, then Win32
   * SetForeground without SW_RESTORE / AOT thrash. Order matters: SW_RESTORE
   * or stealer-before-hold flashes the taskbar out of exclusive fullscreen.
   *
   * Never unconditional setFullScreen(true) — that leave/enter flap painted
   * the taskbar on Settings / System soft-hold (0.2.83 dogfood). Honor
   * living-room-fs-intent so F11 windowed sticks.
   *
   * Already-visible exclusive FS: skip Electron show() (Firefox/taskbar flap).
   */
  const holdShellFocus = () => {
    if (inGameGuidePath()) return;
    const win = options.getWindow();
    if (!win || win.isDestroyed()) return;
    try {
      if (win.isMinimized()) win.restore();
      if (
        shouldEnsureLivingRoomFullscreen({
          wantLivingRoom: loadSettings().fullscreenOnLaunch !== false,
          alreadyFullscreen: win.isFullScreen(),
        })
      ) {
        win.setFullScreen(true);
        win.setMenuBarVisibility(false);
        win.setAutoHideMenuBar(true);
      }
      const sealed =
        win.isVisible() && win.isFullScreen() && !win.isMinimized();
      forceForegroundWindow(win, {
        alwaysOnTop: false,
        restoreIfMinimized: false,
        skipElectronShow: sealed,
      });
    } catch {
      /* best-effort */
    }
  };

  /**
   * Last-resort cover when Steam still taskbar-activates after dismiss.
   * Hard gates: inside GUIDE_EDGE_MS, shell only, Steam known running,
   * once per Guide edge. Never on ordinary blur / alt-tab / Settings.
   * Clears AOT in ~150ms — not sticky (#309 dual-mon).
   */
  const maybeGuideScopedAotPulse = () => {
    if (guideScopedAotUsed) return;
    if (Date.now() > guideEdgeUntil) return;
    if (inGameGuidePath()) return;
    if (!isSteamRunningCached()) return;
    const win = options.getWindow();
    if (!win || win.isDestroyed()) return;
    guideScopedAotUsed = true;
    try {
      win.setAlwaysOnTop(true, "screen-saver");
      holdShellFocus();
      setTimeout(() => {
        if (disposed) return;
        const w = options.getWindow();
        if (!w || w.isDestroyed()) return;
        try {
          w.setAlwaysOnTop(false);
        } catch {
          /* ignore */
        }
        if (inGameGuidePath()) return;
        holdShellFocus();
      }, GUIDE_SCOPED_AOT_MS);
    } catch {
      /* Some hosts reject always-on-top levels — soft-hold still ran. */
    }
  };

  /** Game Bar close + Steam BPM minimize + correct HWND refocus after Guide. */
  const fightOsGuideStealers = () => {
    if (!enabled || disposed) return;
    const emulating = inGameGuidePath();
    // Live provider — in-game later ticks still see overlay after prewarm/show;
    // shell ticks always re-assert the main window (never a hidden overlay).
    // Shell: NOSHOW so Win32 never SW_RESTORE (exclusive FS flash).
    // Emulating without overlay HWND: fall back to RA so Start dismiss does not
    // hand the pad to Explorer on a second monitor (0.2.87 dogfood).
    dismissOsGuideStealersBurst({
      overlayHwnd: () =>
        resolveGuideStealerRefocusHwnd({
          emulating,
          overlayHwnd: overlayHwndProvider?.() ?? null,
          shellHwnd: shellHwnd(),
          raHwnd: options.raHwndProvider?.() ?? null,
        }),
      noShow: !emulating,
    });
  };

  /**
   * Focused shell Guide/Y: re-apply HKCU + minimize Steam Store without
   * soft-hold / markGuideEdge / Electron Z-order (#309 zero-Z Menu).
   * Steam relaunch rewrites Guide DWORD; focused early-return used to skip
   * dismiss entirely (Jacob 0.2.87 Store steal).
   */
  const quietFightSteamStealers = () => {
    void applyOsGuideSuppressors();
    // null refocus — shell already FG; only demote Steam (no SetForeground flap).
    dismissOsGuideStealersBurst({
      overlayHwnd: null,
      noShow: true,
    });
  };

  /** Soft-hold first, then stealer dismiss — keep FS foreground during CloseGameBar. */
  const softHoldThenFightStealers = () => {
    // Re-assert HKCU suppressors every Guide edge — Steam/Game Bar can rewrite
    // bUseXboxGuideButton / nexus after a client update; attach-only apply left
    // a regression path where Guide briefly opened Steam BPM again.
    void applyOsGuideSuppressors();
    if (inGameGuidePath()) {
      fightOsGuideStealers();
      return;
    }
    // Suppress Game Bar minimize → reclaim fork while soft-hold is running.
    const until = Date.now() + 1500;
    if (until > ignoreMinimizeUntil) ignoreMinimizeUntil = until;
    holdShellFocus();
    fightOsGuideStealers();
  };

  /** Shell-only reclaim. Never used while RetroArch is running. */
  const reclaimShell = (_reason: string) => {
    if (!enabled || disposed) return;
    if (inGameGuidePath()) {
      fightOsGuideStealers();
      options.onGuideWhileEmulating?.("chord");
      return;
    }
    const now = Date.now();
    if (now - lastReclaimAt < RECLAIM_COOLDOWN_MS) return;
    lastReclaimAt = now;

    const win = options.getWindow();
    if (!win || win.isDestroyed()) return;

    softHoldThenFightStealers();
    for (const ms of FOCUS_BURST_MS) {
      setTimeout(() => {
        if (disposed) return;
        options.restoreShell();
      }, ms);
    }
    options.openGuide();
  };

  const onMinimize = () => {
    if (!enabled || disposed) return;
    if (Date.now() < ignoreMinimizeUntil) return;
    // While emulating: Steam BPM / Game Bar minimize → keep overlay, not shell.
    if (inGameGuidePath()) {
      markGuideEdge();
      fightOsGuideStealers();
      options.onGuideWhileEmulating?.("steal");
      return;
    }
    // Only reclaim when minimize follows a Guide edge (Steam / Game Bar).
    // Plain taskbar icon click must not fight restore or open Guide — that
    // races exclusive-fullscreen and leaves a white compositor frame.
    if (Date.now() > guideEdgeUntil) return;
    reclaimShell("minimize");
  };

  const onBlur = () => {
    if (!enabled || disposed) return;
    // Outside Guide-scoped window: yield AOT only — never reclaim FG / show /
    // sticky AOT (#309 dual-mon). ignoreMinimizeUntil is for onMinimize only;
    // do NOT early-return here — that let Steam keep FG after Guide (0.2.84).
    if (Date.now() > guideEdgeUntil) {
      const win = options.getWindow();
      if (win && !win.isDestroyed()) {
        try {
          win.setAlwaysOnTop(false);
        } catch {
          /* ignore */
        }
      }
      return;
    }
    // Guide-scoped blur (≤1.5s): Steam / Game Bar stole after Guide press.
    if (inGameGuidePath()) {
      fightOsGuideStealers();
      options.onGuideWhileEmulating?.("steal");
      return;
    }
    fightOsGuideStealers();
    holdShellFocus();
    // Residual Steam taskbar activate — brief AOT pulse only when Steam is up.
    maybeGuideScopedAotPulse();
  };

  const bindWindow = (win: BrowserWindow | null) => {
    if (attachedWin && !attachedWin.isDestroyed()) {
      attachedWin.removeListener("minimize", onMinimize);
      attachedWin.removeListener("blur", onBlur);
    }
    attachedWin = win;
    if (!win || win.isDestroyed()) return;
    win.on("minimize", onMinimize);
    win.on("blur", onBlur);
  };

  const bindInterval = setInterval(() => {
    const win = options.getWindow();
    if (win !== attachedWin) bindWindow(win);
  }, 1000);
  bindWindow(options.getWindow());

  /**
   * Renderer already toggled Guide Menu for buttons[16] / Y / View+Menu.
   * Only reclaim focus if Steam/Game Bar already stole it — never during play.
   * Focused shell: zero window Z-order + do NOT markGuideEdge (Y parity).
   * Arming blur reclaim on focused Guide killed pad after Select into
   * Settings/Friends/System (0.2.86 dogfood); Y never marked an edge.
   * Pad wake + soft FS seal live in main setShellGuideMenuHold.
   */
  const onRendererGuide = () => {
    if (!enabled || disposed) return;
    guideButtonSeen = true;
    if (inGameGuidePath()) {
      markGuideEdge();
      fightOsGuideStealers();
      options.onGuideWhileEmulating?.("chord");
      return;
    }
    const win = options.getWindow();
    if (!win || win.isDestroyed()) return;
    if (win.isMinimized() || !win.isFocused()) {
      markGuideEdge();
      reclaimShell("renderer-guide-stolen");
      return;
    }
    // Already focused: pure DOM Menu toggle — no guideEdge blur→holdShellFocus.
    // Still demote Steam Store (DWORD re-apply + minimize, no shell Z thrash).
    quietFightSteamStealers();
  };

  ipcMain.on("guide:pressed", onRendererGuide);

  /** Shell: reclaim only when focus already lost — renderer owns the toggle when focused. */
  const reclaimShellIfStolen = (reason: string) => {
    const win = options.getWindow();
    if (!win || win.isDestroyed()) {
      reclaimShell(reason);
      return;
    }
    if (win.isMinimized() || !win.isFocused()) {
      reclaimShell(reason);
    }
  };

  const onXInputChord = (kind: ChordKind) => {
    if (!enabled || disposed) return;

    const now = Date.now();
    // Collapse GUIDE + SELECT_START double-fires from one physical press.
    if (now - lastChordAt < CHORD_DEBOUNCE_MS) return;
    lastChordAt = now;

    if (kind === "GUIDE") {
      guideButtonSeen = true;
    }

    // In-game: exclusive overlay path — Guide (primary) and Start+Select
    // (fallback) never touch shell or other-monitor apps.
    if (inGameGuidePath()) {
      markGuideEdge();
      void applyOsGuideSuppressors();
      fightOsGuideStealers();
      options.onGuideWhileEmulating?.("chord");
      return;
    }

    // Shell path: reclaim only when focus already lost. Focused → renderer
    // owns Menu toggle (Y + View+Menu / SELECT_START) — zero window Z-order.
    // Do not markGuideEdge while focused: blur→holdShellFocus within 1.5s
    // killed pad after Guide→Select into submenu (Y never armed an edge).
    const win = options.getWindow();
    const focused =
      win && !win.isDestroyed() && win.isFocused() && !win.isMinimized();
    if (focused) {
      // Renderer owns Menu toggle; still fight Steam Store (no markGuideEdge).
      quietFightSteamStealers();
      return;
    }

    markGuideEdge();
    // Stolen: soft-hold FS+FG first, then stealer dismiss (NOSHOW).
    softHoldThenFightStealers();

    const holdShellAfterChord = () => {
      holdShellFocus();
      for (const ms of [40, 120, 320, 700, 1200] as const) {
        setTimeout(() => {
          if (disposed || !enabled) return;
          if (inGameGuidePath()) return;
          holdShellFocus();
        }, ms);
      }
    };

    if (kind === "SELECT_START") {
      reclaimShellIfStolen("xinput-select-start");
      holdShellAfterChord();
      return;
    }

    reclaimShellIfStolen("xinput-guide");
    holdShellAfterChord();
    setTimeout(() => {
      if (disposed || !enabled) return;
      if (inGameGuidePath()) {
        fightOsGuideStealers();
        options.onGuideWhileEmulating?.("chord");
        return;
      }
      reclaimShellIfStolen("xinput-guide-delayed");
      holdShellFocus();
    }, XINPUT_FOCUS_GRACE_MS);
  };

  const xinput = startXInputChordPoller(onXInputChord);

  // Ownership on at attach → suppress Game Bar + Steam Guide immediately.
  // Also warm the stealer dismiss worker so first in-game Guide is not cold.
  if (enabled) {
    void applyOsGuideSuppressors();
    prewarmOsGuideStealers();
  }

  return {
    setEnabled: (value: boolean) => {
      enabled = Boolean(value);
      if (enabled) {
        void applyOsGuideSuppressors();
        prewarmOsGuideStealers();
      } else {
        void restoreOsGuideSuppressors();
      }
    },
    ignoreNextMinimize: (ms = 1500) => {
      const until = Date.now() + Math.max(0, ms);
      // Extend, don't shrink, if a longer suppress is already active.
      if (until > ignoreMinimizeUntil) ignoreMinimizeUntil = until;
    },
    guideButtonSeen: () => guideButtonSeen,
    setOverlayHwndProvider: (provider) => {
      overlayHwndProvider = provider;
    },
    dispose: () => {
      disposed = true;
      clearInterval(bindInterval);
      ipcMain.removeListener("guide:pressed", onRendererGuide);
      xinput?.stop();
      bindWindow(null);
      overlayHwndProvider = null;
      void restoreOsGuideSuppressors();
    },
  };
}
