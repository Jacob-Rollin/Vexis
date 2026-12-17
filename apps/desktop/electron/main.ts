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
import {
  didUserLeaveLivingRoomFs,
  isUserWindowed,
  noteLivingRoomFsUserIntent,
  shouldBlinkFullscreenForGpuRecover,
  shouldEnsureLivingRoomFullscreen,
  shouldRecoverHungRenderer,
} from "./living-room-fs-intent";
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
  flushLibraryDiskNow,
  loadLibrary,
  patchGameMeta,
  removeGame,
  ROM_EXTENSIONS,
  scanRomFolder,
  clearCustomCover,
  setCoverFromFile,
  type LibraryGameRef,
  type LocalGame,
} from "./library";
import {
  cancelScrapesForGameIds,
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
import {
  attachGuideOwnership,
  resolveGuideStealerRefocusHwnd,
} from "./guide-ownership";
import { passControllerToPeer } from "./pass-controller";
import {
  createGameOverlayController,
  type GameOverlayController,
  type GameOverlayState,
} from "./game-overlay";
import { syncConvexAuthShellToOverlay } from "./convex-auth-bridge";
import {
  forwardOverlayMedalToast,
  showOsMedalNotification,
  type OverlayMedalToastPayload,
} from "./medal-notify";
import {
  focusProcessWindows,
  forceForegroundHwnd,
  forceForegroundWindow,
  getProcessWindowBounds,
  hwndFromNativeHandle,
  isProcessForeground,
} from "./overlay-focus";
import { shouldRefocusOverlayAfterStealerDismiss } from "./overlay-focus-policy";
import {
  evaluateMidPlayRaHarvestGate,
  noteMidPlayPadActivity,
} from "./mid-play-ra-harvest-gate";
import {
  clearOverlaySpectateLatch,
  pauseRetroArchForOverlay,
  resetOverlayPauseState,
  resumeRetroArchAfterOverlay,
} from "./retroarch-network-cmd";
import {
  applyOsGuideSuppressors,
  dismissOsGuideStealersBurst,
  dismissOsGuideStealersOnce,
  dismissSteamBigPictureWindows,
  getGameBarGuideHookStatus,
  getGuideConflictsStatus,
  prewarmOsGuideStealers,
  stopOsGuideStealersWorker,
  type GameBarGuideHookStatus,
  type GuideConflictsStatus,
} from "./game-bar-suppress";
import { rectsEqual } from "./display-match";
import {
  appendFailLog,
  getFailLogPath,
  installMainFailLogHooks,
  revealFailLogFolder,
} from "./fail-log";

/** Settle pad after Resume A-press before focusing RetroArch HWND. */
const RESUME_FOCUS_DELAY_MS = 220;

/**
 * Last windowed shell bounds (saved before intentional enter-FS).
 * Prefer restoreBounds over hardcoding 1280×720 on F11 leave.
 */
let shellWindowedBounds: {
  x: number;
  y: number;
  width: number;
  height: number;
} | null = null;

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

/**
 * Play IPC → activeLaunch settle window. Guide during this span must not open
 * shell Menu or leave Start/Explorer FG on another monitor (0.2.87 dogfood).
 */
let playHandoffUntil = 0;

function armPlayHandoff(ms = 180_000): void {
  const until = Date.now() + Math.max(0, ms);
  if (until > playHandoffUntil) playHandoffUntil = until;
}

function clearPlayHandoff(): void {
  playHandoffUntil = 0;
}

function isPlayHandoffActive(): boolean {
  return Date.now() < playHandoffUntil;
}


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
// Durable dogfood fail log under userData/logs (after brand path is set).
installMainFailLogHooks();
// Cosmetic Task Manager titles — browser process.title only until ready/lock.
// Full GPU/Renderer/Utility apply runs after single-instance lock in whenReady.
applyWindowsProcessNames();

/**
 * Keep Chromium from throttling the shell renderer when briefly occluded /
 * backgrounded (Win11 taskbar flash, updater toast, dual-mon steal). Gamepad
 * poll + ambient still need a live rAF. Must run before app ready.
 * Does not replace HWND FG reclaim — Chromium still needs a focused window
 * for Gamepad API (electron#32998).
 */
try {
  app.commandLine.appendSwitch("disable-renderer-backgrounding");
  app.commandLine.appendSwitch("disable-background-timer-throttling");
  app.commandLine.appendSwitch("disable-backgrounding-occluded-windows");
} catch {
  /* ignore — switches are best-effort */
}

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

function clearShellAlwaysOnTop(win: BrowserWindow | null | undefined): void {
  if (!win || win.isDestroyed()) return;
  try {
    win.setAlwaysOnTop(false);
  } catch {
    /* ignore */
  }
}

function rememberWindowedBounds(win: BrowserWindow): void {
  if (win.isDestroyed() || win.isFullScreen()) return;
  try {
    if (win.isMaximized()) return;
    shellWindowedBounds = win.getBounds();
  } catch {
    /* ignore */
  }
}

/**
 * Clean windowed layout after intentional leave-FS.
 * Prefer restoreBounds; never minimize (F11 used to fight AOT and shrink).
 */
function applyWindowedShellLayout(win: BrowserWindow): void {
  if (win.isDestroyed()) return;
  clearShellAlwaysOnTop(win);
  try {
    if (win.isMinimized()) win.restore();
  } catch {
    /* ignore */
  }
  try {
    if (shellWindowedBounds) {
      win.setBounds(shellWindowedBounds);
    } else {
      win.setSize(1280, 800);
      win.center();
    }
  } catch {
    try {
      win.setSize(1280, 800);
      win.center();
    } catch {
      /* ignore */
    }
  }
}

/**
 * Intentional FS toggle (F11 / display IPC / Settings).
 * Leave: AOT false, setFullScreen false, restoreBounds + center, never minimize.
 * Enter: clear windowed intent, setFullScreen true. Soft-ensure elsewhere
 * honors living-room-fs-intent so background handlers cannot re-FS.
 */
function setUserFullscreen(win: BrowserWindow, want: boolean): void {
  noteLivingRoomFsUserIntent(want);
  if (want) {
    rememberWindowedBounds(win);
    clearShellAlwaysOnTop(win);
    setFullscreen(win, true);
    return;
  }
  clearShellAlwaysOnTop(win);
  setFullscreen(win, false);
  applyWindowedShellLayout(win);
  // Windows leave-FS settles asynchronously — re-apply bounds, never minimize.
  setTimeout(() => {
    if (win.isDestroyed() || win.isFullScreen()) return;
    applyWindowedShellLayout(win);
  }, 50);
}

/**
 * One-shot screen-saver AOT pulse — boot ready-to-show + child game exit ONLY.
 * Never on blur / Guide soft-hold / Settings (dual-mon Z-order fight).
 */
function pulseShellAlwaysOnTop(
  win: BrowserWindow,
  clearMs = 900,
  afterClear?: () => void,
): void {
  if (win.isDestroyed()) return;
  try {
    win.setAlwaysOnTop(true, "screen-saver");
    setTimeout(() => {
      if (win.isDestroyed()) return;
      // Play may have started during the AOT window — never clear into a steal.
      if (isEmulatorRunning() && !isEmulatorQuitting()) {
        clearShellAlwaysOnTop(win);
        return;
      }
      clearShellAlwaysOnTop(win);
      afterClear?.();
    }, clearMs);
  } catch {
    /* Some hosts reject always-on-top levels — callers still show/focus. */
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
/** Brief window for intentional FS off→on paint kick (ignore leave handler). */
let fsPaintKickUntil = 0;
let lastShellRecoverAt = 0;
let shellPaintRecoverInFlight = false;
/** Cap hard reload so recover → picker → hang cannot loop forever. */
let lastShellHardReloadAt = 0;
const SHELL_HARD_RELOAD_MIN_INTERVAL_MS = 60_000;

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Living-room fullscreen preference (Settings).
 * Dogfood: v0.2.69 F11/FS known-good used bare toggles + soft ensure-only —
 * no sticky leave-fs reclaim / poke bursts (those arrived in #291 / v0.2.76+).
 */
function wantLivingRoomFullscreen(): boolean {
  return loadSettings().fullscreenOnLaunch !== false;
}

/** No-op keep for Play handoff call sites — sticky hold removed (v0.2.69-class). */
function releaseLivingRoomFsHold(): void {
  /* sticky living-room hold removed — v0.2.69-class FS */
}

/**
 * Soft FS assert — only enter when not already fullscreen.
 * Matches v0.2.69 claimShell / soft shell reclaim (never poke when already FS).
 * Skips after intentional F11 / Settings / IPC windowed leave (#304 settle
 * ticks were re-asserting FS and snapping F11 back).
 */
function ensureLivingRoomFullscreen(win: BrowserWindow): void {
  if (win.isDestroyed()) return;
  if (
    !shouldEnsureLivingRoomFullscreen({
      wantLivingRoom: wantLivingRoomFullscreen(),
      alreadyFullscreen: win.isFullScreen(),
    })
  ) {
    return;
  }
  applyFullscreenOnLaunch(win, true);
}

/**
 * Updater toast dismiss — one soft FG reclaim (v0.2.69-class claimShell).
 * No boot settle tick storm (#304 F11 fight / taskbar flash).
 */
function reclaimShellAfterUpdaterDismiss(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (isEmulatorRunning() && !isEmulatorQuitting()) return;
  if (didUserLeaveLivingRoomFs()) {
    claimShellFocusForPad("boot");
    return;
  }
  ensureLivingRoomFullscreen(mainWindow);
  claimShellFocusForPad("boot");
}

/** @deprecated alias — poke/sticky removed; soft ensure only (v0.2.69-class). */
function pokeLivingRoomFullscreen(win: BrowserWindow): void {
  ensureLivingRoomFullscreen(win);
}

/** @deprecated alias — sticky burst removed; soft ensure only (v0.2.69-class). */
function reassertLivingRoomFullscreen(win: BrowserWindow): void {
  ensureLivingRoomFullscreen(win);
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
  // Soft kick only when living-room FS is off OR user intentionally left FS
  // (F11 / Settings). Fullscreen off→on blink fights dual-mon windowed leave.
  if (
    !shouldBlinkFullscreenForGpuRecover({
      wantLivingRoom: wantLivingRoomFullscreen(),
      userWindowed: isUserWindowed(),
    })
  ) {
    kickShellCompositor(win);
    claimShellFocusForPad("boot");
    return;
  }
  fsPaintKickUntil = Date.now() + 400;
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
  ensureLivingRoomFullscreen(win);
  claimShellFocusForPad("boot");
}

function reloadShellContents(win: BrowserWindow): void {
  if (win.isDestroyed() || win.webContents.isDestroyed()) return;
  win.webContents.once("did-finish-load", () => {
    if (win.isDestroyed()) return;
    ensureLivingRoomFullscreen(win);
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
 * Crash first — loadFile alone often no-ops on a dead renderer and never
 * re-fires `unresponsive`, leaving a permanent Who's Playing busy cursor.
 * `render-process-gone` also reloads; crash-then-load is belt-and-suspenders.
 */
function hardReloadShellRenderer(
  win: BrowserWindow,
  reason: string,
): void {
  if (win.isDestroyed() || win.webContents.isDestroyed()) return;
  const now = Date.now();
  const since = now - lastShellHardReloadAt;
  if (lastShellHardReloadAt > 0 && since < SHELL_HARD_RELOAD_MIN_INTERVAL_MS) {
    appendFailLog("main", "shell-hard-reload-skipped", {
      reason,
      sinceMs: since,
      userWindowed: isUserWindowed(),
    });
    kickShellCompositor(win);
    return;
  }
  lastShellHardReloadAt = now;
  appendFailLog("main", "shell-hard-reload", {
    reason,
    userWindowed: isUserWindowed(),
  });
  try {
    // Prefer crash — `render-process-gone` reloads. loadFile-alone on a dead
    // renderer often never re-fires unresponsive (permanent busy cursor).
    win.webContents.forcefullyCrashRenderer();
  } catch {
    try {
      reloadShellContents(win);
    } catch {
      /* ignore */
    }
    return;
  }
  // Backup load if gone-handler did not revive within a beat.
  void (async () => {
    await sleepMs(400);
    if (win.isDestroyed() || win.webContents.isDestroyed()) return;
    try {
      if (!win.webContents.isLoadingMainFrame()) {
        reloadShellContents(win);
      }
    } catch {
      try {
        reloadShellContents(win);
      } catch {
        /* ignore */
      }
    }
  })();
}

/**
 * Recover shell paint + pad focus after taskbar minimize/unminimize, Guide
 * Select focus-loss, or second activate while living-room fullscreen.
 * Treats busy-cursor white frames as hung renderer / GPU — not blank CSS.
 * Never opens Guide.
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
  }
  if (now - lastShellRecoverAt < 350) return;
  lastShellRecoverAt = now;
  if (shellPaintRecoverInFlight) return;
  shellPaintRecoverInFlight = true;

  const padReason: "guide" | "boot" =
    reason === "guide-close" || reason === "leave-fs" ? "guide" : "boot";

  void (async () => {
    try {
      appendFailLog("main", "shell-paint-recover", {
        reason,
        userWindowed: isUserWindowed(),
      });
      try {
        win.show();
      } catch {
        /* ignore */
      }
      ensureLivingRoomFullscreen(win);
      // Soft kick only — do not claimFocus before the probe while hung
      // (claimFocus wake stacked with picker atmosphere on Who's Playing).
      kickShellCompositor(win);

      // Responsive → wake pad and done.
      if (await probeShellRendererAlive(win, 700)) {
        appendFailLog("main", "shell-paint-recover-alive", { reason, pass: 1 });
        claimShellFocusForPad(padReason);
        return;
      }

      appendFailLog("main", "shell-paint-recover-probe-fail", {
        reason,
        pass: 1,
        userWindowed: isUserWindowed(),
      });
      await blinkShellForGpuCompositor(win);
      await sleepMs(120);
      if (win.isDestroyed()) return;
      if (await probeShellRendererAlive(win, 900)) {
        appendFailLog("main", "shell-paint-recover-alive", { reason, pass: 2 });
        claimShellFocusForPad(padReason);
        return;
      }

      appendFailLog("main", "shell-paint-recover-probe-fail", {
        reason,
        pass: 2,
        userWindowed: isUserWindowed(),
      });
      hardReloadShellRenderer(win, `recover:${reason}`);
    } finally {
      shellPaintRecoverInFlight = false;
    }
  })();
}

/**
 * In-shell pad wake — IPC `shell:focus-restored` only.
 * Zero Electron Z-order: no win.show / focus / setFullScreen / setAlwaysOnTop /
 * stealer dismiss (those flap exclusive FS → Firefox above the shell; 0.2.85/86).
 */
function wakeShellPadQuiet(
  reason: "guide" | "guide-menu-open" | "guide-menu-close" = "guide",
): void {
  const win = mainWindow;
  if (!win || win.isDestroyed()) return;
  if (isEmulatorRunning() && !isEmulatorQuitting()) return;
  try {
    if (!win.webContents.isDestroyed()) {
      win.webContents.send("shell:focus-restored", { reason });
    }
  } catch {
    /* ignore */
  }
}

/**
 * Soft Chromium Gamepad wake when focus was stolen — webContents.focus + IPC.
 * Never use on already-FG exclusive FS Menu toggles (Firefox flash).
 */
function nudgeShellPadFocus(
  reason: "guide" | "guide-menu-open" | "guide-menu-close" = "guide",
): void {
  const win = mainWindow;
  if (!win || win.isDestroyed()) return;
  if (isEmulatorRunning() && !isEmulatorQuitting()) return;
  try {
    win.setIgnoreMouseEvents(false);
    win.setFocusable(true);
  } catch {
    /* best-effort */
  }
  try {
    if (!win.webContents.isDestroyed()) {
      win.webContents.focus();
      win.webContents.send("shell:focus-restored", { reason });
    }
  } catch {
    /* ignore */
  }
}

/**
 * Soft OS + webContents focus so Chromium Gamepad works without a mouse click.
 * Guide soft-hold / updater / paint recover — no AOT, no app.focus steal.
 * AOT + stealAppFocus are boot pulse + game-exit hard reclaim only (0.2.83+).
 */
function claimShellFocusForPad(
  reason: "launch" | "boot" | "guide" = "guide",
): void {
  const win = mainWindow;
  if (!win || win.isDestroyed()) return;
  // Never yank the shell over RetroArch (quit→Play minimize handoff).
  if (isEmulatorRunning() && !isEmulatorQuitting()) return;
  let focusRestoredSent = false;

  const wakePadOnly = () => {
    if (win.isDestroyed()) return;
    forceForegroundWindow(win, {
      alwaysOnTop: false,
      restoreIfMinimized: false,
    });
    try {
      if (!win.webContents.isDestroyed()) {
        win.webContents.focus();
        if (!focusRestoredSent) {
          focusRestoredSent = true;
          win.webContents.send("shell:focus-restored", { reason });
        }
      }
    } catch {
      /* ignore */
    }
  };

  // Intentional F11 / Settings windowed — do not re-FS or FG-storm dual-mon,
  // but still wake Chromium Gamepad (Who's Playing hung-recover path).
  if (isUserWindowed()) {
    wakePadOnly();
    return;
  }

  const assertForeground = () => {
    if (win.isDestroyed()) return;
    if (isUserWindowed()) {
      wakePadOnly();
      return;
    }
    if (win.isMinimized()) {
      try {
        win.restore();
      } catch {
        /* ignore */
      }
    }
    const alreadySealed =
      win.isVisible() && win.isFullScreen() && !win.isMinimized();
    // Already exclusive FS: skip Electron show() — it flaps the desktop.
    if (!alreadySealed) {
      try {
        win.show();
      } catch {
        /* ignore */
      }
    }
    // Soft FS only when missing — never sticky-burst here (0.2.76 lag).
    ensureLivingRoomFullscreen(win);
    forceForegroundWindow(win, {
      alwaysOnTop: false,
      restoreIfMinimized: false,
      skipElectronShow: alreadySealed || win.isFullScreen(),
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
  // Guide: short settle vs late Game Bar. Boot/launch: one settle only —
  // long stealAppFocus / AOT retry storms fought dual-mon Cursor (0.2.83).
  const retries =
    reason === "guide" ? ([40, 120, 280, 600] as const) : ([80] as const);
  for (const ms of retries) {
    setTimeout(assertForeground, ms);
  }
}

/**
 * Best-effort app-level FG nudge. `steal` is macOS-documented; on Windows
 * Electron still focuses the first window. Pair with AOT / Win32 reclaim —
 * never a substitute for forceForegroundWindow.
 */
function stealAppFocus(): void {
  try {
    app.focus({ steal: true });
  } catch {
    try {
      app.focus();
    } catch {
      /* ignore */
    }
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
 * Hard reclaim after RetroArch exits — one AOT screen-saver pulse vs Steam BPM.
 * Do NOT use for shell Guide / blur (taskbar flash / dual-mon fight).
 * AOT clear stays ~900ms (0.2.69/0.2.82-class). Honors F11 windowed intent.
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
    stealAppFocus();
    try {
      if (!win.webContents.isDestroyed()) win.webContents.focus();
    } catch {
      /* ignore */
    }
    // Soft ensure only when missing FS — never fight intentional F11 windowed.
    if (!isUserWindowed()) {
      ensureLivingRoomFullscreen(win);
    }
  };

  assertForeground();
  // One AOT pulse on game exit only (paired with ready-to-show boot pulse).
  pulseShellAlwaysOnTop(win, 900, assertForeground);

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
  const hwnd = shellMainHwnd();
  dismissSteamBigPictureWindows({ refocusHwnd: hwnd });
  dismissOsGuideStealersBurst({
    overlayHwnd: shellMainHwnd,
    noShow: true,
  });
  // One soft FG after stealer dismiss — double restore used to stack claimShell
  // retries and tug dual-mon Cursor/Grok Build (0.2.83).
  restoreVexisShellSoft(); // pragma: allowlist secret
}

/**
 * While the left Guide Menu flyout is open.
 *
 * Focused shell + exclusive FS + no game: **zero Electron Z-order** — no
 * show/focus/setFullScreen/setAlwaysOnTop/stealer dismiss (Firefox flash +
 * rapid Y/Guide pad death; Jacob 0.2.86). Drawer is 100% React DOM; pad wake
 * is IPC-only. Registry suppressors still refresh (no window ops).
 *
 * Stolen focus: soft FG + NOSHOW stealer dismiss. No sticky AOT (#309).
 */
function setShellGuideMenuHold(open: boolean): void {
  // Play / in-game: never soft-hold shell Menu (#309 + 0.2.87 handoff).
  if (
    (isEmulatorRunning() && !isEmulatorQuitting()) ||
    isPlayHandoffActive()
  ) {
    return;
  }
  const win = mainWindow;
  if (!win || win.isDestroyed()) return;

  const shellAlreadyOwnsFocus = win.isFocused() && !win.isMinimized();
  const sealedFs =
    shellAlreadyOwnsFocus &&
    win.isVisible() &&
    win.isFullScreen() &&
    !isUserWindowed();

  // In-shell Menu toggle while already FG(+FS): zero Electron Z-order on the
  // shell (#309). Still re-apply Steam DWORD + minimize Steam Store — Jacob
  // 0.2.87 Guide→Store when Steam relaunched; never soft-hold / show / AOT.
  if (shellAlreadyOwnsFocus) {
    guideOwnership?.ignoreNextMinimize(open ? 900 : 400);
    void applyOsGuideSuppressors();
    if (open) {
      // Demote Steam Store only — shell already FG (no SetForeground flap).
      dismissOsGuideStealersBurst({
        overlayHwnd: null,
        noShow: true,
      });
    }
    wakeShellPadQuiet(open ? "guide-menu-open" : "guide-menu-close");
    // Never leave living-room shell non-FS — only soft-seal when already
    // missing exclusive mode (not the common sealed path that flashes Firefox).
    if (!sealedFs && !isUserWindowed() && !win.isFullScreen()) {
      ensureLivingRoomFullscreen(win);
    }
    return;
  }

  void applyOsGuideSuppressors();
  // Soft FG only — no AOT / no unconditional FS poke (Settings taskbar peek).
  guideOwnership?.ignoreNextMinimize(open ? 2_500 : 900);

  if (open) {
    softHoldThenDismissShellStealers();
    try {
      win.setIgnoreMouseEvents(false);
      win.setFocusable(true);
    } catch {
      /* best-effort */
    }
    restoreVexisShellSoft(); // pragma: allowlist secret
    return;
  }

  restoreVexisShellSoft(); // pragma: allowlist secret
  clearShellAlwaysOnTop(win);
  softHoldThenDismissShellStealers();
}

/**
 * Shell Guide reclaim: soft OS focus + ensure the left Guide Menu flyout.
 * Renderer maps `open-guide` → GuideMenuFlyout (not SystemPowerMenu).
 * Focused shell: zero Z-order + IPC pad wake (match Y).
 */
function requestOpenGuide(): void {
  // In-game / Play handoff: overlay path only — never shell left Menu.
  if (
    (isEmulatorRunning() && !isEmulatorQuitting()) ||
    isPlayHandoffActive()
  ) {
    void openInGameGuideAsync("toggle");
    return;
  }
  const win = mainWindow;
  const focused =
    win && !win.isDestroyed() && win.isFocused() && !win.isMinimized();
  if (focused) {
    void applyOsGuideSuppressors();
    wakeShellPadQuiet("guide");
    if (!isUserWindowed() && !win.isFullScreen()) {
      ensureLivingRoomFullscreen(win);
    }
  } else {
    softHoldThenDismissShellStealers();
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

function overlayStealerRefocusHwnd(): string | null {
  // While Guide is open and the user parked FG on another app (Cursor / chat),
  // still dismiss Game Bar / Steam — but do not SetForeground the overlay.
  if (
    !shouldRefocusOverlayAfterStealerDismiss({
      userYieldedFocus: Boolean(gameOverlay?.hasUserYieldedFocus?.()),
    })
  ) {
    return null;
  }
  return resolveGuideStealerRefocusHwnd({
    emulating: true,
    overlayHwnd: overlayHwndForStealers(),
    shellHwnd: null,
    raHwnd: cachedRaWindow?.hwnd ?? null,
  });
}

function fightGuideStealers(): void {
  // Live provider so later burst ticks still refocus after prewarm/show.
  // Coalesced inside dismissOsGuideStealersBurst — safe to call from XInput
  // + open + onShown without forking overlapping PowerShell storms.
  // Prefer overlay HWND; fall back to RA so Start dismiss does not leave
  // Explorer/desktop FG on a second monitor (0.2.87).
  // When Guide already owns FG: dismiss Start/Search only — SetForeground
  // every edge re-opened Win11 Start on the primary (0.2.128 dogfood).
  const w = gameOverlay?.getWindow();
  const overlayOwnsFg = Boolean(
    gameOverlay?.isVisible() && w && !w.isDestroyed() && w.isFocused(),
  );
  dismissOsGuideStealersBurst({
    overlayHwnd: overlayOwnsFg
      ? null
      : () => overlayStealerRefocusHwnd(),
    noShow: true,
  });
}

/**
 * After overlay Save/Load (NCI): dismiss Start/Search without Z-order thrash.
 * 0.2.128 still leaked Start because skip-show reclaim still did AOT/moveTop/
 * BringWindowToTop (Jacob Friends / OSK dogfood).
 */
function reassertOverlayForegroundQuiet(): void {
  if (!gameOverlay?.isVisible()) return;
  // Close Start/Search only — never SetForeground HWND from stealer dismiss.
  dismissOsGuideStealersOnce({
    overlayHwnd: null,
    noShow: true,
  });
  const w = gameOverlay.getWindow();
  if (!w || w.isDestroyed() || w.isFocused()) return;
  forceForegroundWindow(w, {
    skipElectronShow: true,
    quiet: true,
    alwaysOnTop: false,
  });
}

/** While overlay is up, keep Steam/Game Bar suppressed past the timed burst. */
let stealerWatchdog: ReturnType<typeof setInterval> | null = null;

/** Slow watchdog — 280ms EnumWindows PowerShell spun N64 into lag/freeze. */
const STEALER_WATCHDOG_MS = 1400;

/**
 * Keep RetroArch PAUSED while Guide is open. Session cfg sets
 * pause_nonactive=false so FG steal alone does not freeze the core — NCI
 * pause is the only pad isolation. Netplay / races can bounce back to
 * PLAYING; re-assert so D-pad cannot dual-drive overlay + in-game menu.
 */
let pauseHoldWatchdog: ReturnType<typeof setInterval> | null = null;
/** Solo: 400ms is enough. Host Co-Op still races PLAYING faster — poll harder. */
const PAUSE_HOLD_WATCHDOG_MS = 400;
const PAUSE_HOLD_WATCHDOG_NETPLAY_MS = 220;

function stopStealerWatchdog(): void {
  if (stealerWatchdog) {
    clearInterval(stealerWatchdog);
    stealerWatchdog = null;
  }
}

function stopPauseHoldWatchdog(): void {
  if (pauseHoldWatchdog) {
    clearInterval(pauseHoldWatchdog);
    pauseHoldWatchdog = null;
  }
}

function startStealerWatchdog(): void {
  stopStealerWatchdog();
  stealerWatchdog = setInterval(() => {
    if (!gameOverlay?.isVisible() || !isEmulatorRunning()) {
      stopStealerWatchdog();
      return;
    }
    // While Guide already owns FG: dismiss Start/Search only — SetForeground
    // every 1.4s was re-opening Win11 Start on the primary (0.2.128 dogfood).
    const w = gameOverlay.getWindow();
    const overlayOwnsFg = Boolean(w && !w.isDestroyed() && w.isFocused());
    dismissOsGuideStealersOnce({
      overlayHwnd: overlayOwnsFg
        ? null
        : () => overlayStealerRefocusHwnd(),
      noShow: true,
    });
  }, STEALER_WATCHDOG_MS);
}

function overlayIsolateOpts(): { netplay?: boolean } {
  return { netplay: Boolean(getActiveEmulatorSession()?.netplay) };
}

function startPauseHoldWatchdog(): void {
  stopPauseHoldWatchdog();
  // Netplay: spectate latch is one-shot — poll just re-asserts no-op.
  // Solo: heal PAUSE if status bounced PLAYING.
  const intervalMs = getActiveEmulatorSession()?.netplay
    ? PAUSE_HOLD_WATCHDOG_NETPLAY_MS
    : PAUSE_HOLD_WATCHDOG_MS;
  pauseHoldWatchdog = setInterval(() => {
    if (!gameOverlay?.isVisible() || !isEmulatorRunning() || isEmulatorQuitting()) {
      stopPauseHoldWatchdog();
      return;
    }
    void pauseRetroArchForOverlay(overlayIsolateOpts());
  }, intervalMs);
}

/**
 * Fail closed: if we claimed overlay pause but the Guide UI is not up,
 * unpause and return pad focus to RetroArch.
 */
async function failClosedGuideOpen(): Promise<void> {
  stopStealerWatchdog();
  stopPauseHoldWatchdog();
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
    // Launch handoff / kill race: fight Start stealers only — never shell Menu.
    if (isPlayHandoffActive() || isEmulatorQuitting()) {
      fightGuideStealers();
      const pid = getActiveEmulatorSession()?.pid;
      if (pid) focusProcessWindows(pid);
      return;
    }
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
      stopPauseHoldWatchdog();
      // Chord close — restore RA FG before hide; onHidden unpauses + settles.
      forceForegroundHwnd(cachedRaWindow?.hwnd ?? null);
      gameOverlay.hide();
      return;
    }
  }

  // Already open after a steal — light reassert only. Must NOT wipe nested
  // Save/Load/Friends (game-overlay sync path) or restart focus/PS storms.
  if (mode === "ensure" && gameOverlay?.isVisible()) {
    // Guide chord / stealer ensure clears intentional other-app yield.
    gameOverlay.clearUserYieldedFocus?.();
    gameOverlay.show(currentOverlayState(), {
      gameWindowBounds: cachedRaWindow?.bounds ?? null,
      focusMode: "light",
    });
    void syncConvexAuthShellToOverlay({
      shell: mainWindow,
      overlay: gameOverlay?.getWindow() ?? null,
    });
    dismissSteamBigPictureWindows({
      refocusHwnd: overlayStealerRefocusHwnd(),
    });
    if (!stealerWatchdog) startStealerWatchdog();
    if (!pauseHoldWatchdog) startPauseHoldWatchdog();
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

    // Bridge Convex Auth shell → overlay so Friends DMs work when the two
    // windows do not share localStorage (dev localhost vs 127.0.0.1).
    void syncConvexAuthShellToOverlay({
      shell: mainWindow,
      overlay: gameOverlay?.getWindow() ?? null,
    });

    startStealerWatchdog();
    startPauseHoldWatchdog();
    // Dismiss Start/Steam only — show() already did one strong FG. Another
    // SetForeground/BringWindowToTop here flashed the blade a few times
    // before it settled (Jacob 0.2.129 retest).
    dismissOsGuideStealersOnce({
      overlayHwnd: null,
      noShow: true,
    });

    await pauseRetroArchForOverlay(overlayIsolateOpts());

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
  stopPauseHoldWatchdog();
  // Kick RA FG before hide settles — onHidden repeats HWND + NCI unpause.
  forceForegroundHwnd(cachedRaWindow?.hwnd ?? null);
  gameOverlay?.hide();
}

function registerGuideShortcut(): void {
  if (guideShortcutRegistered) return;
  const ok = globalShortcut.register(GUIDE_EXIT.electronAccelerator, () => {
    if (isEmulatorQuitting()) return;
    if (isEmulatorRunning() || isPlayHandoffActive()) {
      // Overlay / handoff — never shell Menu (0.2.87).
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
    // Play owns the display — drop shell Guide AOT so RA can take the foreground.
    releaseLivingRoomFsHold();
    // Suppress shell minimize→Guide reclaim while we yield to RetroArch.
    guideOwnership?.ignoreNextMinimize(20_000);
    // Keep handoff gate until RA FG settle finishes (Guide → Start race).
    armPlayHandoff(12_000);
    if (mainWindow && !mainWindow.isDestroyed()) {
      // Quit-via-Guide → Play: shell was reclaimed FS/FG and RA stayed behind
      // the taskbar (broken since ≤0.2.60). Yield the shell so RA can paint.
      // Also survives external focus steal (other apps / toasts blinking the
      // taskbar) — we keep re-claiming RA FG below, not blame-only env.
      clearShellAlwaysOnTop(mainWindow);
      try {
        if (!mainWindow.isMinimized()) mainWindow.minimize();
      } catch {
        /* ignore */
      }
    }
    mainWindow?.webContents.send("emulator:session", event);
    // Boot activity so mid-play harvest can run before the first PAD edge.
    noteMidPlayPadActivity();
    // Warm stealer PS immediately so first Guide does not pay Add-Type cost.
    prewarmOsGuideStealers();
    // Pre-warm overlay HWND + cache RA bounds before first Guide (P0-5).
    void (async () => {
      // Robust RA reclaim: dense focus + FG probe. External apps (Cursor Cloud
      // Agent / Grok Build / Windows toasts) can steal FG mid-handoff — keep
      // retrying until RetroArch owns foreground or the session ends.
      const schedule = [
        { at: 0, cache: false, dismiss: true },
        { at: 150, cache: false, dismiss: false },
        { at: 400, cache: true, dismiss: true },
        { at: 900, cache: false, dismiss: false },
        { at: 1600, cache: true, dismiss: true },
        { at: 2800, cache: false, dismiss: false },
        { at: 4500, cache: false, dismiss: true },
      ] as const;
      let elapsed = 0;
      for (const pass of schedule) {
        const wait = pass.at - elapsed;
        if (wait > 0) await sleepMs(wait);
        elapsed = pass.at;
        if (!isEmulatorRunning() || isEmulatorQuitting()) return;
        dismissSteamBigPictureWindows({ refocusHwnd: null });
        if (pass.dismiss) {
          dismissOsGuideStealersOnce({
            overlayHwnd: () =>
              resolveGuideStealerRefocusHwnd({
                emulating: true,
                overlayHwnd: overlayHwndForStealers(),
                shellHwnd: null,
                raHwnd: cachedRaWindow?.hwnd ?? null,
              }),
          });
        }
        focusProcessWindows(event.pid);
        if (pass.cache) {
          await refreshRaWindowCache(event.pid);
          prewarmGuideOverlay();
        }
        // If something else still owns FG, poke RA again immediately.
        if (!(await isProcessForeground(event.pid))) {
          focusProcessWindows(event.pid);
        }
      }
      prewarmOsGuideStealers();
      clearPlayHandoff();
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
    // v0.2.69-class: hard shell reclaim only — no sticky FS poke after Close.
    restoreVexisShell();
    clearPlayHandoff();
    // Close/Quit returns to game detail without shell Guide Menu (0.2.87).
    mainWindow?.webContents.send("emulator:session", {
      ...event,
      openGuide: false,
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
    // One AOT pulse + one FG steal on boot only (no claimShell retry storm /
    // no blur reclaim — dual-mon Cursor fight after 0.2.83).
    mainWindow.show();
    applyFullscreenOnLaunch(mainWindow, wantFullscreen);
    forceForegroundWindow(mainWindow, {
      alwaysOnTop: false,
      restoreIfMinimized: false,
    });
    stealAppFocus();
    pulseShellAlwaysOnTop(mainWindow);
    try {
      if (!mainWindow.webContents.isDestroyed()) {
        mainWindow.webContents.send("shell:focus-restored", {
          reason: "launch",
        });
      }
    } catch {
      /* ignore */
    }
  });

  mainWindow.on("enter-full-screen", () => {
    mainWindow?.webContents.send("display:fullscreen-changed", true);
  });

  mainWindow.on("leave-full-screen", () => {
    // v0.2.69-class: notify only — do not sticky-reclaim (F11 must stick windowed).
    mainWindow?.webContents.send("display:fullscreen-changed", false);
    shellLeftFullscreenAt = Date.now();
    // Mid paint-kick (GPU blink off→on) — ignore recover storms.
    if (Date.now() < fsPaintKickUntil) return;
  });

  // Blur: yield AOT so second-monitor apps keep Z-order. Never reclaim
  // focus / show / AOT here (taskbar flash fight with Cursor / Grok Build).
  mainWindow.on("blur", () => {
    shellBlurredAt = Date.now();
    clearShellAlwaysOnTop(mainWindow);
  });
  // Minimize→restore can freeze Chromium (white + busy cursor). Recover paint
  // only on restore/unresponsive — not on every focus flap (dual-mon).
  // Windowed leave still recovers: FS blink is gated; hard reload is not.
  mainWindow.on("restore", () => {
    if (!shouldRecoverHungRenderer()) return;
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
    // Do NOT skip when isUserWindowed — that left 0.2.122 dogfood permanently
    // Not Responding on Who's Playing (busy cursor / blue spinner, no recover).
    if (!shouldRecoverHungRenderer()) return;
    recoverShellAfterTaskbarActivate("restore");
  });

  mainWindow.webContents.on("before-input-event", (event, input) => {
    if (!mainWindow) return;
    if (input.type !== "keyDown") return;

    // F11 remains a keyboard-only power-user toggle (not advertised in chrome).
    // Escape must NOT leave fullscreen — Back is handled in the renderer UI.
    if (input.key === "F11") {
      event.preventDefault();
      // Leave: AOT false + restoreBounds + never minimize. Enter: clear windowed.
      setUserFullscreen(mainWindow, !mainWindow.isFullScreen());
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
    setUserFullscreen(mainWindow, Boolean(value));
    return mainWindow.isFullScreen();
  });

  ipcMain.handle("display:toggle-fullscreen", () => {
    if (!mainWindow) return false;
    setUserFullscreen(mainWindow, !mainWindow.isFullScreen());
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
        // Settings Living Room toggle — same leave/enter path as F11 (bounds,
        // never minimize; soft-ensure honors intent afterward).
        setUserFullscreen(mainWindow, Boolean(next.fullscreenOnLaunch));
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
          void rescanLibraryFolders();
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

  /**
   * Live HKCU UseNexusForGameBarEnabled + ownership (Settings -> Controllers).
   * No UAC -- HKCU only. Does not change dual-mon blur / setKiosk rules.
   */
  ipcMain.handle(
    "system:get-gamebar-guide-hook",
    async (): Promise<
      GameBarGuideHookStatus & { ownershipOn: boolean }
    > => {
      const status = await getGameBarGuideHookStatus();
      const ownershipOn = loadSettings().vexisOwnsGuide !== false; // pragma: allowlist secret
      return { ...status, ownershipOn };
    },
  );

  /**
   * Claim / release Guide from Xbox Game Bar.
   * enabled === true: ownership on (nexus DWORD 0 + XInput poll).
   * enabled === false: restore prior nexus / stop ownership.
   * Wired through the existing owns-Guide settings key - not a parallel registry-only path.
   */
  ipcMain.handle(
    "system:set-gamebar-guide-hook",
    async (
      _e,
      enabled: boolean,
    ): Promise<GameBarGuideHookStatus & { ownershipOn: boolean }> => {
      const next = saveSettings({ vexisOwnsGuide: Boolean(enabled) }); // pragma: allowlist secret
      guideOwnership?.setEnabled(next.vexisOwnsGuide); // pragma: allowlist secret
      const status = await getGameBarGuideHookStatus();
      return { ...status, ownershipOn: next.vexisOwnsGuide !== false }; // pragma: allowlist secret
    },
  );

  /**
   * Controllers conflict badge — steam.exe running + HKCU Guide suppress.
   * TTL-cached tasklist (not a hot poll). No dual-mon / setKiosk changes.
   */
  ipcMain.handle(
    "system:get-guide-conflicts",
    async (): Promise<GuideConflictsStatus> => getGuideConflictsStatus(),
  );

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
    // Guide may have entered spectate for pad isolation — Pass owns the next
    // F9 toggle, so clear our latch before hide or Resume would flip twice.
    clearOverlaySpectateLatch();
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

  /** Overlay asks main to re-push shell Convex Auth (Friends / DM cold open). */
  ipcMain.handle("overlay:pull-convex-auth", async () => {
    return syncConvexAuthShellToOverlay({
      shell: mainWindow,
      overlay: gameOverlay?.getWindow() ?? null,
    });
  });

  ipcMain.handle(
    "overlay:notify-medal",
    (_e, payload: OverlayMedalToastPayload) => {
      if (!payload || typeof payload !== "object") return false;
      const overlayVisible = gameOverlay?.isVisible() ?? false;
      // Guide open → toast IPC only (no peek / no OS notification duplicate).
      if (overlayVisible) {
        return forwardOverlayMedalToast(gameOverlay?.getWindow(), payload);
      }
      // Guide closed mid-play: toast-only peek (no RA pause, no Guide chrome).
      // Skip OS Notification while emulating — it steals FG / flashes taskbar
      // and made medal awards feel like a Guide open (dogfood 2026-12-11).
      const peekOk =
        gameOverlay?.showMedalToastPeek({
          gameWindowBounds: cachedRaWindow?.bounds ?? null,
          medal: payload,
        }) ?? false;
      if (!peekOk && !isEmulatorRunning()) {
        showOsMedalNotification(payload);
      }
      return peekOk || forwardOverlayMedalToast(gameOverlay?.getWindow(), payload);
    },
  );


  ipcMain.handle("overlay:show", async () => {
    if (!isEmulatorRunning()) {
      if (isPlayHandoffActive() || isEmulatorQuitting()) {
        fightGuideStealers();
        return false;
      }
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
    // Dual-mon: Close can leave Win11 Start on the other display (nexus-off
    // Guide / FG flap). Dismiss Start/Search with shell HWND — NOSHOW so we
    // do not SW_RESTORE out of living-room FS.
    dismissOsGuideStealersBurst({
      overlayHwnd: shellMainHwnd,
      noShow: true,
    });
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
    const result = await saveActiveStateSlot(
      typeof slot === "number" ? slot : 0,
    );
    // Memory Card Full candidate — shell awards only; no Convex call here.
    if (result.ok && result.slots?.length) {
      const filled = new Set(
        result.slots
          .filter((s) => s.exists && s.slot >= 0 && s.slot <= 2)
          .map((s) => s.slot),
      );
      if (filled.has(0) && filled.has(1) && filled.has(2)) {
        const win = mainWindow;
        if (win && !win.isDestroyed()) {
          win.webContents.send("shell:medal-candidate", {
            medalId: "sys_memory_card_full",
          });
        }
      }
    }
    // NCI save can briefly yield FG → dual-mon Start; reclaim without show().
    reassertOverlayForegroundQuiet();
    return result;
  });

  ipcMain.handle("overlay:load-state", async (_e, slot: number) => {
    const result = await loadActiveStateSlot(
      typeof slot === "number" ? slot : 0,
    );
    reassertOverlayForegroundQuiet();
    return result;
  });

  ipcMain.handle("shell:quit-app", async () => {
    guideOwnership?.ignoreNextMinimize();
    // Always attempt kill — isEmulatorRunning can be false while RA still lives.
    await quitActiveEmulator("quit");
    app.quit();
    return true;
  });

  ipcMain.handle("shell:get-version", () => app.getVersion());

  /** Dogfood diagnosis — userData/logs/fail.log under branded APPDATA (no Sentry). */
  ipcMain.handle("shell:fail-log-path", () => getFailLogPath());
  ipcMain.handle(
    "shell:fail-log-append",
    (
      _e,
      payload: { source?: string; message?: string; detail?: string } | null,
    ) => {
      const source =
        payload && typeof payload.source === "string" && payload.source.trim()
          ? payload.source.trim().slice(0, 32)
          : "renderer";
      const message =
        payload && typeof payload.message === "string"
          ? payload.message
          : "renderer event";
      appendFailLog(source, message, payload?.detail);
      return true;
    },
  );
  ipcMain.handle("shell:fail-log-reveal", async () => revealFailLogFolder());

  /**
   * Renderer asks for OS/webContents focus after boot → Who's Playing (or auth).
   * Without this, Chromium Gamepad stays dead until a mouse click into the window.
   */
  ipcMain.on("guide:shell-menu", (_e, open: unknown) => {
    setShellGuideMenuHold(Boolean(open));
  });

  ipcMain.handle("shell:claim-focus", () => {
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

  // Async + yield — sync readFileSync blocked Electron main during shell
  // mount / refresh and delayed every other IPC (app-wide lag / NR amplifier).
  ipcMain.handle("library:list", async (): Promise<LocalGame[]> => {
    await new Promise<void>((resolve) => setImmediate(resolve));
    return loadLibrary();
  });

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

  ipcMain.handle("library:remove", (_e, gameId: string) => {
    const id = String(gameId || "").trim();
    if (id) cancelScrapesForGameIds([id]);
    const next = removeGame(id);
    broadcastLibrary(next);
    return next;
  });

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
          | "raHashCompatibility"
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
      armPlayHandoff(180_000);
      // Stop shell FS poke / AOT before spawn — otherwise the Close-game
      // reclaim burst keeps setFullScreen(true) on the shell while RetroArch
      // initializes video (heavy cores go black; light cores often win).
      releaseLivingRoomFsHold();
      clearShellAlwaysOnTop(mainWindow);
      try {
        const result = await launchGame(gameRef, netplay ?? null, playOpts ?? null);
        // Keep suppress briefly after return so stable-spawn focus settle is quiet.
        guideOwnership?.ignoreNextMinimize(result.ok ? 8_000 : 2_000);
        if (result.ok) armPlayHandoff(12_000);
        else clearPlayHandoff();
        return result;
      } catch (err) {
        guideOwnership?.ignoreNextMinimize(2_000);
        clearPlayHandoff();
        throw err;
      }
    },
  );

  ipcMain.handle(
    "library:join-netplay",
    async (_e, input: JoinNetplaySessionInput) => {
      guideOwnership?.ignoreNextMinimize(180_000);
      armPlayHandoff(180_000);
      releaseLivingRoomFsHold();
      clearShellAlwaysOnTop(mainWindow);
      try {
        const result = await joinNetplaySession(input);
        guideOwnership?.ignoreNextMinimize(result.ok ? 8_000 : 2_000);
        if (result.ok) armPlayHandoff(12_000);
        else clearPlayHandoff();
        return result;
      } catch (err) {
        guideOwnership?.ignoreNextMinimize(2_000);
        clearPlayHandoff();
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
    async (
      _e,
      gameId: string,
      opts?: { replace?: boolean } | null,
    ) => {
      const replace = Boolean(opts && opts.replace);
      const game = await ensureLocalBannerForGame(gameId, {
        replace,
      });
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

  ipcMain.handle("library:clear-custom-cover", (_e, gameId: string) => {
    const game = clearCustomCover(gameId);
    if (!game) {
      return {
        ok: false as const,
        message: "Could not clear cover.",
        game: null,
      };
    }
    // Soft re-scrape when no remote remains so default art can return.
    if (!(game.coverRemoteUrl || "").trim()) {
      enqueueGameScrape(game.id);
    }
    return { ok: true as const, game };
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
  setupAutoUpdater(() => mainWindow, () => reclaimShellAfterUpdaterDismiss());
  registerGuideShortcut();
  syncLibraryFolderWatches();
  // Auto-scan watched folders on boot (first-run / userData migrate) so the
  // shelf fills without requiring Library → Refresh. Hash-free scan is cheap.
  {
    const folders = loadSettings().libraryFolders;
    if (folders.length > 0) {
      setImmediate(() => {
        void rescanLibraryFolders().catch(() => {
          enqueueMissingScrapes(48);
        });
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
      if (!pauseHoldWatchdog) startPauseHoldWatchdog();
      void pauseRetroArchForOverlay(overlayIsolateOpts());
    },
    onHidden: () => {
      stopStealerWatchdog();
      stopPauseHoldWatchdog();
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
        // Restore FG to RetroArch immediately — mouse-click-to-unpause meant
        // focus never returned on Guide close (pause_nonactive / FG race).
        forceForegroundHwnd(raHwnd);
        if (session?.pid) {
          focusProcessWindows(session.pid);
        }
        // Close residual Quick Menu + drive toward PLAYING.
        await resumeRetroArchAfterOverlay();
        noteMidPlayPadActivity();
        if (isEmulatorQuitting() || !isEmulatorRunning()) return;
        // Keep Steam BPM minimized — refocus RA (not shell) after minimize.
        dismissSteamBigPictureWindows({ refocusHwnd: raHwnd });
        // Short RA focus settle — cached HWND first, then PID enum fallback.
        for (const ms of [0, RESUME_FOCUS_DELAY_MS, 450] as const) {
          setTimeout(() => {
            if (isEmulatorQuitting() || !isEmulatorRunning()) return;
            const hwnd = cachedRaWindow?.hwnd ?? raHwnd;
            forceForegroundHwnd(hwnd);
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
    isPlayHandoff: () => isPlayHandoffActive(),
    raHwndProvider: () => cachedRaWindow?.hwnd ?? null,
    onGuideWhileEmulating: (reason) => {
      if (isEmulatorQuitting()) return;
      // Overlay only — never restoreShell / open-guide on the main window.
      openInGameGuide(reason === "steal" ? "ensure" : "toggle");
    },
  });
  guideOwnership.setOverlayHwndProvider(() => overlayHwndForStealers());

  // Global F11 as backup when window focus quirks on some hosts.
  globalShortcut.register("F11", () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    setUserFullscreen(mainWindow, !mainWindow.isFullScreen());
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
  flushLibraryDiskNow();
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
