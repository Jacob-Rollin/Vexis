import { app, BrowserWindow, ipcMain } from "electron";
import { autoUpdater, NsisUpdater } from "electron-updater";
import {
  DOGFOOD_MIN_VERSION,
  isPortableBuild,
  shouldForceUpdate,
} from "./updater-policy";

/** Match GitHub canonical owner/repo casing (public Jacob-Rollin/Vexis). */
const FEED = {
  provider: "github" as const,
  owner: "Jacob-Rollin",
  repo: "Vexis",
  // Stable channel → latest.yml on the GitHub "latest" release only.
  channel: "latest" as const,
};

/** Quiet re-check while the console is open (living-room / always-on). */
const INTERVAL_MS = 4 * 60 * 60 * 1000; // 4 hours

let updaterStarted = false;
/** True while a force (below dogfood floor) update is in flight. */
let forcePending = false;

function registerStubHandlers(
  getMainWindow: () => BrowserWindow | null,
  reason: string,
  onDismiss?: () => void,
) {
  ipcMain.handle("updater:check", () => {
    const win = getMainWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send("updater:error", { message: reason });
    }
    return false;
  });
  ipcMain.handle("updater:download", async () => false);
  ipcMain.handle("updater:install", () => false);
  ipcMain.handle("updater:dismiss", () => {
    try {
      onDismiss?.();
    } catch {
      /* best-effort */
    }
    return true;
  });
  ipcMain.handle("updater:get-info", () => ({
    version: app.getVersion(),
    portable: isPortableBuild(),
    packaged: app.isPackaged,
    dogfoodMinVersion: DOGFOOD_MIN_VERSION,
    channel: "latest",
    forcePending: false,
  }));
}

/**
 * Quiet GitHub Releases auto-update for packaged **NSIS** builds only.
 * Dev / unpackaged skips entirely. Portable skips (no NSIS install path).
 *
 * Releases must be **published** (not left as draft) for electron-updater to
 * see `latest.yml` + NSIS. Unsigned dogfood matches electron-builder
 * (`signAndEditExecutable: false`) — prefer the NSIS install over portable.
 *
 * Feed: GitHub `Jacob-Rollin/Vexis` · channel `latest` · no Authenticode gate.
 *
 * Latest-only (no intermediate chain):
 * - checkForUpdates reads GitHub `/releases/latest` + that tag's `latest.yml`
 *   (one version — e.g. 0.2.21 → 0.2.24 in a single hop, never 22 then 23).
 * - NSIS differential uses old+new *.blockmap to patch toward that one target;
 *   on failure it falls back to a full download of the same latest installer.
 * - Portable builds do not follow this path.
 */
export function setupAutoUpdater(
  getMainWindow: () => BrowserWindow | null,
  /** Soft-ensure exclusive FS after toast dismiss (boot FG race). */
  onDismiss?: () => void,
) {
  // Single updater instance — main must not call this twice.
  if (updaterStarted) return;
  updaterStarted = true;

  if (!app.isPackaged) {
    registerStubHandlers(
      getMainWindow,
      "Update checks run only in packaged NSIS installs (not portable / not `pnpm dev`).",
      onDismiss,
    );
    return;
  }

  if (isPortableBuild()) {
    registerStubHandlers(
      getMainWindow,
      "Portable builds do not auto-update. Install the NSIS build (Vexis-*-win-x64.exe) and quit this portable copy so only one Vexis hits Appwrite.",
      onDismiss,
    );
    return;
  }

  autoUpdater.autoDownload = false;
  // App-quit path already installs silently (BaseUpdater.install(true, …)).
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowPrerelease = false;
  autoUpdater.allowDowngrade = false;
  // Notes for toast only — do not pull multi-version changelog payloads as installs.
  autoUpdater.fullChangelog = false;
  // We ship classic NSIS (not nsis-web); skip web-installer package side paths.
  autoUpdater.disableWebInstaller = true;
  autoUpdater.channel = "latest";
  // Differential toward the single latest target (needs *.blockmap on releases).
  // Never installs intermediate versions — only speeds the jump to latest.yml.
  autoUpdater.disableDifferentialDownload = false;
  // Unsigned Phase 1 dogfood — skip Authenticode publisher match (null = OK).
  if (autoUpdater instanceof NsisUpdater) {
    autoUpdater.verifyUpdateCodeSignature = async () => null;
  }
  // Explicit feed (also baked into resources/app-update.yml at pack time).
  autoUpdater.setFeedURL(FEED);

  const send = (channel: string, payload?: unknown) => {
    const win = getMainWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send(channel, payload);
    }
  };

  const checkQuiet = () => {
    void autoUpdater.checkForUpdates().catch((err: Error) => {
      console.error("[updater] check failed:", err.message);
      send("updater:error", { message: err.message });
    });
  };

  autoUpdater.on("update-available", (info) => {
    const force = shouldForceUpdate({
      currentVersion: app.getVersion(),
      availableVersion: info.version,
    });
    forcePending = force;
    send("updater:available", {
      version: info.version,
      releaseNotes: info.releaseNotes ?? null,
      force,
      dogfoodMinVersion: DOGFOOD_MIN_VERSION,
    });
  });

  autoUpdater.on("update-not-available", (info) => {
    forcePending = false;
    send("updater:not-available", {
      version: info?.version ?? app.getVersion(),
    });
  });

  autoUpdater.on("download-progress", (progress) => {
    send("updater:progress", {
      percent: progress.percent,
      transferred: progress.transferred,
      total: progress.total,
    });
  });

  autoUpdater.on("update-downloaded", (info) => {
    const force = shouldForceUpdate({
      currentVersion: app.getVersion(),
      availableVersion: info.version,
    });
    forcePending = force;
    send("updater:downloaded", {
      version: info.version,
      force,
      dogfoodMinVersion: DOGFOOD_MIN_VERSION,
    });
  });

  autoUpdater.on("error", (err) => {
    console.error("[updater] error:", err?.message ?? err);
    send("updater:error", { message: err?.message ?? String(err) });
  });

  ipcMain.handle("updater:download", async () => {
    await autoUpdater.downloadUpdate();
    return true;
  });

  ipcMain.handle("updater:install", () => {
    // Renderer "Restart & install" calls this immediately (no second confirm).
    // isSilent=true → NSIS /S (no assisted wizard UI). isForceRunAfter=true
    // relaunches Vexis after the quiet update. Prior false/true showed the full
    // oneClick:false installer pages on every in-app "Restart & install".
    autoUpdater.quitAndInstall(true, true);
    return true;
  });

  ipcMain.handle("updater:dismiss", () => {
    // Below dogfood floor — refuse soft-dismiss so old clients keep thrashing.
    if (forcePending) return false;
    // Jacob: cancel updater toast often leaves taskbar chrome until shell click.
    try {
      onDismiss?.();
    } catch {
      /* best-effort */
    }
    return true;
  });

  ipcMain.handle("updater:check", () => {
    checkQuiet();
    return true;
  });

  ipcMain.handle("updater:get-info", () => ({
    version: app.getVersion(),
    portable: false,
    packaged: true,
    dogfoodMinVersion: DOGFOOD_MIN_VERSION,
    channel: "latest",
    forcePending,
  }));

  // Quiet check shortly after launch so the window is ready for IPC
  setTimeout(checkQuiet, 2500);
  setInterval(checkQuiet, INTERVAL_MS);
}
