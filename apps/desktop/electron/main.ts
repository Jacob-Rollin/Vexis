import {
  app,
  BrowserWindow,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
} from "electron";
import path from "node:path";
import { setupAutoUpdater } from "./updater";
import {
  addRomFiles,
  loadLibrary,
  patchGameMeta,
  removeGame,
  ROM_EXTENSIONS,
  scanRomFolder,
  type LocalGame,
} from "./library";
import { launchGame } from "./launcher";
import {
  loadSettings,
  saveSettings,
  type DesktopSettings,
} from "./settings";

const isDev = !app.isPackaged;
let mainWindow: BrowserWindow | null = null;
let leavingFullscreenViaEsc = false;

/** Locked Vexis mark (PNG packaged beside main for window/taskbar icon). */
function resolveAppIcon(): string {
  return path.join(__dirname, "../build/icon.png");
}

function applyZoom(win: BrowserWindow, zoom: number) {
  win.webContents.setZoomFactor(zoom);
}

function setFullscreen(win: BrowserWindow, value: boolean) {
  win.setFullScreen(value);
  win.setMenuBarVisibility(!value);
  if (value) {
    win.setAutoHideMenuBar(true);
  }
}

function createWindow() {
  const settings = loadSettings();

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 600,
    backgroundColor: "#070a0f",
    title: "Vexis",
    icon: resolveAppIcon(),
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Hide default Electron menu chrome for console feel.
  Menu.setApplicationMenu(null);

  mainWindow.once("ready-to-show", () => {
    if (!mainWindow) return;
    applyZoom(mainWindow, settings.zoomFactor);
    if (settings.fullscreenOnLaunch) {
      setFullscreen(mainWindow, true);
    }
    mainWindow.show();
  });

  mainWindow.on("enter-full-screen", () => {
    mainWindow?.webContents.send("display:fullscreen-changed", true);
  });

  mainWindow.on("leave-full-screen", () => {
    mainWindow?.webContents.send("display:fullscreen-changed", false);
    leavingFullscreenViaEsc = false;
  });

  mainWindow.webContents.on("before-input-event", (event, input) => {
    if (!mainWindow) return;
    if (input.type !== "keyDown") return;

    if (input.key === "F11") {
      event.preventDefault();
      setFullscreen(mainWindow, !mainWindow.isFullScreen());
      return;
    }

    if (input.key === "Escape" && mainWindow.isFullScreen()) {
      // Exit fullscreen first; renderer may also handle Esc for overlays.
      leavingFullscreenViaEsc = true;
      event.preventDefault();
      setFullscreen(mainWindow, false);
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
    setFullscreen(mainWindow, Boolean(value));
    return mainWindow.isFullScreen();
  });

  ipcMain.handle("display:toggle-fullscreen", () => {
    if (!mainWindow) return false;
    setFullscreen(mainWindow, !mainWindow.isFullScreen());
    return mainWindow.isFullScreen();
  });

  ipcMain.handle("settings:get", (): DesktopSettings => loadSettings());

  ipcMain.handle(
    "settings:set",
    (_e, partial: Partial<DesktopSettings>): DesktopSettings => {
      const next = saveSettings(partial ?? {});
      if (mainWindow && typeof partial?.zoomFactor === "number") {
        applyZoom(mainWindow, next.zoomFactor);
      }
      if (
        mainWindow &&
        typeof partial?.fullscreenOnLaunch === "boolean" &&
        partial.fullscreenOnLaunch &&
        !mainWindow.isFullScreen()
      ) {
        // Applying "on launch" mid-session is opt-in via toggle; do not force here.
      }
      return next;
    },
  );

  ipcMain.handle("library:list", (): LocalGame[] => loadLibrary());

  ipcMain.handle("library:pick-folder", async () => {
    if (!mainWindow) return { cancelled: true as const };
    const result = await dialog.showOpenDialog(mainWindow, {
      title: "Choose ROM folder (bring-your-own files)",
      properties: ["openDirectory"],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return { cancelled: true as const };
    }
    const scan = scanRomFolder(result.filePaths[0]!);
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
    const games = addRomFiles(result.filePaths);
    return { cancelled: false as const, games, added: result.filePaths.length };
  });

  ipcMain.handle("library:remove", (_e, gameId: string) => removeGame(gameId));

  ipcMain.handle(
    "library:patch-meta",
    (
      _e,
      gameId: string,
      patch: Partial<
        Pick<LocalGame, "remoteGameId" | "coverArtUrl" | "title" | "consoleSystem">
      >,
    ) => patchGameMeta(gameId, patch),
  );

  ipcMain.handle("library:launch", (_e, gameId: string) => launchGame(gameId));

  ipcMain.handle("dialog:pick-emulator", async () => {
    if (!mainWindow) return { cancelled: true as const };
    const result = await dialog.showOpenDialog(mainWindow, {
      title: "Choose emulator executable",
      properties: ["openFile"],
      filters: [
        { name: "Executables", extensions: ["exe", "bat", "cmd", "app", "*"] },
        { name: "All files", extensions: ["*"] },
      ],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return { cancelled: true as const };
    }
    const emulatorPath = result.filePaths[0]!;
    const settings = saveSettings({ emulatorPath });
    return { cancelled: false as const, emulatorPath, settings };
  });
}

app.whenReady().then(() => {
  registerIpc();
  createWindow();
  setupAutoUpdater(() => mainWindow);

  // Global F11 as backup when window focus quirks on some hosts.
  globalShortcut.register("F11", () => {
    if (!mainWindow) return;
    setFullscreen(mainWindow, !mainWindow.isFullScreen());
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("will-quit", () => {
  globalShortcut.unregisterAll();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

// Silence unused in production builds if Esc path is tree-shaken oddly.
void leavingFullscreenViaEsc;
