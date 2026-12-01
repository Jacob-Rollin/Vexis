import { app, BrowserWindow, ipcMain } from "electron";
import { autoUpdater, NsisUpdater } from "electron-updater";

/** Match GitHub canonical owner/repo casing (public Jacob-Rollin/Vexis). */
const FEED = {
  provider: "github" as const,
  owner: "Jacob-Rollin",
  repo: "Vexis",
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
 *
 * Feed: GitHub `Jacob-Rollin/Vexis` · channel `latest` · no Authenticode gate.
 */
export function setupAutoUpdater(getMainWindow: () => BrowserWindow | null) {
  if (!app.isPackaged) {
    ipcMain.handle("updater:check", () => {
      const win = getMainWindow();
      if (win && !win.isDestroyed()) {
        win.webContents.send("updater:error", {
          message:
            "Update checks run only in packaged NSIS installs (not portable / not `pnpm dev`).",
        });
      }
      return false;
    });
    ipcMain.handle("updater:download", async () => false);
    ipcMain.handle("updater:install", () => false);
    ipcMain.handle("updater:dismiss", () => true);
    return;
  }

  autoUpdater.autoDownload = false;
  // App-quit path already installs silently (BaseUpdater.install(true, …)).
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowPrerelease = false;
  autoUpdater.allowDowngrade = false;
  autoUpdater.channel = "latest";
  // Keep differential NSIS downloads (needs *.blockmap on the GitHub Release).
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
    send("updater:available", {
      version: info.version,
      releaseNotes: info.releaseNotes ?? null,
    });
  });

  autoUpdater.on("update-not-available", (info) => {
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
    send("updater:downloaded", { version: info.version });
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

  ipcMain.handle("updater:dismiss", () => true);

  ipcMain.handle("updater:check", () => {
    checkQuiet();
    return true;
  });

  // Quiet check shortly after launch so the window is ready for IPC
  setTimeout(checkQuiet, 2500);
  setInterval(checkQuiet, INTERVAL_MS);
}
