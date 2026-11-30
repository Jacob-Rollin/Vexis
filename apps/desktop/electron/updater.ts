import { app, BrowserWindow, ipcMain } from "electron";
import { autoUpdater } from "electron-updater";

const FEED = {
  provider: "github" as const,
  owner: "Jacob-Rollin",
  repo: "vexis",
};

/** Quiet re-check while the console is open (living-room / always-on). */
const INTERVAL_MS = 4 * 60 * 60 * 1000; // 4 hours

/**
 * Quiet GitHub Releases auto-update for packaged builds only.
 * Dev / unpackaged skips entirely.
 *
 * Releases must be **published** (not left as draft) for electron-updater to
 * see `latest.yml` + NSIS. Unsigned dogfood matches electron-builder
 * (`signAndEditExecutable: false`) — prefer the NSIS install over portable.
 */
export function setupAutoUpdater(getMainWindow: () => BrowserWindow | null) {
  if (!app.isPackaged) {
    return;
  }

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
  // GitHub provider; no code-signing gate for private unsigned NSIS dogfood.
  autoUpdater.setFeedURL(FEED);

  const send = (channel: string, payload?: unknown) => {
    const win = getMainWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send(channel, payload);
    }
  };

  const checkQuiet = () => {
    void autoUpdater.checkForUpdates().catch((err: Error) => {
      send("updater:error", { message: err.message });
    });
  };

  autoUpdater.on("update-available", (info) => {
    send("updater:available", {
      version: info.version,
      releaseNotes: info.releaseNotes ?? null,
    });
  });

  autoUpdater.on("update-not-available", () => {
    // Quiet — no UI when already current
  });

  autoUpdater.on("download-progress", (progress) => {
    send("updater:progress", {
      percent: progress.percent,
      transferred: progress.transferred,
      total: progress.total,
    });
  });

  autoUpdater.on("update-downloaded", (info) => {
    send("updater:downloaded", { version: info.version });
  });

  autoUpdater.on("error", (err) => {
    send("updater:error", { message: err?.message ?? String(err) });
  });

  ipcMain.handle("updater:download", async () => {
    await autoUpdater.downloadUpdate();
    return true;
  });

  ipcMain.handle("updater:install", () => {
    // Confirm happens in the renderer (controller-friendly toast).
    autoUpdater.quitAndInstall(false, true);
    return true;
  });

  ipcMain.handle("updater:dismiss", () => true);

  ipcMain.handle("updater:check", () => {
    checkQuiet();
    return true;
  });

  // Quiet check shortly after launch so the window is ready for IPC
  setTimeout(checkQuiet, 2500);
  setInterval(checkQuiet, INTERVAL_MS);
}
