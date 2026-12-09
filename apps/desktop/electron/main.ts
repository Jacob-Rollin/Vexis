import {
  app,
  BrowserWindow,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  shell,
} from "electron";
import fs from "node:fs";
import path from "node:path";
import { setupAutoUpdater } from "./updater";
import { applyWindowsProcessNames } from "./windows-process-names";
import {
  installCoverArtProtocol,
  registerCoverArtScheme,
} from "./cover-art";
import {
  broadcastLibrary,
  rescanLibraryFolders,
  scanAndBroadcastFolders,
  stopLibraryFolderWatches,
  syncLibraryFolderWatches,
} from "./folder-watch";
import {
  addRomFiles,
  enrichCoverArt,
  enrichGameMedia,
  enrichMetadata,
  ensureLocalBannerForGame,
  loadLibrary,
  patchGameMeta,
  removeGame,
  ROM_EXTENSIONS,
  scanRomFolder,
  setCoverFromFile,
  type LibraryGameRef,
  type LocalGame,
} from "./library";
import {
  enqueueGameScrape,
  enqueueMany,
  enqueueMissingScrapes,
} from "./scraper-queue";
import {
  armEmulatorQuit,
  getActiveEmulatorSession,
  isEmulatorQuitting,
  isEmulatorRunning,
  joinNetplaySession,
  launchGame,
  listActiveStateSlotsForUi,
  listGameStateSlotsForUi,
  loadActiveStateSlot,
  quitActiveEmulator,
  saveActiveStateSlot,
  setEmulatorSessionHandler,
  type EmulatorSessionEvent,
  type JoinNetplaySessionInput,
  type LaunchNetplayOptions,
} from "./launcher";
import { GUIDE_EXIT } from "./retroarch-session";
import { setVexisUserId } from "./session-user";
import {
  clearSetupSettings,
  loadSettings,
  saveSettings,
  type DesktopSettings,
} from "./settings";
import {
  detectEmulators,
  RETROARCH_DOWNLOAD_URL,
  type DetectedEmulator,
} from "./detect-emulator";
import {
  prefetchCuratedCores,
  setCoreDownloadProgressHandler,
  type CoreDownloadProgress,
} from "./core-download";
import {
  installStoreGame,
  setStoreInstallProgressHandler,
  type StoreCatalogEntry,
  type StoreInstallProgress,
} from "./store-install";
import {
  clearRaCredentials,
  getRaCredentialStatus,
  linkRaCredentials,
  tryImportCheevosFromRetroArch,
} from "./ra-credentials";
import { attachGuideOwnership } from "./guide-ownership";
import { passControllerToPeer } from "./pass-controller";
import {
  createGameOverlayController,
  type GameOverlayController,
  type GameOverlayState,
} from "./game-overlay";
import {
  forwardOverlayMedalToast,
  showOsMedalNotification,
  type OverlayMedalToastPayload,
} from "./medal-notify";
import {
  focusProcessWindows,
  forceForegroundWindow,
  getProcessWindowBounds,
  hwndFromNativeHandle,
} from "./overlay-focus";
import {
  evaluateMidPlayRaHarvestGate,
  noteMidPlayPadActivity,
} from "./mid-play-ra-harvest-gate";
import {
  pauseRetroArchForOverlay,
  resetOverlayPauseState,
  resumeRetroArchAfterOverlay,
} from "./retroarch-network-cmd";
import {
  applyOsGuideSuppressors,
  dismissOsGuideStealersBurst,
  dismissOsGuideStealersOnce,
  dismissSteamBigPictureWindows,
  prewarmOsGuideStealers,
  stopOsGuideStealersWorker,
} from "./game-bar-suppress";
import { rectsEqual } from "./display-match";

/** Settle pad after Resume A-press before focusing RetroArch HWND. */
const RESUME_FOCUS_DELAY_MS = 220;

/**
 * Shell Guide Menu hold — AOT stays on for the whole flyout so Game Bar /
 * Steam cannot paint the taskbar mid-open. Cleared only on close (soft-hold
 * first). Never used while RetroArch is running (overlay owns that path).
 */
let shellGuideMenuAotHeld = false;

/** Tell the shell Guide overlay is up/down so mid-play RA harvest can pause. */
function broadcastInGameGuideVisibility(open: boolean): void {
  for (const win of BrowserWindow.getAllWindows()) {
    try {
      if (win.isDestroyed()) continue;
      win.webContents.send("shell:in-game-guide", { open: Boolean(open) });
    } catch {
      /* ignore */
    }
  }
}

/** Cached RetroArch HWND/bounds — avoids ~1s PowerShell wait on first Guide. */
type CachedRaWindow = {
  pid: number;
  hwnd: string;
  bounds: { x: number; y: number; width: number; height: number };
};
let cachedRaWindow: CachedRaWindow | null = null;

async function refreshRaWindowCache(
  pid?: number | null,
): Promise<CachedRaWindow | null> {
  const sessionPid = pid ?? getActiveEmulatorSession()?.pid ?? null;
  if (!sessionPid) {
    cachedRaWindow = null;
    return null;
  }
  const info = await getProcessWindowBounds(sessionPid);
  if (!info) return cachedRaWindow;
  cachedRaWindow = {
    pid: sessionPid,
    hwnd: info.hwnd,
    bounds: info.bounds,
  };
  return cachedRaWindow;
}

function clearRaWindowCache(): void {
  cachedRaWindow = null;
}

function prewarmGuideOverlay(): void {
  const bounds = cachedRaWindow?.bounds ?? null;
  gameOverlay?.prewarm({ gameWindowBounds: bounds });
}

/**
 * Brand userData as `%APPDATA%\<productName>` (Windows) / equivalent appData path.
 * Scoped package.json `name` (`@retro-gaming/desktop`) otherwise lands chips,
 * Chromium session, library JSON, and cores under `%APPDATA%\@retro-gaming`.
 * Must run before any `app.getPath("userData")` and before ready.
 * Does not migrate the old folder — wipe `@retro-gaming` for a clean Convex start.
 * productName already set in electron-builder.yml; setName + setPath force Windows.
 */
app.setName("Vexis"); // pragma: allowlist secret
{
  const brandUserData = path.join(app.getPath("appData"), app.getName());
  if (path.resolve(app.getPath("userData")) !== path.resolve(brandUserData)) {
    app.setPath("userData", brandUserData);
  }
}
// Cosmetic Task Manager titles — browser process.title only until ready/lock.
// Full GPU/Renderer/Utility apply runs after single-instance lock in whenReady.
applyWindowsProcessNames();

// Custom cover protocol must be registered before ready.
registerCoverArtScheme();

const isDev = !app.isPackaged;
let mainWindow: BrowserWindow | null = null;
let guideShortcutRegistered = false;
let guideOwnership: ReturnType<typeof attachGuideOwnership> | null = null;
let gameOverlay: GameOverlayController | null = null;
/** Last play session meta for the in-game Guide overlay (from renderer). */
let overlaySession: GameOverlayState | null = null;
/** Queued deep-link session ids until the renderer is ready. */
let pendingJoinSessionIds: string[] = [];

const PROTOCOL = "vexis";

function parseJoinSessionId(rawUrl: string): string | null {
  try {
    const trimmed = rawUrl.trim();
    if (!trimmed) return null;
    // vexis://join/<id> or vexis://join?session=<id>
    const normalized = trimmed.replace(/^vexis:\/*/i, "vexis://");
    const url = new URL(normalized);
    if (url.hostname === "join" || url.pathname.startsWith("//join")) {
      const fromPath =
        url.hostname === "join"
          ? url.pathname.replace(/^\//, "").split("/")[0]
          : url.pathname.replace(/^\/\/join\/?/, "").split("/")[0];
      if (fromPath) return fromPath;
    }
    const pathParts = url.pathname.replace(/^\//, "").split("/").filter(Boolean);
    if (pathParts[0] === "join" && pathParts[1]) return pathParts[1];
    const q = url.searchParams.get("session") || url.searchParams.get("id");
    if (q) return q;
    // Fallback: vexis://join/SESSION
    const m = trimmed.match(/vexis:\/+join\/([A-Za-z0-9_-]+)/i);
    return m?.[1] ?? null;
  } catch {
    const m = rawUrl.match(/vexis:\/+join\/([A-Za-z0-9_-]+)/i);
    return m?.[1] ?? null;
  }
}

function emitJoinSession(sessionId: string): void {
  if (!sessionId) return;
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("shell:join-session", { sessionId });
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  } else {
    pendingJoinSessionIds.push(sessionId);
  }
}

function flushPendingJoins(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const ids = pendingJoinSessionIds.splice(0, pendingJoinSessionIds.length);
  for (const sessionId of ids) {
    mainWindow.webContents.send("shell:join-session", { sessionId });
  }
}

function collectProtocolUrls(argv: string[]): string[] {
  return argv.filter((a) => /^vexis:/i.test(a));
}

// Single instance so second launches forward vexis:// deep links.
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", (_event, argv) => {
    for (const url of collectProtocolUrls(argv)) {
      const id = parseJoinSessionId(url);
      if (id) emitJoinSession(id);
    }
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

if (process.defaultApp) {
  if (process.argv.length >= 2) {
    app.setAsDefaultProtocolClient(PROTOCOL, process.execPath, [
      path.resolve(process.argv[1]!),
    ]);
  }
} else {
  app.setAsDefaultProtocolClient(PROTOCOL);
}

// macOS open-url
app.on("open-url", (event, url) => {
  event.preventDefault();
  const id = parseJoinSessionId(url);
  if (id) emitJoinSession(id);
});

/**
 * Locked brand mark from vexis-sheet.png (build/icon.png) for window/taskbar.
 * Packaged builds prefer extraResources (outside asar) so Windows can load it.
 */
function resolveAppIcon(): string {
  // Prefer ICO on Windows (taskbar / alt-tab); PNG everywhere else / fallback.
  const packagedIco = app.isPackaged
    ? path.join(process.resourcesPath, "icon.ico")
    : null;
  const packagedPng = app.isPackaged
    ? path.join(process.resourcesPath, "icon.png")
    : null;
  const candidates = [
    process.platform === "win32" ? packagedIco : null,
    packagedPng,
    process.platform === "win32"
      ? path.join(__dirname, "../build/icon.ico")
      : null,
    path.join(__dirname, "../build/icon.png"),
    path.join(__dirname, "../build/icon-512.png"),
    path.join(__dirname, "../build/vexis-1-purple.png"),
  ].filter(Boolean) as string[];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return candidates[candidates.length - 1]!;
}

function loadAppIcon() {
  const iconPath = resolveAppIcon();
  try {
    const img = nativeImage.createFromPath(iconPath);
    return img.isEmpty() ? undefined : img;
  } catch {
    return undefined;
  }
}

function applyZoom(win: BrowserWindow, zoom: number) {
  win.webContents.setZoomFactor(zoom);
}

function setFullscreen(win: BrowserWindow, value: boolean) {
  // Prefer native fullscreen (not maximize). On Windows, setFullScreen after
  // the window is visible is reliable; constructor `fullscreen` alone can race.
  win.setFullScreen(value);
  win.setMenuBarVisibility(!value);
  if (value) {
    win.setAutoHideMenuBar(true);
    try {
      // Keep OS chrome suppressed while living-room FS is the policy.
      win.setMenuBarVisibility(false);
    } catch {
      /* ignore */
    }
  }
}

/**
 * Apply fullscreen-on-launch robustly.
 * Root cause of v0.1.0 miss: setFullScreen(true) ran in ready-to-show *before*
 * show(). On Windows Electron 34, that often no-ops; the window stays windowed.
 */
function applyFullscreenOnLaunch(win: BrowserWindow, want: boolean) {
  if (!want) return;
  const apply = () => {
    if (win.isDestroyed()) return;
    if (!win.isFullScreen()) {
      setFullscreen(win, true);
    }
  };
  apply();
  // Second pass after the first paint / compositor settle.
  setTimeout(apply, 50);
  setTimeout(apply, 250);
}

/** Last shell blur — gates taskbar re-activate recover (not Guide soft-hold). */
let shellBlurredAt = 0;
/** Accidental leave-full-screen (Guide / taskbar) — widen recover window. */
let shellLeftFullscreenAt = 0;
/** F11 / Settings intentional toggle — short grace for leave-full-screen. */
let intentionalFsToggleAt = 0;
/**
 * Sticky living-room FS hold. Guide Select / taskbar focus can exit Electron
 * fullscreen repeatedly; while armed, leave-full-screen immediately re-enters.
 */
let livingRoomFsHoldUntil = 0;
/**
 * User chose windowed (F11 or Settings Exit fullscreen). Sticky hold / poke /
 * leave-fs reclaim must stay off until they re-enter — otherwise F11 "tries to
 * stay full screen" via burst timers after the 600ms intentional grace.
 */
let livingRoomFsUserWindowed = false;
/** Brief window for intentional FS off→on paint kick (ignore leave handler). */
let fsPaintKickUntil = 0;
let lastShellRecoverAt = 0;
let shellPaintRecoverInFlight = false;
/** Coalesced sticky-FS burst timers — never stack bursts on every focus retry. */
let livingRoomFsBurstTimers: ReturnType<typeof setTimeout>[] = [];
let livingRoomFsBurstArmedUntil = 0;

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function wantLivingRoomFullscreen(): boolean {
  if (livingRoomFsUserWindowed) return false;
  return loadSettings().fullscreenOnLaunch !== false;
}

function armLivingRoomFsHold(ms = 5_000): void {
  livingRoomFsHoldUntil = Math.max(livingRoomFsHoldUntil, Date.now() + ms);
}

function clearLivingRoomFsBurst(): void {
  for (const t of livingRoomFsBurstTimers) clearTimeout(t);
  livingRoomFsBurstTimers = [];
}

/**
 * Drop sticky living-room FS hold + poke burst (F11 windowed, or Play so the
 * shell stops fighting RetroArch for the display).
 */
function releaseLivingRoomFsHold(): void {
  livingRoomFsHoldUntil = 0;
  livingRoomFsBurstArmedUntil = 0;
  clearLivingRoomFsBurst();
}

/**
 * F11 / Settings fullscreen toggle. Exiting clears sticky hold + poke burst so
 * living-room reclaim cannot fight the user back into exclusive FS.
 */
function applyIntentionalFullscreenToggle(
  win: BrowserWindow,
  entering: boolean,
): void {
  if (win.isDestroyed()) return;
  intentionalFsToggleAt = Date.now();
  if (entering) {
    livingRoomFsUserWindowed = false;
    setFullscreen(win, true);
    armLivingRoomFsHold(6_000);
    return;
  }
  livingRoomFsUserWindowed = true;
  releaseLivingRoomFsHold();
  setFullscreen(win, false);
}

/**
 * Soft FS assert — only enter when not already fullscreen.
 * Used on pad focus retries so we do not thrash setFullScreen / taskbar.
 */
function ensureLivingRoomFullscreen(win: BrowserWindow): void {
  if (win.isDestroyed()) return;
  if (!wantLivingRoomFullscreen()) return;
  if (win.isFullScreen()) return;
  setFullscreen(win, true);
}

/**
 * Force exclusive FS even when Electron already reports isFullScreen().
 * On Windows, borderless/work-area FS can leave the taskbar visible while
 * isFullScreen() stays true — a silent no-op leave. Poke setFullScreen(true)
 * again (pre-#293 / 0.2.76 behavior) without stacking claimShell bursts.
 */
function pokeLivingRoomFullscreen(win: BrowserWindow): void {
  if (win.isDestroyed()) return;
  if (!wantLivingRoomFullscreen()) return;
  try {
    win.setFullScreen(true);
    win.setMenuBarVisibility(false);
    win.setAutoHideMenuBar(true);
  } catch {
    /* ignore */
  }
}

/**
 * Re-assert exclusive fullscreen and arm a sticky hold burst (coalesced).
 * Jacob: F11 restores UI but taskbar keeps returning — single setFullScreen
 * is not enough after Guide/taskbar focus loss. Must NOT be called on every
 * claimShellFocusForPad retry (that lagged menus + dropped pad).
 *
 * #293 coalesce regression: ensure-only skipped the Windows poke when
 * isFullScreen() was already true, so boot/Guide could keep the taskbar.
 * Restore the poke + coalesced burst; keep soft ensure on pad retries.
 */
function reassertLivingRoomFullscreen(win: BrowserWindow): void {
  if (win.isDestroyed()) return;
  if (!wantLivingRoomFullscreen()) return;
  armLivingRoomFsHold(5_000);
  if (!win.isFullScreen()) {
    setFullscreen(win, true);
  } else {
    pokeLivingRoomFullscreen(win);
  }

  // One coalesced burst at a time — restacking 7×N timers per focus storm
  // was the 0.2.76 lag / slow-A / controller-drop regression.
  const now = Date.now();
  if (now < livingRoomFsBurstArmedUntil) return;
  livingRoomFsBurstArmedUntil = now + 4_800;
  clearLivingRoomFsBurst();
  const holdBurstMs = [40, 120, 280, 600, 1200, 2400, 4500] as const; // pragma: allowlist secret
  for (const ms of holdBurstMs) {
    livingRoomFsBurstTimers.push(
      setTimeout(() => {
        if (win.isDestroyed()) return;
        // Never poke the shell while RetroArch owns the display — quit→Play
        // within the 4.5s burst was stealing focus from N64/PS1 (black RA,
        // Guide overlay still worked; SNES often painted before the storm).
        if (isEmulatorRunning() && !isEmulatorQuitting()) return;
        // Honor F11 / Settings windowed for the whole burst (not just 600ms).
        if (livingRoomFsUserWindowed) return;
        if (Date.now() - intentionalFsToggleAt < 600) return;
        if (!wantLivingRoomFullscreen()) return;
        if (!win.isFullScreen()) {
          setFullscreen(win, true);
        } else {
          // Keep exclusive mode alive after Guide/taskbar flaps.
          pokeLivingRoomFullscreen(win);
        }
      }, ms),
    );
  }
}

/**
 * Probe renderer main-thread responsiveness.
 * Busy-cursor white frames mean executeJavaScript never settles — not CSS.
 */
async function probeShellRendererAlive(
  win: BrowserWindow,
  timeoutMs = 800,
): Promise<boolean> {
  if (win.isDestroyed() || win.webContents.isDestroyed()) return false;
  try {
    await Promise.race([
      win.webContents.executeJavaScript("1", true),
      sleepMs(timeoutMs).then(() => {
        throw new Error("renderer-probe-timeout");
      }),
    ]);
    return true;
  } catch {
    return false;
  }
}

/**
 * Soft compositor kick — only helps when the renderer is still responsive.
 */
function kickShellCompositor(win: BrowserWindow): void {
  try {
    if (win.isDestroyed() || win.webContents.isDestroyed()) return;
    void win.webContents.executeJavaScript(
      `(() => {
        const root = document.documentElement;
        root.style.transform = "translateZ(0)";
        void root.offsetHeight;
        requestAnimationFrame(() => {
          root.style.transform = "";
        });
      })()`,
      true,
    );
  } catch {
    /* ignore */
  }
}

/**
 * F11-style fullscreen off→on kick. Jacob: after white/busy-cursor frames, F11
 * restores the UI — hide/show is weaker and can leave windowed chrome stuck.
 */
async function blinkShellForGpuCompositor(win: BrowserWindow): Promise<void> {
  if (win.isDestroyed()) return;
  if (!wantLivingRoomFullscreen()) {
    kickShellCompositor(win);
    claimShellFocusForPad("boot");
    return;
  }
  fsPaintKickUntil = Date.now() + 400;
  armLivingRoomFsHold(6_000);
  try {
    setFullscreen(win, false);
  } catch {
    /* ignore */
  }
  await sleepMs(60);
  if (win.isDestroyed()) return;
  try {
    win.show();
    setFullscreen(win, true);
  } catch {
    /* ignore */
  }
  reassertLivingRoomFullscreen(win);
  claimShellFocusForPad("boot");
}

function reloadShellContents(win: BrowserWindow): void {
  if (win.isDestroyed() || win.webContents.isDestroyed()) return;
  win.webContents.once("did-finish-load", () => {
    if (win.isDestroyed()) return;
    reassertLivingRoomFullscreen(win);
    claimShellFocusForPad("boot");
  });
  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    void win.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else if (isDev) {
    void win.loadURL("http://localhost:5173");
  } else {
    void win.loadFile(path.join(__dirname, "../dist/index.html"));
  }
}

/**
 * Hard recovery when the renderer is frozen (busy cursor on white).
 * Reload keeps disk session; in-memory shell state resets — better than stuck.
 */
function hardReloadShellRenderer(win: BrowserWindow): void {
  if (win.isDestroyed() || win.webContents.isDestroyed()) return;
  try {
    reloadShellContents(win);
  } catch {
    try {
      win.webContents.forcefullyCrashRenderer();
    } catch {
      /* ignore */
    }
  }
}

/**
 * Recover shell paint + pad focus after taskbar minimize/unminimize, Guide
 * Select focus-loss, or accidental leave-fullscreen.
 * Treats busy-cursor white frames as hung renderer / GPU — not blank CSS.
 * Never opens Guide. Focus path stays soft — heavy blink/reload only when
 * restore / leave-fs / guide-close / unresponsive evidence exists.
 */
function recoverShellAfterTaskbarActivate(
  reason: "restore" | "focus" | "leave-fs" | "guide-close",
): void {
  const win = mainWindow;
  if (!win || win.isDestroyed()) return;
  if (isEmulatorRunning() && !isEmulatorQuitting()) return;
  if (win.isMinimized()) return;

  const now = Date.now();
  if (reason === "focus") {
    const recentBlur = now - shellBlurredAt <= 8_000;
    const recentLeaveFs = now - shellLeftFullscreenAt <= 12_000;
    if (!recentBlur && !recentLeaveFs) return;
    // Soft path only: keep FS + FG without executeJavaScript / blink storms.
    // Heavy recover on every focus was lagging A presses and dropping pad.
    if (now - lastShellRecoverAt < 350) return;
    lastShellRecoverAt = now;
    try {
      win.show();
    } catch {
      /* ignore */
    }
    ensureLivingRoomFullscreen(win);
    forceForegroundWindow(win, {
      alwaysOnTop: false,
      restoreIfMinimized: false,
    });
    try {
      if (!win.webContents.isDestroyed()) win.webContents.focus();
    } catch {
      /* ignore */
    }
    return;
  }
  if (now - lastShellRecoverAt < 350) return;
  lastShellRecoverAt = now;
  if (shellPaintRecoverInFlight) return;
  shellPaintRecoverInFlight = true;

  void (async () => {
    try {
      try {
        win.show();
      } catch {
        /* ignore */
      }
      reassertLivingRoomFullscreen(win);
      claimShellFocusForPad(
        reason === "guide-close" || reason === "leave-fs" ? "guide" : "boot",
      );
      kickShellCompositor(win);

      // Responsive → done. Hung (busy cursor) → blink GPU, then hard reload.
      if (await probeShellRendererAlive(win, 700)) return;

      await blinkShellForGpuCompositor(win);
      await sleepMs(120);
      if (win.isDestroyed()) return;
      if (await probeShellRendererAlive(win, 900)) return;

      hardReloadShellRenderer(win);
    } finally {
      shellPaintRecoverInFlight = false;
    }
  })();
}

/**
 * Soft OS + webContents focus so Chromium Gamepad works without a mouse click.
 * Used on cold launch (fullscreen settle steals focus) and boot → Who's Playing.
 * No always-on-top — AOT clear flashed the taskbar and left pad dead (#180).
 */
function claimShellFocusForPad(
  reason: "launch" | "boot" | "guide" = "guide",
): void {
  const win = mainWindow;
  if (!win || win.isDestroyed()) return;

  const wantFullscreen = loadSettings().fullscreenOnLaunch !== false;
  let focusRestoredSent = false;

  const assertForeground = () => {
    if (win.isDestroyed()) return;
    if (win.isMinimized()) {
      try {
        win.restore();
      } catch {
        /* ignore */
      }
    }
    try {
      win.show();
    } catch {
      /* ignore */
    }
    // Soft FS only when missing — never sticky-burst here (pre-Discord feel).
    if (wantFullscreen) {
      ensureLivingRoomFullscreen(win);
    }
    forceForegroundWindow(win, {
      alwaysOnTop: false,
      restoreIfMinimized: false,
    });
    try {
      if (!win.webContents.isDestroyed()) {
        win.webContents.focus();
        // One wake event — retry storms were re-dispatching Gamepad harvest.
        if (!focusRestoredSent) {
          focusRestoredSent = true;
          win.webContents.send("shell:focus-restored", { reason });
        }
      }
    } catch {
      /* ignore */
    }
  };

  assertForeground();
  // Launch / boot: short settle after fullscreen. Guide: Game Bar paints late.
  const retries =
    reason === "guide"
      ? ([40, 120, 280, 600, 1100] as const)
      : ([50, 180, 400] as const);
  for (const ms of retries) {
    setTimeout(assertForeground, ms);
  }
}

/**
 * Soft shell reclaim for Guide-from-Home / Menu flyout.
 * Win32 SetForeground + webContents focus, no always-on-top thrash — AOT
 * clear was flashing the Windows taskbar and leaving Chromium Gamepad dead
 * until a mouse click (#180 follow-up). Keeps exclusive fullscreen.
 */
function restoreVexisShellSoft(): void { // pragma: allowlist secret
  claimShellFocusForPad("guide");
}

/**
 * Hard reclaim after RetroArch exits — always-on-top burst vs Steam BPM.
 * Do NOT use for shell Guide (taskbar flash / dead pad).
 */
function restoreVexisShell(): void {
  const win = mainWindow;
  if (!win || win.isDestroyed()) return;

  const assertForeground = () => {
    if (win.isDestroyed()) return;
    // Quit→Play race: user already launched again — do not steal RA's display.
    if (isEmulatorRunning() && !isEmulatorQuitting()) return;
    // Reject minimize-to-Steam when possible (BPM often minimizes the prior app).
    if (win.isMinimized()) {
      try {
        win.restore();
      } catch {
        /* ignore */
      }
    }
    win.show();
    try {
      win.moveTop();
    } catch {
      /* ignore */
    }
    win.focus();
    try {
      if (!win.webContents.isDestroyed()) win.webContents.focus();
    } catch {
      /* ignore */
    }
    // Re-assert exclusive fullscreen so OS Guide / Game Bar cannot leave a
    // taskbar flash after reclaim (Guide-from-Home pad dies without focus).
    // Poke even when isFullScreen() — Windows can show the taskbar anyway.
    if (wantLivingRoomFullscreen()) {
      if (!win.isFullScreen()) {
        applyFullscreenOnLaunch(win, true);
      } else {
        pokeLivingRoomFullscreen(win);
      }
    }
  };

  assertForeground();
  try {
    win.setAlwaysOnTop(true, "screen-saver");
    setTimeout(() => {
      if (win.isDestroyed()) return;
      // Play may have started during the AOT window — never clear into a steal.
      if (isEmulatorRunning() && !isEmulatorQuitting()) {
        try {
          win.setAlwaysOnTop(false);
        } catch {
          /* ignore */
        }
        return;
      }
      win.setAlwaysOnTop(false);
      // Clearing always-on-top can briefly yield OS chrome — reclaim immediately.
      assertForeground();
    }, 900);
  } catch {
    // Some hosts reject always-on-top levels — focus/show still help.
  }

  // Steam / Game Bar can steal focus a beat after the first restore.
  for (const ms of [80, 220, 500, 900, 1400] as const) {
    setTimeout(assertForeground, ms);
  }
}

function shellMainHwnd(): string | null {
  if (!mainWindow || mainWindow.isDestroyed()) return null;
  try {
    return hwndFromNativeHandle(mainWindow.getNativeWindowHandle());
  } catch {
    return null;
  }
}

/**
 * Soft-hold FS+FG first, then dismiss Steam/Game Bar with NOSHOW.
 * Order matters: CloseGameBar before soft-hold paints the taskbar.
 */
function softHoldThenDismissShellStealers(): void {
  void applyOsGuideSuppressors();
  guideOwnership?.ignoreNextMinimize(2_000);
  restoreVexisShellSoft(); // pragma: allowlist secret
  const hwnd = shellMainHwnd();
  dismissSteamBigPictureWindows({ refocusHwnd: hwnd });
  dismissOsGuideStealersBurst({
    overlayHwnd: shellMainHwnd,
    noShow: true,
  });
  restoreVexisShellSoft(); // pragma: allowlist secret
}

/**
 * While the left Guide Menu flyout is open, keep exclusive FS foreground with
 * a sticky always-on-top hold (clear only on close — mid-open AOT clear was
 * the #180 taskbar flash). setIgnoreMouseEvents(false) so pad/mouse stay live.
 */
function setShellGuideMenuHold(open: boolean): void {
  if (isEmulatorRunning() && !isEmulatorQuitting()) return;
  const win = mainWindow;
  if (!win || win.isDestroyed()) return;

  void applyOsGuideSuppressors();
  guideOwnership?.ignoreNextMinimize(open ? 2_500 : 2_000);

  if (open) {
    // #295 poked Guide *close* only. Open / Select still soft-ensure'd while
    // Windows reported isFullScreen() with the taskbar visible — Jacob 0.2.78
    // Guide → Settings still showed chrome under the shell.
    softHoldThenDismissShellStealers();
    reassertLivingRoomFullscreen(win);
    try {
      win.setIgnoreMouseEvents(false);
      win.setFocusable(true);
      win.setAlwaysOnTop(true, "screen-saver");
      shellGuideMenuAotHeld = true;
    } catch {
      /* best-effort */
    }
    pokeLivingRoomFullscreen(win);
    restoreVexisShellSoft(); // pragma: allowlist secret
    for (const ms of [80, 240, 700] as const) {
      setTimeout(() => {
        if (!mainWindow || mainWindow.isDestroyed()) return;
        if (isEmulatorRunning() && !isEmulatorQuitting()) return;
        if (livingRoomFsUserWindowed) return;
        pokeLivingRoomFullscreen(mainWindow);
        forceForegroundWindow(mainWindow, {
          alwaysOnTop: false,
          restoreIfMinimized: false,
        });
      }, ms);
    }
    return;
  }

  // Close (Y Guide → Select): soft-hold BEFORE clearing AOT. AOT clear is the
  // #180 taskbar flash. One sticky FS arm + soft FG — not N× claimShell storms.
  restoreVexisShellSoft(); // pragma: allowlist secret
  reassertLivingRoomFullscreen(win);
  if (shellGuideMenuAotHeld) {
    try {
      win.setAlwaysOnTop(false);
    } catch {
      /* ignore */
    }
    shellGuideMenuAotHeld = false;
  }
  softHoldThenDismissShellStealers();
  shellLeftFullscreenAt = Date.now();
  for (const ms of [60, 280, 900] as const) {
    setTimeout(() => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      if (isEmulatorRunning() && !isEmulatorQuitting()) return;
      // Poke exclusive FS — ensure-only left taskbar after Guide Select (#293).
      pokeLivingRoomFullscreen(mainWindow);
      forceForegroundWindow(mainWindow, {
        alwaysOnTop: false,
        restoreIfMinimized: false,
      });
    }, ms);
  }
  setTimeout(() => {
    recoverShellAfterTaskbarActivate("guide-close");
  }, 120);
}

/**
 * Shell Guide reclaim: soft OS focus + ensure the left Guide Menu flyout.
 * Renderer maps `open-guide` → GuideMenuFlyout (not SystemPowerMenu).
 */
function requestOpenGuide(): void {
  softHoldThenDismissShellStealers();
  if (mainWindow && !mainWindow.isDestroyed() && wantLivingRoomFullscreen()) {
    reassertLivingRoomFullscreen(mainWindow);
  }
  mainWindow?.webContents.send("emulator:session", { type: "open-guide" });
}

function currentOverlayState(): GameOverlayState {
  const active = getActiveEmulatorSession();
  const canSaveLoad = Boolean(active?.savestateDirectory);
  const base =
    overlaySession ?? {
      gameTitle: active?.title || "Now playing",
      netplay: Boolean(active?.netplay),
      canInvite: false,
      sessionId: null,
      partyHint: null,
    };
  return { ...base, canSaveLoad };
}

/**
 * Collapse duplicate Guide / Start+Select edges from Chromium Gamepad (overlay)
 * + XInput (main) so dismiss cannot bounce-reopen the overlay.
 */
const GUIDE_TOGGLE_DEBOUNCE_MS = 400;
let lastGuideToggleAt = 0;
/** Serialize open so pause cannot outrun a failed/slow show (fail-closed). */
let guideOpenInFlight = false;

/**
 * Steam-style Guide overlay over borderless RA.
 * MUST NOT focus the Vexis shell or other apps — that leaked Guide / Start+Select
 * into LB/RB tab changes and OS/browser focus steals (often on another monitor).
 * Places the overlay on RetroArch's display.
 *
 * - `toggle` (default): intentional Guide / Start+Select / Ctrl+Shift+G
 * - `ensure`: Game Bar / BPM stole focus — keep overlay open + re-focus pad
 */
function overlayHwndForStealers(): string | null {
  return gameOverlay?.getHwnd() ?? null;
}

function fightGuideStealers(): void {
  // Live provider so later burst ticks still refocus after prewarm/show.
  // Coalesced inside dismissOsGuideStealersBurst — safe to call from XInput
  // + open + onShown without forking overlapping PowerShell storms.
  dismissOsGuideStealersBurst({
    overlayHwnd: () => overlayHwndForStealers(),
  });
}

/** While overlay is up, keep Steam/Game Bar suppressed past the timed burst. */
let stealerWatchdog: ReturnType<typeof setInterval> | null = null;

/** Slow watchdog — 280ms EnumWindows PowerShell spun N64 into lag/freeze. */
const STEALER_WATCHDOG_MS = 1400;

function stopStealerWatchdog(): void {
  if (stealerWatchdog) {
    clearInterval(stealerWatchdog);
    stealerWatchdog = null;
  }
}

function startStealerWatchdog(): void {
  stopStealerWatchdog();
  stealerWatchdog = setInterval(() => {
    if (!gameOverlay?.isVisible() || !isEmulatorRunning()) {
      stopStealerWatchdog();
      return;
    }
    // Single pass only — never schedule a full burst from the interval.
    dismissOsGuideStealersOnce({
      overlayHwnd: () => overlayHwndForStealers(),
    });
  }, STEALER_WATCHDOG_MS);
}

/**
 * Fail closed: if we claimed overlay pause but the Guide UI is not up,
 * unpause and return pad focus to RetroArch.
 */
async function failClosedGuideOpen(): Promise<void> {
  stopStealerWatchdog();
  try {
    gameOverlay?.hide();
  } catch {
    /* ignore */
  }
  // Close/Quit in flight — never unpause/focus RA (revives the session).
  if (isEmulatorQuitting() || !isEmulatorRunning()) {
    resetOverlayPauseState();
    return;
  }
  await resumeRetroArchAfterOverlay();
  const pid = getActiveEmulatorSession()?.pid;
  if (pid) focusProcessWindows(pid);
}

/**
 * Atomic Guide edge: overlay must show if we pause. Show first (cached
 * bounds) so the user never sees a frozen core with no UI, then pause.
 * Steal/ensure while visible is a light reassert — no PS storm restart.
 */
function openInGameGuide(mode: "toggle" | "ensure" = "toggle"): void {
  void openInGameGuideAsync(mode);
}

async function openInGameGuideAsync(
  mode: "toggle" | "ensure",
): Promise<void> {
  // First Close races Guide-steal reopen while kill is in flight — bail.
  if (isEmulatorQuitting()) return;

  if (!isEmulatorRunning()) {
    requestOpenGuide();
    return;
  }

  // Suppress shell minimize reclaim while we steal focus for the overlay only.
  guideOwnership?.ignoreNextMinimize(4_000);

  // Explicit hide on intentional close — never touch the shell.
  if (mode === "toggle") {
    const now = Date.now();
    if (now - lastGuideToggleAt < GUIDE_TOGGLE_DEBOUNCE_MS) return;
    lastGuideToggleAt = now;
    if (gameOverlay?.isVisible()) {
      stopStealerWatchdog();
      gameOverlay.hide();
      return;
    }
  }

  // Already open after a steal — light reassert only. Must NOT wipe nested
  // Save/Load/Friends (game-overlay sync path) or restart focus/PS storms.
  if (mode === "ensure" && gameOverlay?.isVisible()) {
    gameOverlay.show(currentOverlayState(), {
      gameWindowBounds: cachedRaWindow?.bounds ?? null,
      focusMode: "light",
    });
    dismissSteamBigPictureWindows({
      refocusHwnd: overlayHwndForStealers(),
    });
    if (!stealerWatchdog) startStealerWatchdog();
    return;
  }

  if (guideOpenInFlight) return;
  guideOpenInFlight = true;
  try {
    // Suppress Steam/Game Bar before show — every ms Steam paints is a flash.
    fightGuideStealers();

    const state = currentOverlayState();
    const showOpts = {
      gameWindowBounds: cachedRaWindow?.bounds ?? null,
      focusMode: "full" as const,
    };

    // SHOW FIRST — never await NCI pause before UI (pause-without-overlay).
    let ok = gameOverlay?.show(state, showOpts) ?? false;
    if (!ok) {
      ok = gameOverlay?.show(state, showOpts) ?? false;
    }
    const shown = ok && (gameOverlay?.isVisible() ?? false);
    if (!shown) {
      await failClosedGuideOpen();
      return;
    }

    startStealerWatchdog();
    // One coalesced re-arm now that overlay HWND exists for refocus.
    fightGuideStealers();

    await pauseRetroArchForOverlay();

    // Pause raced Close/Quit or a dismiss — never leave RA paused / re-show.
    if (isEmulatorQuitting() || !gameOverlay?.isVisible()) {
      await failClosedGuideOpen();
      return;
    }

    // Refine display placement async if cache was stale/missing.
    const priorBounds = cachedRaWindow?.bounds ?? null;
    const info = await refreshRaWindowCache();
    if (isEmulatorQuitting() || !gameOverlay?.isVisible() || !info?.bounds) {
      return;
    }
    if (rectsEqual(priorBounds, info.bounds)) return;
    gameOverlay.show(currentOverlayState(), {
      gameWindowBounds: info.bounds,
      focusMode: "none",
    });
  } finally {
    guideOpenInFlight = false;
  }
}

/** Hide overlay, unpause RA, focus game — never the shell. */
function resumeInGameGuide(): void {
  guideOwnership?.ignoreNextMinimize(3_000);
  stopStealerWatchdog();
  gameOverlay?.hide();
}

function registerGuideShortcut(): void {
  if (guideShortcutRegistered) return;
  const ok = globalShortcut.register(GUIDE_EXIT.electronAccelerator, () => {
    if (isEmulatorQuitting()) return;
    if (isEmulatorRunning()) {
      // Overlay over borderless RA — do not quit the session.
      openInGameGuide();
      return;
    }
    requestOpenGuide();
  });
  guideShortcutRegistered = ok;
}

function unregisterGuideShortcut(): void {
  if (!guideShortcutRegistered) return;
  globalShortcut.unregister(GUIDE_EXIT.electronAccelerator);
  guideShortcutRegistered = false;
}

function onEmulatorSessionEvent(event: EmulatorSessionEvent): void {
  if (event.type === "started") {
    // Play owns the display — cancel living-room poke/AOT storms from a prior
    // Guide close or Close-game reclaim so N64/PS1 can finish video init.
    releaseLivingRoomFsHold();
    if (mainWindow && !mainWindow.isDestroyed() && shellGuideMenuAotHeld) {
      try {
        mainWindow.setAlwaysOnTop(false);
      } catch {
        /* ignore */
      }
      shellGuideMenuAotHeld = false;
    }
    mainWindow?.webContents.send("emulator:session", event);
    // Boot activity so mid-play harvest can run before the first PAD edge.
    noteMidPlayPadActivity();
    // Warm stealer PS immediately so first Guide does not pay Add-Type cost.
    prewarmOsGuideStealers();
    // Pre-warm overlay HWND + cache RA bounds before first Guide (P0-5).
    void (async () => {
      // RA window can take a beat after process start to map the HWND.
      await new Promise((r) => setTimeout(r, 400));
      if (!isEmulatorRunning()) return;
      // Soft FG for RA — do not poke shell FS here.
      focusProcessWindows(event.pid);
      await refreshRaWindowCache(event.pid);
      prewarmGuideOverlay();
      // Practice dismiss once HWND exists — keeps worker hot + caches EnumWindows.
      dismissOsGuideStealersOnce({
        overlayHwnd: () => overlayHwndForStealers(),
      });
      // Second pass once borderless fullscreen settles.
      await new Promise((r) => setTimeout(r, 1200));
      if (!isEmulatorRunning()) return;
      focusProcessWindows(event.pid);
      await refreshRaWindowCache(event.pid);
      prewarmGuideOverlay();
      prewarmOsGuideStealers();
    })();
    return;
  }

  if (event.type === "exited") {
    clearRaWindowCache();
    // Drop the in-game worker, then rewarm so the next shell Guide (Home)
    // does not pay cold Add-Type while Game Bar paints (taskbar flash).
    stopOsGuideStealersWorker();
    prewarmOsGuideStealers();
    gameOverlay?.hide();
    overlaySession = null;
    restoreVexisShell();
    // Sticky FS after Close game — covers taskbar without waiting for Guide.
    if (
      mainWindow &&
      !mainWindow.isDestroyed() &&
      wantLivingRoomFullscreen()
    ) {
      reassertLivingRoomFullscreen(mainWindow);
    }
    mainWindow?.webContents.send("emulator:session", {
      ...event,
      openGuide: event.reason === "guide",
    });
  }
}

function createWindow() {
  const settings = loadSettings();
  const wantFullscreen = settings.fullscreenOnLaunch !== false;

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 600,
    backgroundColor: "#09090b",
    title: "Vexis",
    icon: loadAppIcon(),
    autoHideMenuBar: true,
    show: false,
    // Hint at construction time; reinforced after show() (see applyFullscreenOnLaunch).
    fullscreen: wantFullscreen,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // Explicit: boot / ambient / pad SFX must play without a click.
      // Gamepad input alone does not unlock Chromium autoplay.
      autoplayPolicy: "no-user-gesture-required",
    },
  });

  // Hide default Electron menu chrome for console feel.
  Menu.setApplicationMenu(null);

  mainWindow.once("ready-to-show", () => {
    if (!mainWindow) return;
    applyZoom(mainWindow, settings.zoomFactor);
    // Show first, then force fullscreen — Windows needs a visible BrowserWindow.
    mainWindow.show();
    applyFullscreenOnLaunch(mainWindow, wantFullscreen);
    // One sticky FS arm + Windows poke on boot (not inside claimShell retries —
    // #293 coalesce). Soft pad focus stays ensure-only.
    if (wantFullscreen) {
      reassertLivingRoomFullscreen(mainWindow);
    }
    // Fullscreen settle can leave Chromium unfocused → Gamepad dead until a
    // mouse click (Jacob 0.2.58). Soft reclaim without always-on-top thrash.
    claimShellFocusForPad("launch");
  });

  mainWindow.on("enter-full-screen", () => {
    mainWindow?.webContents.send("display:fullscreen-changed", true);
  });

  mainWindow.on("leave-full-screen", () => {
    mainWindow?.webContents.send("display:fullscreen-changed", false);
    shellLeftFullscreenAt = Date.now();
    // Mid paint-kick (F11-style off→on) — ignore.
    if (Date.now() < fsPaintKickUntil) return;
    // Accidental leave (Guide Select / Game Bar / taskbar) — reclaim FS unless
    // the user intentionally windowed (F11 / Settings). Sticky hold covers
    // repeated exits; do not fight F11 after the short intentional grace.
    if (livingRoomFsUserWindowed) return;
    if (Date.now() - intentionalFsToggleAt < 600) return;
    if (!wantLivingRoomFullscreen()) return;
    if (isEmulatorRunning() && !isEmulatorQuitting()) return;
    const sticky = Date.now() < livingRoomFsHoldUntil;
    setTimeout(() => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      if (livingRoomFsUserWindowed) return;
      if (mainWindow.isFullScreen()) return;
      reassertLivingRoomFullscreen(mainWindow);
      if (!sticky) recoverShellAfterTaskbarActivate("leave-fs");
    }, 0);
  });

  // Taskbar icon / Guide focus-loss: Win32 minimize→restore can freeze the
  // Chromium compositor (white frame + busy cursor). Probe + blink + reload.
  mainWindow.on("blur", () => {
    shellBlurredAt = Date.now();
  });
  mainWindow.on("restore", () => {
    recoverShellAfterTaskbarActivate("restore");
  });
  mainWindow.on("focus", () => {
    recoverShellAfterTaskbarActivate("focus");
  });
  mainWindow.on("show", () => {
    if (Date.now() - shellLeftFullscreenAt > 12_000) return;
    recoverShellAfterTaskbarActivate("restore");
  });

  mainWindow.webContents.on("render-process-gone", (_e, details) => {
    if (details.reason === "clean-exit") return;
    if (!mainWindow || mainWindow.isDestroyed()) return;
    try {
      reloadShellContents(mainWindow);
    } catch {
      /* ignore */
    }
  });

  mainWindow.webContents.on("unresponsive", () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    recoverShellAfterTaskbarActivate("restore");
  });

  mainWindow.webContents.on("before-input-event", (event, input) => {
    if (!mainWindow) return;
    if (input.type !== "keyDown") return;

    // F11 remains a keyboard-only power-user toggle (not advertised in chrome).
    // Escape must NOT leave fullscreen — Back is handled in the renderer UI.
    if (input.key === "F11") {
      event.preventDefault();
      applyIntentionalFullscreenToggle(
        mainWindow,
        !mainWindow.isFullScreen(),
      );
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    void mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else if (isDev) {
    void mainWindow.loadURL("http://localhost:5173");
  } else {
    void mainWindow.loadFile(path.join(__dirname, "../dist/index.html"));
  }
}

function registerIpc() {
  ipcMain.handle("display:get-fullscreen", () => {
    return mainWindow?.isFullScreen() ?? false;
  });

  ipcMain.handle("display:set-fullscreen", (_e, value: boolean) => {
    if (!mainWindow) return false;
    applyIntentionalFullscreenToggle(mainWindow, Boolean(value));
    return mainWindow.isFullScreen();
  });

  ipcMain.handle("display:toggle-fullscreen", () => {
    if (!mainWindow) return false;
    applyIntentionalFullscreenToggle(
      mainWindow,
      !mainWindow.isFullScreen(),
    );
    return mainWindow.isFullScreen();
  });

  ipcMain.handle("settings:get", (): DesktopSettings => loadSettings());

  ipcMain.handle(
    "settings:set",
    (_e, partial: Partial<DesktopSettings>): DesktopSettings => {
      const prev = loadSettings();
      const next = saveSettings(partial ?? {});
      if (
        mainWindow &&
        !mainWindow.isDestroyed() &&
        typeof partial?.fullscreenOnLaunch === "boolean" &&
        partial.fullscreenOnLaunch !== prev.fullscreenOnLaunch
      ) {
        // Settings Living Room toggle — same intentional path as F11.
        applyIntentionalFullscreenToggle(
          mainWindow,
          Boolean(next.fullscreenOnLaunch),
        );
      }
      if (mainWindow && typeof partial?.zoomFactor === "number") {
        applyZoom(mainWindow, next.zoomFactor);
      }
      if (typeof partial?.vexisOwnsGuide === "boolean") {
        guideOwnership?.setEnabled(next.vexisOwnsGuide);
      }
      if (partial?.libraryFolders) {
        syncLibraryFolderWatches(next.libraryFolders);
        const prevSet = new Set(
          prev.libraryFolders.map((f) => {
            try {
              return path.resolve(f);
            } catch {
              return f;
            }
          }),
        );
        const addedFolders = next.libraryFolders.filter((f) => {
          try {
            return !prevSet.has(path.resolve(f));
          } catch {
            return !prevSet.has(f);
          }
        });
        // Settings / first-run folder add without going through pickFolder —
        // auto-scan so the shelf fills without a manual Refresh.
        if (addedFolders.length > 0) {
          scanAndBroadcastFolders(addedFolders);
        }
      }
      // First-run / setup complete: scan watched folders + prefetch cores.
      if (next.setupComplete && !prev.setupComplete) {
        if (next.libraryFolders.length > 0) {
          rescanLibraryFolders();
        }
        if (next.emulatorPath.trim()) {
          void prefetchCuratedCores(next.emulatorPath).catch(() => {
            // Soft — Play downloads on demand.
          });
        }
      }
      return next;
    },
  );

  ipcMain.handle("settings:clear-setup", (): DesktopSettings => {
    return clearSetupSettings();
  });

  ipcMain.handle("emulator:detect", (): DetectedEmulator[] => detectEmulators());

  ipcMain.handle("emulator:is-running", () => isEmulatorRunning());

  ipcMain.handle("emulator:active-session", () => getActiveEmulatorSession());

  ipcMain.handle("emulator:quit", async (_e, reason?: "quit" | "guide") => {
    const r = reason === "guide" ? "guide" : "quit";
    return quitActiveEmulator(r);
  });

  ipcMain.handle("emulator:guide-hotkeys", () => ({
    electronLabel: GUIDE_EXIT.electronLabel,
    retroarchKeyLabel: GUIDE_EXIT.retroarchKeyLabel,
    controllerComboLabel: GUIDE_EXIT.controllerComboLabel,
  }));

  /**
   * Party Pass controller: suppress reclaim, focus RetroArch, inject F9.
   * Works from System menu (shell reclaim) or the always-on-top game overlay.
   */
  ipcMain.handle("emulator:pass-controller", async () => {
    guideOwnership?.ignoreNextMinimize(4_000);
    gameOverlay?.hide();
    return passControllerToPeer();
  });

  /**
   * Mid-play Worker RA harvest gate — deny while Guide overlay open / RA paused /
   * unfocused / no recent pad. Post-session + Link paths do not use this.
   */
  ipcMain.handle("emulator:mid-play-harvest-gate", async () => {
    return evaluateMidPlayRaHarvestGate({
      overlayOpen: gameOverlay?.isVisible() ?? false,
    });
  });

  /** Shell / overlay can stamp pad activity when Chromium still sees the pad. */
  ipcMain.handle("emulator:note-pad-activity", () => {
    noteMidPlayPadActivity();
    return true;
  });

  ipcMain.handle(
    "overlay:set-session",
    (_e, state: GameOverlayState | null) => {
      overlaySession = state;
      if (state) gameOverlay?.updateState(state);
      else gameOverlay?.hide();
      return true;
    },
  );

  ipcMain.handle("overlay:get-state", () => {
    return gameOverlay?.getState() ?? overlaySession;
  });

  ipcMain.handle(
    "overlay:notify-medal",
    (_e, payload: OverlayMedalToastPayload) => {
      if (!payload || typeof payload !== "object") return false;
      const overlayVisible = gameOverlay?.isVisible() ?? false;
      // Always forward — Guide open paints toast; Guide closed still needs IPC
      // before the click-through peek window appears.
      const forwarded = forwardOverlayMedalToast(
        gameOverlay?.getWindow(),
        payload,
      );
      // Guide closed → OS toast + brief click-through overlay peek (no RA pause).
      // Guide open → overlay MedalToast hosts the banner; skip OS duplicate.
      if (!overlayVisible) {
        showOsMedalNotification(payload);
        gameOverlay?.showMedalToastPeek({
          gameWindowBounds: cachedRaWindow?.bounds ?? null,
        });
      }
      return forwarded || !overlayVisible;
    },
  );


  ipcMain.handle("overlay:show", async () => {
    if (!isEmulatorRunning()) {
      requestOpenGuide();
      return false;
    }
    // Same atomic path as Guide chord — show → pause, fail closed.
    await openInGameGuideAsync("ensure");
    return gameOverlay?.isVisible() ?? false;
  });

  ipcMain.handle("overlay:resume", () => {
    resumeInGameGuide();
    return true;
  });

  /** Overlay Guide / Start+Select — same owner as XInput chords (debounced). */
  ipcMain.handle("overlay:toggle-guide", () => {
    openInGameGuide("toggle");
    return gameOverlay?.isVisible() ?? false;
  });

  ipcMain.handle("overlay:close-game", async () => {
    // Arm BEFORE hide — onHidden otherwise resumes RA + focusProcessWindows,
    // and Guide-steal reopen races the kill (first Close leaves RA alive).
    armEmulatorQuit();
    resetOverlayPauseState();
    stopStealerWatchdog();
    guideOwnership?.ignoreNextMinimize(4_000);
    overlaySession = null;
    try {
      gameOverlay?.hide();
    } catch {
      /* ignore */
    }
    // Always hard-kill by PID + /IM retroarch.exe — even if tracking was lost.
    // quitActiveEmulator emits exited so the shell clears Now Playing + pad.
    await quitActiveEmulator("quit");
    restoreVexisShell();
    return true;
  });

  /** Renderer pushes signed-in Appwrite user id for per-user save/state dirs. */
  ipcMain.handle("session:set-vexis-user", (_e, userId: string | null) => {
    setVexisUserId(userId);
    return true;
  });

  ipcMain.handle(
    "ra:get-status",
    (_e, preferUsername?: string | null) =>
      getRaCredentialStatus(preferUsername ?? null),
  );

  ipcMain.handle(
    "ra:link",
    async (
      _e,
      input: {
        username?: string;
        password?: string | null;
        token?: string | null;
        hardcoreEnabled?: boolean;
      },
    ) => {
      return linkRaCredentials({
        username: String(input?.username || ""),
        password: input?.password ?? null,
        token: input?.token ?? null,
        hardcoreEnabled: input?.hardcoreEnabled !== false,
      });
    },
  );

  ipcMain.handle("ra:unlink", () => {
    clearRaCredentials();
    return getRaCredentialStatus();
  });

  ipcMain.handle(
    "ra:import-from-retroarch",
    (_e, preferUsername?: string | null) => {
      return tryImportCheevosFromRetroArch(preferUsername ?? null);
    },
  );

  ipcMain.handle("overlay:list-state-slots", () => {
    return listActiveStateSlotsForUi(3);
  });

  ipcMain.handle(
    "library:list-state-slots",
    (_e, romPath: string) => {
      return listGameStateSlotsForUi(
        typeof romPath === "string" ? romPath : "",
        3,
      );
    },
  );

  ipcMain.handle("overlay:save-state", async (_e, slot: number) => {
    return saveActiveStateSlot(typeof slot === "number" ? slot : 0);
  });

  ipcMain.handle("overlay:load-state", async (_e, slot: number) => {
    return loadActiveStateSlot(typeof slot === "number" ? slot : 0);
  });

  ipcMain.handle("shell:quit-app", async () => {
    guideOwnership?.ignoreNextMinimize();
    // Always attempt kill — isEmulatorRunning can be false while RA still lives.
    await quitActiveEmulator("quit");
    app.quit();
    return true;
  });

  ipcMain.handle("shell:get-version", () => app.getVersion());

  /**
   * Renderer asks for OS/webContents focus after boot → Who's Playing (or auth).
   * Without this, Chromium Gamepad stays dead until a mouse click into the window.
   */
  ipcMain.on("guide:shell-menu", (_e, open: unknown) => {
    setShellGuideMenuHold(Boolean(open));
  });

  ipcMain.handle("shell:claim-focus", () => {
    // Post-BootSplash: one sticky poke (Windows can flap FS during splash).
    if (mainWindow && !mainWindow.isDestroyed() && wantLivingRoomFullscreen()) {
      reassertLivingRoomFullscreen(mainWindow);
    }
    claimShellFocusForPad("boot");
    return true;
  });

  ipcMain.handle("shell:open-external", async (_e, url: string) => {
    if (typeof url !== "string" || !/^https?:\/\//i.test(url)) {
      return false;
    }
    await shell.openExternal(url);
    return true;
  });

  ipcMain.handle("shell:retroarch-download", async () => {
    await shell.openExternal(RETROARCH_DOWNLOAD_URL);
    return RETROARCH_DOWNLOAD_URL;
  });

  ipcMain.handle("library:list", (): LocalGame[] => loadLibrary());

  /** Rescan watched library folders — no Explorer / file picker. */
  ipcMain.handle("library:rescan", async () => {
    // Yield so the renderer can paint "Refreshing…" over current tiles first.
    await new Promise<void>((resolve) => setImmediate(resolve));
    return rescanLibraryFolders();
  });

  ipcMain.handle("library:pick-folder", async () => {
    if (!mainWindow) return { cancelled: true as const };
    const result = await dialog.showOpenDialog(mainWindow, {
      title: "Choose ROM folder (bring-your-own files)",
      properties: ["openDirectory"],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return { cancelled: true as const };
    }
    const before = new Set(loadLibrary().map((g) => g.id));
    const picked = result.filePaths[0]!;
    const scan = scanRomFolder(picked);
    syncLibraryFolderWatches();
    // Full refs so rematch/path-heal rows still scrape; always also fill thin
    // existing rows (covers/DETAILS) — not only brand-new path-hash ids.
    const addedRefs = scan.games
      .filter((g) => !before.has(g.id))
      .map((g) => ({
        id: g.id,
        filePath: g.filePath,
        contentSha1: g.contentSha1,
        contentCrc32: g.contentCrc32,
        contentMd5: g.contentMd5,
        consoleSystem: g.consoleSystem,
        title: g.title,
      }));
    if (addedRefs.length > 0) enqueueMany(addedRefs);
    enqueueMissingScrapes(48);
    // Push shelf immediately (wizard / Settings may only call list() later).
    broadcastLibrary();
    return { cancelled: false as const, ...scan };
  });

  ipcMain.handle("library:pick-files", async () => {
    if (!mainWindow) return { cancelled: true as const };
    const filters = [
      {
        name: "ROM / disc images",
        extensions: [...ROM_EXTENSIONS].map((e) => e.slice(1)),
      },
      { name: "All files", extensions: ["*"] },
    ];
    const result = await dialog.showOpenDialog(mainWindow, {
      title: "Add ROM files (bring-your-own)",
      properties: ["openFile", "multiSelections"],
      filters,
    });
    if (result.canceled || result.filePaths.length === 0) {
      return { cancelled: true as const };
    }
    const before = new Set(loadLibrary().map((g) => g.id));
    const games = addRomFiles(result.filePaths);
    const addedRefs = games
      .filter((g) => !before.has(g.id))
      .map((g) => ({
        id: g.id,
        filePath: g.filePath,
        contentSha1: g.contentSha1,
        contentCrc32: g.contentCrc32,
        contentMd5: g.contentMd5,
        consoleSystem: g.consoleSystem,
        title: g.title,
      }));
    if (addedRefs.length > 0) enqueueMany(addedRefs);
    enqueueMissingScrapes(32);
    return {
      cancelled: false as const,
      games,
      added: result.filePaths.length,
    };
  });

  ipcMain.handle("library:remove", (_e, gameId: string) => removeGame(gameId));

  ipcMain.handle(
    "library:patch-meta",
    (
      _e,
      gameId: string,
      patch: Partial<
        Pick<
          LocalGame,
          | "remoteGameId"
          | "coverArtUrl"
          | "coverRemoteUrl"
          | "bannerArtUrl"
          | "bannerRemoteUrl"
          | "titleScreenUrl"
          | "raGameId"
          | "title"
          | "consoleSystem"
          | "developer"
          | "publisher"
          | "genre"
          | "year"
          | "description"
          | "metadataSource"
        >
      >,
    ) => patchGameMeta(gameId, patch),
  );

  ipcMain.handle(
    "library:launch",
    async (
      _e,
      gameRef: string | LibraryGameRef,
      netplay?: LaunchNetplayOptions | null,
      playOpts?: { resumeSlot?: number | null } | null,
    ) => {
      // RetroArch fullscreen often minimizes Vexis. Guide ownership would treat
      // that as Steam stealing Guide → open System (and wipe the game detail /
      // launch error). Suppress reclaim for the whole Play attempt + handoff.
      guideOwnership?.ignoreNextMinimize(180_000);
      // Stop shell FS poke / AOT before spawn — otherwise the Close-game
      // reclaim burst keeps setFullScreen(true) on the shell while RetroArch
      // initializes video (heavy cores go black; light cores often win).
      releaseLivingRoomFsHold();
      if (mainWindow && !mainWindow.isDestroyed()) {
        try {
          mainWindow.setAlwaysOnTop(false);
        } catch {
          /* ignore */
        }
        shellGuideMenuAotHeld = false;
      }
      try {
        const result = await launchGame(gameRef, netplay ?? null, playOpts ?? null);
        // Keep suppress briefly after return so stable-spawn focus settle is quiet.
        guideOwnership?.ignoreNextMinimize(result.ok ? 8_000 : 2_000);
        return result;
      } catch (err) {
        guideOwnership?.ignoreNextMinimize(2_000);
        throw err;
      }
    },
  );

  ipcMain.handle(
    "library:join-netplay",
    async (_e, input: JoinNetplaySessionInput) => {
      guideOwnership?.ignoreNextMinimize(180_000);
      releaseLivingRoomFsHold();
      if (mainWindow && !mainWindow.isDestroyed()) {
        try {
          mainWindow.setAlwaysOnTop(false);
        } catch {
          /* ignore */
        }
        shellGuideMenuAotHeld = false;
      }
      try {
        const result = await joinNetplaySession(input);
        guideOwnership?.ignoreNextMinimize(result.ok ? 8_000 : 2_000);
        return result;
      } catch (err) {
        guideOwnership?.ignoreNextMinimize(2_000);
        throw err;
      }
    },
  );

  ipcMain.handle(
    "library:enrich-cover",
    (_e, gameRef: string | LibraryGameRef) => enrichCoverArt(gameRef),
  );

  ipcMain.handle(
    "library:enrich-media",
    (_e, gameRef: string | LibraryGameRef) => enrichGameMedia(gameRef),
  );

  /** Home/Library hover — re-attach local `*-art://banner` without full scrape. */
  ipcMain.handle(
    "library:ensure-local-banner",
    async (_e, gameId: string) => {
      const game = await ensureLocalBannerForGame(gameId);
      if (game && mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send("library:game-updated", game);
      }
      return game;
    },
  );

  ipcMain.handle(
    "library:enrich-metadata",
    (_e, gameRef: string | LibraryGameRef) => enrichMetadata(gameRef),
  );

  ipcMain.handle(
    "library:queue-scrape",
    (_e, gameRef: string | LibraryGameRef) => {
      enqueueGameScrape(gameRef);
      return true;
    },
  );

  ipcMain.handle("library:pick-cover", async (_e, gameId: string) => {
    if (!mainWindow) return { cancelled: true as const };
    const result = await dialog.showOpenDialog(mainWindow, {
      title: "Choose cover image",
      properties: ["openFile"],
      filters: [
        {
          name: "Images",
          extensions: ["png", "jpg", "jpeg", "webp", "gif", "bmp"],
        },
        { name: "All files", extensions: ["*"] },
      ],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return { cancelled: true as const };
    }
    const game = setCoverFromFile(gameId, result.filePaths[0]!);
    if (!game) {
      return {
        cancelled: false as const,
        ok: false as const,
        message: "Could not save cover image.",
        game: null,
      };
    }
    return { cancelled: false as const, ok: true as const, game };
  });

  ipcMain.handle("dialog:pick-emulator", async () => {
    if (!mainWindow) return { cancelled: true as const };
    const result = await dialog.showOpenDialog(mainWindow, {
      title: "Choose emulator executable (e.g. retroarch.exe)",
      properties: ["openFile"],
      filters: [
        { name: "Executables", extensions: ["exe", "bat", "cmd", "app"] },
        { name: "All files", extensions: ["*"] },
      ],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return { cancelled: true as const };
    }
    const emulatorPath = result.filePaths[0]!;
    // Keep legacy default args so launcher auto-resolves -L core + rom.
    const settings = saveSettings({ emulatorPath });
    return { cancelled: false as const, emulatorPath, settings };
  });
}

if (process.platform === "win32") {
  app.setAppUserModelId("com.jacobrollin.vexis");
}

app.whenReady().then(() => {
  if (!gotLock) return;

  // Refresh helper titles once children exist (GPU/Renderer/Utility).
  applyWindowsProcessNames(app);
  installCoverArtProtocol();
  setEmulatorSessionHandler(onEmulatorSessionEvent);
  setStoreInstallProgressHandler((event: StoreInstallProgress) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.webContents.send("store:install-progress", event);
  });

  ipcMain.handle(
    "store:install-game",
    async (_e, entry: StoreCatalogEntry) => {
      if (!entry || typeof entry !== "object" || typeof entry.id !== "string") {
        return { ok: false as const, message: "Invalid catalog entry." };
      }
      return installStoreGame(entry);
    },
  );

  setCoreDownloadProgressHandler((event: CoreDownloadProgress) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.webContents.send("cores:progress", event);
  });
  registerIpc();
  createWindow();
  setupAutoUpdater(() => mainWindow);
  registerGuideShortcut();
  syncLibraryFolderWatches();
  // Auto-scan watched folders on boot (first-run / userData migrate) so the
  // shelf fills without requiring Library → Refresh. Hash-free scan is cheap.
  {
    const folders = loadSettings().libraryFolders;
    if (folders.length > 0) {
      setImmediate(() => {
        try {
          rescanLibraryFolders();
        } catch {
          enqueueMissingScrapes(48);
        }
      });
    } else {
      enqueueMissingScrapes(48);
    }
  }

  gameOverlay = createGameOverlayController({
    preloadPath: path.join(__dirname, "preload.js"),
    onShown: () => {
      // Safety-net pause only — openInGameGuideAsync owns stealer burst +
      // primary pause. Extra fightGuideStealers here used to double the
      // PowerShell storm (N64 lag). Coalesce would no-op anyway.
      if (isEmulatorQuitting()) return;
      broadcastInGameGuideVisibility(true);
      void pauseRetroArchForOverlay();
    },
    onHidden: () => {
      stopStealerWatchdog();
      broadcastInGameGuideVisibility(false);
      void (async () => {
        // Close game: do NOT unpause / focus RA — that races taskkill and can
        // leave RetroArch alive after the first Guide Close.
        if (isEmulatorQuitting() || !isEmulatorRunning()) {
          resetOverlayPauseState();
          return;
        }
        const session = getActiveEmulatorSession();
        const raHwnd = cachedRaWindow?.hwnd ?? null;
        // Focus RA immediately so Windows does not flash the taskbar in the
        // gap between overlay hide and delayed HWND focus.
        if (session?.pid) {
          focusProcessWindows(session.pid);
        }
        // Close residual Quick Menu + drive toward PLAYING.
        await resumeRetroArchAfterOverlay();
        noteMidPlayPadActivity();
        if (isEmulatorQuitting() || !isEmulatorRunning()) return;
        // Keep Steam BPM minimized — refocus RA (not shell) after minimize.
        dismissSteamBigPictureWindows({ refocusHwnd: raHwnd });
        // Short RA focus settle — avoid 5× PowerShell focusProcessWindows.
        for (const ms of [0, RESUME_FOCUS_DELAY_MS, 450] as const) {
          setTimeout(() => {
            if (isEmulatorQuitting() || !isEmulatorRunning()) return;
            const pid = getActiveEmulatorSession()?.pid;
            if (pid) focusProcessWindows(pid);
          }, ms);
        }
      })();
    },
  });

  guideOwnership = attachGuideOwnership({
    getWindow: () => mainWindow,
    // Soft reclaim — never AOT thrash on shell Guide (taskbar / dead pad).
    restoreShell: restoreVexisShellSoft,
    openGuide: requestOpenGuide,
    isEmulatorRunning: () => isEmulatorRunning() && !isEmulatorQuitting(),
    onGuideWhileEmulating: (reason) => {
      if (isEmulatorQuitting()) return;
      // Overlay only — never restoreShell / open-guide on the main window.
      openInGameGuide(reason === "steal" ? "ensure" : "toggle");
    },
  });
  guideOwnership.setOverlayHwndProvider(() => overlayHwndForStealers());

  // Global F11 as backup when window focus quirks on some hosts.
  // Must share intentional-windowed state with before-input-event — bare
  // setFullScreen left sticky poke bursts fighting the user back into FS.
  globalShortcut.register("F11", () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    applyIntentionalFullscreenToggle(
      mainWindow,
      !mainWindow.isFullScreen(),
    );
  });

  // Cold-start deep link: vexis://join/{sessionId} on argv.
  for (const url of collectProtocolUrls(process.argv)) {
    const id = parseJoinSessionId(url);
    if (id) pendingJoinSessionIds.push(id);
  }
  mainWindow?.webContents.once("did-finish-load", () => {
    flushPendingJoins();
  });
  // Also flush shortly after create in case did-finish-load already fired.
  setTimeout(() => flushPendingJoins(), 2500);

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("will-quit", () => {
  stopLibraryFolderWatches();
  guideOwnership?.ignoreNextMinimize();
  guideOwnership?.dispose();
  guideOwnership = null;
  gameOverlay?.dispose();
  gameOverlay = null;
  overlaySession = null;
  setEmulatorSessionHandler(null);
  unregisterGuideShortcut();
  globalShortcut.unregisterAll();
  void quitActiveEmulator("quit");
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
