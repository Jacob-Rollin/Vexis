import { contextBridge, ipcRenderer } from "electron";

export type UpdateAvailablePayload = {
  version: string;
  releaseNotes: string | string[] | null;
  /** Below dogfood floor — toast must not soft-dismiss. */
  force?: boolean;
  dogfoodMinVersion?: string;
};

export type UpdateProgressPayload = {
  percent: number;
  transferred: number;
  total: number;
};

export type UpdateDownloadedPayload = {
  version: string;
  force?: boolean;
  dogfoodMinVersion?: string;
};

export type UpdateErrorPayload = {
  message: string;
};

export type UpdateNotAvailablePayload = {
  version: string;
};

export type UpdaterInfoPayload = {
  version: string;
  portable: boolean;
  packaged: boolean;
  dogfoodMinVersion: string;
  channel: string;
  forcePending: boolean;
};

export type DesktopSettings = {
  fullscreenOnLaunch: boolean;
  zoomFactor: number;
  emulatorPath: string;
  emulatorArgs: string;
  libraryFolders: string[];
  setupComplete: boolean;
  /** Mute boot Sound A + navigation UI SFX + ambient pad. */
  muteBootSound: boolean;
  /** Legacy — always true. Softcore is per-session on Quick-Resume / Guide load. */
  hardcoreMode: boolean;
  /** Master UI audio level 0–1 (SFX + ambient). */
  uiVolume: number;
  /** UI SFX pack id: indigo | chiptune | off. */
  uiSfxPack?: "indigo" | "chiptune" | "off";
  /** Menu ambient: cartridge-wave | glass-pad | chip-hush | off. */
  ambientPadPack?: "cartridge-wave" | "glass-pad" | "chip-hush" | "off";
  /**
   * Best-effort: Vexis owns Xbox Guide while the shell is open
   * (reclaim focus from Steam/Game Bar, open Quick Access).
   */
  vexisOwnsGuide: boolean;
  /** RetroArch display shader: sharp | crt | lcd */
  displayShaderPreset?: string;
  /** Aspect: original | widescreen */
  displayAspectPreset?: string;
};

export type LocalGame = {
  id: string;
  title: string;
  filePath: string;
  extension: string;
  consoleSystem: string;
  fileSize: number;
  addedAt: string;
  lastPlayedAt: string | null;
  remoteGameId: string | null;
  coverArtUrl: string | null;
  coverRemoteUrl: string | null;
  bannerArtUrl: string | null;
  bannerRemoteUrl: string | null;
  /** True title-screen asset for Highlights TITLE badges (not SGDB heroes). */
  titleScreenUrl: string | null;
  raGameId: number | null;
  raHashCompatibility?:
    | "compatible"
    | "incompatible"
    | "untested"
    | "patch-required"
    | null;
  contentCrc32: string | null;
  contentSha1: string | null;
  contentMd5: string | null;
  developer: string | null;
  publisher: string | null;
  genre: string | null;
  year: string | null;
  description: string | null;
  metadataSource: string | null;
  customCoverOverride: boolean;
  screenshotUrls: string[];
};

/** Play / scrape lookup when UI id drifts from disk (path + hash fallbacks). */
export type LibraryGameRef = {
  id?: string | null;
  filePath?: string | null;
  contentSha1?: string | null;
  contentCrc32?: string | null;
  contentMd5?: string | null;
  consoleSystem?: string | null;
  title?: string | null;
};

export type LaunchResult = {
  ok: boolean;
  mode: "emulator" | "associate" | "error";
  message: string;
  game: LocalGame | null;
  needsSetup?: boolean;
  needsCore?: boolean;
  coreDownloadFailed?: boolean;
  needsRom?: boolean;
  pid?: number;
  coreName?: string | null;
  corePath?: string | null;
};

export type LaunchNetplayOptions = {
  role: "host" | "client";
  nick: string;
  password?: string | null;
  port?: number | null;
  mode?: "host" | "relay" | null;
  relayServer?: string | null;
  connectHost?: string | null;
};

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

export type CoreDownloadProgressPayload = {
  phase: "checking" | "downloading" | "extracting" | "ready" | "error";
  coreName: string;
  percent?: number;
  message: string;
};

export type StoreDownloadKind =
  | "github_release"
  | "direct_zip"
  | "direct_rom"
  | "itch_click"
  | "build_from_source";

export type StoreCatalogEntry = {
  id: string;
  title: string;
  console: string;
  developer: string;
  publisher?: string;
  license: string;
  licenseUrl?: string | null;
  attribution?: string | null;
  attributionUrl?: string | null;
  projectUrl?: string | null;
  itchUrl?: string | null;
  downloadUrl: string | null;
  downloadKind: StoreDownloadKind;
  downloadNote?: string | null;
  romFilename: string;
  extractRomPath?: string | null;
  sourceUrl?: string | null;
  redistributionAllowed: boolean;
  requiresAccompanyingNotice?: boolean;
  accompanyingNotice?: string | null;
  coverUrl?: string | null;
  coverAttribution?: string | null;
  bannerUrl?: string | null;
  featured?: boolean;
  blurb?: string | null;
  confidence: string;
  phase: number;
};

export type StoreInstallProgress = {
  catalogId: string;
  phase: "downloading" | "extracting" | "registering" | "ready" | "error";
  percent?: number;
  message: string;
};

export type StoreInstallResult =
  | {
      ok: true;
      game: LocalGame;
      games: LocalGame[];
      romPath: string;
      message: string;
    }
  | {
      ok: false;
      itchOnly?: boolean;
      itchUrl?: string | null;
      message: string;
    };

export type EmulatorSessionPayload =
  | { type: "started"; gameId: string; title: string; pid: number }
  | {
      type: "exited";
      gameId: string;
      title: string;
      code: number | null;
      reason: "natural" | "quit" | "guide";
      openGuide?: boolean;
    }
  | { type: "open-guide" };

export type GameOverlayStatePayload = {
  gameTitle: string;
  netplay: boolean;
  canInvite: boolean;
  sessionId: string | null;
  partyHint: string | null;
  canSaveLoad?: boolean;
  coverArtUrl?: string | null;
  consoleSystem?: string | null;
};

export type GuideHotkeys = {
  electronLabel: string;
  retroarchKeyLabel: string;
  controllerComboLabel: string;
};

export type DetectedEmulator = {
  path: string;
  label: string;
  exists: boolean;
};


contextBridge.exposeInMainWorld("retroConsole", {
  platform: process.platform,
  phase: 3,
  display: {
    getFullscreen: () =>
      ipcRenderer.invoke("display:get-fullscreen") as Promise<boolean>,
    setFullscreen: (value: boolean) =>
      ipcRenderer.invoke("display:set-fullscreen", value) as Promise<boolean>,
    toggleFullscreen: () =>
      ipcRenderer.invoke("display:toggle-fullscreen") as Promise<boolean>,
    onFullscreenChanged: (cb: (value: boolean) => void) => {
      const listener = (_: Electron.IpcRendererEvent, value: boolean) =>
        cb(value);
      ipcRenderer.on("display:fullscreen-changed", listener);
      return () =>
        ipcRenderer.removeListener("display:fullscreen-changed", listener);
    },
  },
  settings: {
    get: () => ipcRenderer.invoke("settings:get") as Promise<DesktopSettings>,
    set: (partial: Partial<DesktopSettings>) =>
      ipcRenderer.invoke("settings:set", partial) as Promise<DesktopSettings>,
    clearSetup: () =>
      ipcRenderer.invoke("settings:clear-setup") as Promise<DesktopSettings>,
  },
  emulator: {
    detect: () =>
      ipcRenderer.invoke("emulator:detect") as Promise<DetectedEmulator[]>,
    isRunning: () =>
      ipcRenderer.invoke("emulator:is-running") as Promise<boolean>,
    activeSession: () =>
      ipcRenderer.invoke("emulator:active-session") as Promise<{
        gameId: string;
        title: string;
        pid: number;
      } | null>,
    quit: (reason?: "quit" | "guide") =>
      ipcRenderer.invoke("emulator:quit", reason) as Promise<boolean>,
    guideHotkeys: () =>
      ipcRenderer.invoke("emulator:guide-hotkeys") as Promise<GuideHotkeys>,
    /** Netplay turn-taking: focus RA + toggle play/spectate (F9). */
    passController: () =>
      ipcRenderer.invoke("emulator:pass-controller") as Promise<{
        ok: boolean;
        message: string;
      }>,
    /**
     * Mid-play Worker `/api/ra-progress` gate — false while Guide overlay /
     * RA paused / unfocused / no recent pad. Post-session does not use this.
     */
    midPlayHarvestGate: () =>
      ipcRenderer.invoke("emulator:mid-play-harvest-gate") as Promise<{
        allow: boolean;
        reason: string;
        overlayOpen: boolean;
        raStatus: string;
        emulatorFocused: boolean;
        recentInput: boolean;
      }>,
    notePadActivity: () =>
      ipcRenderer.invoke("emulator:note-pad-activity") as Promise<boolean>,
    onSession: (cb: (payload: EmulatorSessionPayload) => void) => {
      const listener = (
        _: Electron.IpcRendererEvent,
        payload: EmulatorSessionPayload,
      ) => cb(payload);
      ipcRenderer.on("emulator:session", listener);
      return () => ipcRenderer.removeListener("emulator:session", listener);
    },
  },
  shell: {
    openExternal: (url: string) =>
      ipcRenderer.invoke("shell:open-external", url) as Promise<boolean>,
    openRetroArchDownload: () =>
      ipcRenderer.invoke("shell:retroarch-download") as Promise<string>,
    quitApp: () => ipcRenderer.invoke("shell:quit-app") as Promise<boolean>,
    getVersion: () =>
      ipcRenderer.invoke("shell:get-version") as Promise<string>,
    /** userData/logs/fail.log — dogfood attach path. */
    getFailLogPath: () =>
      ipcRenderer.invoke("shell:fail-log-path") as Promise<string>,
    appendFailLog: (payload: {
      source?: string;
      message: string;
      detail?: string;
    }) =>
      ipcRenderer.invoke("shell:fail-log-append", payload) as Promise<boolean>,
    revealFailLog: () =>
      ipcRenderer.invoke("shell:fail-log-reveal") as Promise<boolean>,
    /** Deep link: vexis://join/{sessionId} (cold start + second instance). */
    onJoinSession: (cb: (payload: { sessionId: string }) => void) => {
      const listener = (
        _: Electron.IpcRendererEvent,
        payload: { sessionId: string },
      ) => cb(payload);
      ipcRenderer.on("shell:join-session", listener);
      return () =>
        ipcRenderer.removeListener("shell:join-session", listener);
    },
    /**
     * Soft shell reclaim after Guide (no mouse) — renderer re-wakes Gamepad.
     */
    onFocusRestored: (cb: () => void) => {
      const listener = () => cb();
      ipcRenderer.on("shell:focus-restored", listener);
      return () =>
        ipcRenderer.removeListener("shell:focus-restored", listener);
    },
    /**
     * Cold boot / Who's Playing — ask main to soft-focus the window so pad
     * works without a mouse click (fullscreen settle can leave Chromium cold).
     */
    claimFocus: () =>
      ipcRenderer.invoke("shell:claim-focus") as Promise<boolean>,
    /** In-game Guide overlay visibility (mid-play RA harvest pause). */
    onInGameGuide: (cb: (payload: { open: boolean }) => void) => {
      const listener = (
        _: Electron.IpcRendererEvent,
        payload: { open: boolean },
      ) => cb(payload);
      ipcRenderer.on("shell:in-game-guide", listener);
      return () =>
        ipcRenderer.removeListener("shell:in-game-guide", listener);
    },
    /** Easter-egg medal candidates from Guide Save (Memory Card Full). */
    onMedalCandidate: (cb: (payload: { medalId: string }) => void) => {
      const listener = (
        _: Electron.IpcRendererEvent,
        payload: { medalId: string },
      ) => cb(payload);
      ipcRenderer.on("shell:medal-candidate", listener);
      return () =>
        ipcRenderer.removeListener("shell:medal-candidate", listener);
    },
  },
  /** Steam-style always-on-top Guide overlay over borderless RetroArch. */
  overlay: {
    setSession: (state: GameOverlayStatePayload | null) =>
      ipcRenderer.invoke("overlay:set-session", state) as Promise<boolean>,
    getState: () =>
      ipcRenderer.invoke(
        "overlay:get-state",
      ) as Promise<GameOverlayStatePayload | null>,
    show: () => ipcRenderer.invoke("overlay:show") as Promise<boolean>,
    resume: () => ipcRenderer.invoke("overlay:resume") as Promise<boolean>,
    closeGame: () =>
      ipcRenderer.invoke("overlay:close-game") as Promise<boolean>,
    listStateSlots: () =>
      ipcRenderer.invoke("overlay:list-state-slots") as Promise<
        Array<{
          slot: number;
          exists: boolean;
          mtimeMs: number | null;
          thumbDataUrl?: string | null;
        }>
      >,
    saveState: (slot: number) =>
      ipcRenderer.invoke("overlay:save-state", slot) as Promise<{
        ok: boolean;
        message: string;
        slots: Array<{
          slot: number;
          exists: boolean;
          mtimeMs: number | null;
          thumbDataUrl?: string | null;
        }>;
      }>,
    loadState: (slot: number) =>
      ipcRenderer.invoke("overlay:load-state", slot) as Promise<{
        ok: boolean;
        message: string;
        slots: Array<{
          slot: number;
          exists: boolean;
          mtimeMs: number | null;
          thumbDataUrl?: string | null;
        }>;
      }>,
    onState: (cb: (state: GameOverlayStatePayload) => void) => {
      const listener = (
        _: Electron.IpcRendererEvent,
        state: GameOverlayStatePayload,
      ) => cb(state);
      ipcRenderer.on("overlay:state", listener);
      return () => ipcRenderer.removeListener("overlay:state", listener);
    },
    /** Payload refresh while overlay stays open — do not reset nested view. */
    onSync: (cb: (state: GameOverlayStatePayload) => void) => {
      const listener = (
        _: Electron.IpcRendererEvent,
        state: GameOverlayStatePayload,
      ) => cb(state);
      ipcRenderer.on("overlay:sync", listener);
      return () => ipcRenderer.removeListener("overlay:sync", listener);
    },
    /** Guide / Start+Select — main-owned toggle (debounced vs XInput). */
    toggleGuide: () =>
      ipcRenderer.invoke("overlay:toggle-guide") as Promise<boolean>,
    /** Main stole OS focus onto the overlay — re-bind pad; keep current idx. */
    onFocusCapture: (cb: () => void) => {
      const listener = () => cb();
      ipcRenderer.on("overlay:focus-capture", listener);
      return () =>
        ipcRenderer.removeListener("overlay:focus-capture", listener);
    },
    /** Shell → main → overlay MedalToast / OS notification during play. */
    notifyMedal: (payload: {
      medalId: string;
      title: string;
      description?: string;
      vxValue: number;
      tier?: string;
      vxScore?: number;
      syncLevel?: number;
      gameTitle?: string;
      iconName?: string;
    }) =>
      ipcRenderer.invoke("overlay:notify-medal", payload) as Promise<boolean>,
    /** Main hid the overlay (Guide chord close) — clear guideOpen. */
    onClosed: (cb: () => void) => {
      const listener = () => cb();
      ipcRenderer.on("overlay:closed", listener);
      return () => ipcRenderer.removeListener("overlay:closed", listener);
    },
    /** Ask main to copy shell Convex Auth tokens into this overlay window. */
    pullConvexAuth: () =>
      ipcRenderer.invoke("overlay:pull-convex-auth") as Promise<boolean>,
    /** Shell Convex Auth token bundle pushed by main for overlay setSession. */
    onConvexAuth: (
      cb: (tokens: {
        accessToken: string;
        refreshToken: string;
        refreshTokenExpiresAt: number;
        userId: string;
      }) => void,
    ) => {
      const listener = (
        _: Electron.IpcRendererEvent,
        tokens: {
          accessToken: string;
          refreshToken: string;
          refreshTokenExpiresAt: number;
          userId: string;
        },
      ) => cb(tokens);
      ipcRenderer.on("overlay:convex-auth", listener);
      return () => ipcRenderer.removeListener("overlay:convex-auth", listener);
    },
    onMedalToast: (
      cb: (payload: {
        medalId: string;
        title: string;
        description?: string;
        vxValue: number;
        tier?: string;
        vxScore?: number;
        syncLevel?: number;
        gameTitle?: string;
        iconName?: string;
      }) => void,
    ) => {
      const listener = (
        _: Electron.IpcRendererEvent,
        payload: {
          medalId: string;
          title: string;
          description?: string;
          vxValue: number;
          tier?: string;
          vxScore?: number;
          syncLevel?: number;
          gameTitle?: string;
          iconName?: string;
        },
      ) => cb(payload);
      ipcRenderer.on("overlay:medal-toast", listener);
      return () =>
        ipcRenderer.removeListener("overlay:medal-toast", listener);
    },
  },
  session: {
    /** Push signed-in Appwrite user id so Play scopes save/state dirs. */
    setVexisUser: (userId: string | null) =>
      ipcRenderer.invoke("session:set-vexis-user", userId) as Promise<boolean>,
  },
  ra: {
    getStatus: (preferUsername?: string | null) =>
      ipcRenderer.invoke("ra:get-status", preferUsername ?? null) as Promise<{
        username: string | null;
        hasToken: boolean;
        hardcoreEnabled: boolean;
        source: "none" | "vexis" | "retroarch-cfg";
        statusLabel: string;
        readyForInGame: boolean;
      }>,
    link: (input: {
      username: string;
      password?: string | null;
      token?: string | null;
      hardcoreEnabled?: boolean;
    }) =>
      ipcRenderer.invoke("ra:link", input) as Promise<{
        ok: boolean;
        status: {
          username: string | null;
          hasToken: boolean;
          hardcoreEnabled: boolean;
          source: "none" | "vexis" | "retroarch-cfg";
          statusLabel: string;
          readyForInGame: boolean;
        };
        message: string;
      }>,
    unlink: () =>
      ipcRenderer.invoke("ra:unlink") as Promise<{
        username: string | null;
        hasToken: boolean;
        hardcoreEnabled: boolean;
        source: "none" | "vexis" | "retroarch-cfg";
        statusLabel: string;
        readyForInGame: boolean;
      }>,
    importFromRetroArch: (preferUsername?: string | null) =>
      ipcRenderer.invoke(
        "ra:import-from-retroarch",
        preferUsername ?? null,
      ) as Promise<{
        username: string | null;
        hasToken: boolean;
        hardcoreEnabled: boolean;
        source: "none" | "vexis" | "retroarch-cfg";
        statusLabel: string;
        readyForInGame: boolean;
      }>,
  },
  guide: {
    /** Notify main that Gamepad buttons[16] (Guide/PS) was pressed. */
    notifyPressed: () => {
      ipcRenderer.send("guide:pressed");
    },
    /**
     * Shell Guide Menu flyout open/close — sticky AOT + soft-hold so Windows
     * taskbar does not flash while the Menu is up (Guide-from-Home).
     */
    setShellMenuOpen: (open: boolean) => {
      ipcRenderer.send("guide:shell-menu", Boolean(open));
    },
  },
  system: {
    /**
     * Live Game Bar nexus status (HKCU UseNexusForGameBarEnabled).
     * claimed = DWORD 0; ownershipOn mirrors the owns-Guide setting.
     */
    getGameBarGuideHook: () =>
      ipcRenderer.invoke("system:get-gamebar-guide-hook") as Promise<{
        useNexus: number | null;
        claimed: boolean;
        sessionApplied: boolean;
        platform: NodeJS.Platform;
        ownershipOn: boolean;
      }>,
    /**
     * Claim (true) / release (false) Guide from Xbox Game Bar - sets
     * owns-Guide and applies or restores HKCU suppressors (no UAC).
     */
    setGameBarGuideHook: (enabled: boolean) =>
      ipcRenderer.invoke(
        "system:set-gamebar-guide-hook",
        Boolean(enabled),
      ) as Promise<{
        useNexus: number | null;
        claimed: boolean;
        sessionApplied: boolean;
        platform: NodeJS.Platform;
        ownershipOn: boolean;
      }>,
    /**
     * Steam + Xbox overlay/app conflict readout for Controllers (TTL-cached).
     */
    getGuideConflicts: () =>
      ipcRenderer.invoke("system:get-guide-conflicts") as Promise<{
        steamRunning: boolean;
        steamGuideSuppressApplied: boolean;
        steamGuideDword: number | null;
        xboxPcAppRunning: boolean;
        xboxStealerRunning: boolean;
        platform: NodeJS.Platform;
      }>,
  },
  cores: {
    onProgress: (cb: (payload: CoreDownloadProgressPayload) => void) => {
      const listener = (
        _: Electron.IpcRendererEvent,
        payload: CoreDownloadProgressPayload,
      ) => cb(payload);
      ipcRenderer.on("cores:progress", listener);
      return () => ipcRenderer.removeListener("cores:progress", listener);
    },
  },
  store: {
    installGame: (entry: StoreCatalogEntry) =>
      ipcRenderer.invoke("store:install-game", entry) as Promise<StoreInstallResult>,
    onInstallProgress: (cb: (payload: StoreInstallProgress) => void) => {
      const listener = (
        _: Electron.IpcRendererEvent,
        payload: StoreInstallProgress,
      ) => cb(payload);
      ipcRenderer.on("store:install-progress", listener);
      return () =>
        ipcRenderer.removeListener("store:install-progress", listener);
    },
  },
  library: {
    list: () => ipcRenderer.invoke("library:list") as Promise<LocalGame[]>,
    rescan: () =>
      ipcRenderer.invoke("library:rescan") as Promise<{
        games: LocalGame[];
        added: number;
        pruned: number;
        rematched: number;
        foldersScanned: number;
      }>,
    pickFolder: () =>
      ipcRenderer.invoke("library:pick-folder") as Promise<
        | { cancelled: true }
        | { cancelled: false; games: LocalGame[]; added: number; folder: string }
      >,
    pickFiles: () =>
      ipcRenderer.invoke("library:pick-files") as Promise<
        | { cancelled: true }
        | { cancelled: false; games: LocalGame[]; added: number }
      >,
    remove: (gameId: string) =>
      ipcRenderer.invoke("library:remove", gameId) as Promise<LocalGame[]>,
    patchMeta: (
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
    ) =>
      ipcRenderer.invoke("library:patch-meta", gameId, patch) as Promise<
        LocalGame | null
      >,
    listStateSlots: (romPath: string) =>
      ipcRenderer.invoke(
        "library:list-state-slots",
        romPath,
      ) as Promise<
        Array<{
          slot: number;
          exists: boolean;
          mtimeMs: number | null;
          thumbDataUrl?: string | null;
        }>
      >,
    launch: (
      gameRef: string | LibraryGameRef,
      netplay?: LaunchNetplayOptions | null,
      playOpts?: {
        resumeSlot?: number | null;
        hardcoreMode?: boolean | null;
      } | null,
    ) =>
      ipcRenderer.invoke(
        "library:launch",
        gameRef,
        netplay ?? null,
        playOpts ?? null,
      ) as Promise<LaunchResult>,
    joinNetplay: (input: JoinNetplaySessionInput) =>
      ipcRenderer.invoke("library:join-netplay", input) as Promise<LaunchResult>,
    enrichCover: (gameRef: string | LibraryGameRef) =>
      ipcRenderer.invoke("library:enrich-cover", gameRef) as Promise<
        LocalGame | null
      >,
    enrichMedia: (gameRef: string | LibraryGameRef) =>
      ipcRenderer.invoke("library:enrich-media", gameRef) as Promise<
        LocalGame | null
      >,
    /** Re-attach local banner cache for Home/Library ambient (no Worker paint). */
    ensureLocalBanner: (
      gameId: string,
      opts?: { replace?: boolean } | null,
    ) =>
      ipcRenderer.invoke(
        "library:ensure-local-banner",
        gameId,
        opts ?? null,
      ) as Promise<LocalGame | null>,
    enrichMetadata: (gameRef: string | LibraryGameRef) =>
      ipcRenderer.invoke("library:enrich-metadata", gameRef) as Promise<
        LocalGame | null
      >,
    queueScrape: (gameRef: string | LibraryGameRef) =>
      ipcRenderer.invoke("library:queue-scrape", gameRef) as Promise<boolean>,
    pickCover: (gameId: string) =>
      ipcRenderer.invoke("library:pick-cover", gameId) as Promise<
        | { cancelled: true }
        | {
            cancelled: false;
            ok: boolean;
            game: LocalGame | null;
            message?: string;
          }
      >,
    clearCustomCover: (gameId: string) =>
      ipcRenderer.invoke("library:clear-custom-cover", gameId) as Promise<{
        ok: boolean;
        game: LocalGame | null;
        message?: string;
      }>,
    onGameUpdated: (cb: (game: LocalGame) => void) => {
      const handler = (_: Electron.IpcRendererEvent, game: LocalGame) => {
        cb(game);
      };
      ipcRenderer.on("library:game-updated", handler);
      return () => ipcRenderer.removeListener("library:game-updated", handler);
    },
    onLibraryChanged: (cb: (games: LocalGame[]) => void) => {
      const handler = (_: Electron.IpcRendererEvent, games: LocalGame[]) => {
        cb(games);
      };
      ipcRenderer.on("library:changed", handler);
      return () => ipcRenderer.removeListener("library:changed", handler);
    },
  },
  dialog: {
    pickEmulator: () =>
      ipcRenderer.invoke("dialog:pick-emulator") as Promise<
        | { cancelled: true }
        | {
            cancelled: false;
            emulatorPath: string;
            settings: DesktopSettings;
          }
      >,
  },
  updater: {
    onAvailable: (cb: (payload: UpdateAvailablePayload) => void) => {
      const listener = (_: Electron.IpcRendererEvent, payload: UpdateAvailablePayload) =>
        cb(payload);
      ipcRenderer.on("updater:available", listener);
      return () => ipcRenderer.removeListener("updater:available", listener);
    },
    onProgress: (cb: (payload: UpdateProgressPayload) => void) => {
      const listener = (_: Electron.IpcRendererEvent, payload: UpdateProgressPayload) =>
        cb(payload);
      ipcRenderer.on("updater:progress", listener);
      return () => ipcRenderer.removeListener("updater:progress", listener);
    },
    onDownloaded: (cb: (payload: UpdateDownloadedPayload) => void) => {
      const listener = (_: Electron.IpcRendererEvent, payload: UpdateDownloadedPayload) =>
        cb(payload);
      ipcRenderer.on("updater:downloaded", listener);
      return () => ipcRenderer.removeListener("updater:downloaded", listener);
    },
    onError: (cb: (payload: UpdateErrorPayload) => void) => {
      const listener = (_: Electron.IpcRendererEvent, payload: UpdateErrorPayload) =>
        cb(payload);
      ipcRenderer.on("updater:error", listener);
      return () => ipcRenderer.removeListener("updater:error", listener);
    },
    onNotAvailable: (cb: (payload: UpdateNotAvailablePayload) => void) => {
      const listener = (
        _: Electron.IpcRendererEvent,
        payload: UpdateNotAvailablePayload,
      ) => cb(payload);
      ipcRenderer.on("updater:not-available", listener);
      return () =>
        ipcRenderer.removeListener("updater:not-available", listener);
    },
    download: () => ipcRenderer.invoke("updater:download") as Promise<boolean>,
    install: () => ipcRenderer.invoke("updater:install") as Promise<boolean>,
    dismiss: () => ipcRenderer.invoke("updater:dismiss") as Promise<boolean>,
    check: () => ipcRenderer.invoke("updater:check") as Promise<boolean>,
    getInfo: () =>
      ipcRenderer.invoke("updater:get-info") as Promise<UpdaterInfoPayload>,
  },
});
