import { app, BrowserWindow, ipcMain } from "electron";
import { autoUpdater } from "electron-updater";

const FEED = {
  provider: "github" as const,
  owner: "Jacob-Rollin",
  repo: "retro-gaming-ui",
};

/**
 * Quiet GitHub Releases auto-update for packaged builds only.
 * Dev / unpackaged skips entirely.
 */
export function setupAutoUpdater(getMainWindow: () => BrowserWindow | null) {
  if (!app.isPackaged) {
    return;
  }

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.setFeedURL(FEED);

  const send = (channel: string, payload?: unknown) => {
    const win = getMainWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send(channel, payload);
    }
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
    autoUpdater.quitAndInstall(false, true);
    return true;
  });

  ipcMain.handle("updater:dismiss", () => true);

  // Quiet check shortly after launch so the window is ready for IPC
  setTimeout(() => {
    void autoUpdater.checkForUpdates().catch((err: Error) => {
      send("updater:error", { message: err.message });
    });
  }, 2500);
}
