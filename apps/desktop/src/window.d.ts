type UpdateAvailablePayload = {
  version: string;
  releaseNotes: string | string[] | null;
  force?: boolean;
  dogfoodMinVersion?: string;
};

type UpdateProgressPayload = {
  percent: number;
  transferred: number;
  total: number;
};

type UpdateDownloadedPayload = {
  version: string;
  force?: boolean;
  dogfoodMinVersion?: string;
};

type UpdateErrorPayload = {
  message: string;
};

type UpdateNotAvailablePayload = {
  version: string;
};

type UpdaterInfoPayload = {
  version: string;
  portable: boolean;
  packaged: boolean;
  dogfoodMinVersion: string;
  channel: string;
  forcePending: boolean;
};

type UpdaterApi = {
  onAvailable: (cb: (payload: UpdateAvailablePayload) => void) => () => void;
  onProgress: (cb: (payload: UpdateProgressPayload) => void) => () => void;
  onDownloaded: (cb: (payload: UpdateDownloadedPayload) => void) => () => void;
  onError: (cb: (payload: UpdateErrorPayload) => void) => () => void;
  onNotAvailable?: (
    cb: (payload: UpdateNotAvailablePayload) => void,
  ) => () => void;
  download: () => Promise<boolean>;
  install: () => Promise<boolean>;
  dismiss: () => Promise<boolean>;
  check?: () => Promise<boolean>;
  getInfo?: () => Promise<UpdaterInfoPayload>;
};

type DesktopSettings = {
  fullscreenOnLaunch: boolean;
  zoomFactor: number;
  emulatorPath: string;
  emulatorArgs: string;
  libraryFolders: string[];
  setupComplete: boolean;
  /** Mute boot Sound A + navigation UI SFX + ambient pad (Audio / Guide). */
  muteBootSound: boolean;
  /** Legacy — always true. Softcore is per-session on Quick-Resume / Guide load. */
  hardcoreMode: boolean;
  /** Master UI audio level 0–1 (SFX + ambient). */
  uiVolume: number;
  /** UI SFX pack id: indigo | chiptune | off. */
  uiSfxPack?: "indigo" | "chiptune" | "off";
  /** Menu ambient: cartridge-wave | glass-pad | chip-hush | off. */
  ambientPadPack?: "cartridge-wave" | "glass-pad" | "chip-hush" | "off";
  /** Best-effort: Vexis owns Xbox Guide while the shell is open. */
  vexisOwnsGuide: boolean;
  displayShaderPreset?: string;
  displayAspectPreset?: string;
};

type LocalGame = {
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
  coverRemoteUrl?: string | null;
  bannerArtUrl?: string | null;
  bannerRemoteUrl?: string | null;
  /** True title-screen asset for Highlights TITLE badges (not SGDB heroes). */
  titleScreenUrl?: string | null;
  raGameId?: number | null;
  raHashCompatibility?:
    | "compatible"
    | "incompatible"
    | "untested"
    | "patch-required"
    | null;
  contentCrc32?: string | null;
  contentSha1?: string | null;
  contentMd5?: string | null;
  developer?: string | null;
  publisher?: string | null;
  genre?: string | null;
  year?: string | null;
  description?: string | null;
  metadataSource?: string | null;
  customCoverOverride?: boolean;
  screenshotUrls?: string[];
};

/** Play / scrape lookup when UI id drifts from disk (path + hash fallbacks). */
type LibraryGameRef = {
  id?: string | null;
  filePath?: string | null;
  contentSha1?: string | null;
  contentCrc32?: string | null;
  contentMd5?: string | null;
  consoleSystem?: string | null;
  title?: string | null;
};

type LaunchResult = {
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

type LaunchNetplayOptions = {
  role: "host" | "client";
  nick: string;
  password?: string | null;
  port?: number | null;
  mode?: "host" | "relay" | null;
  relayServer?: string | null;
  connectHost?: string | null;
};

type JoinNetplaySessionInput = {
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

type CoreDownloadProgressPayload = {
  phase: "checking" | "downloading" | "extracting" | "ready" | "error";
  coreName: string;
  percent?: number;
  message: string;
};

type CoresApi = {
  onProgress: (cb: (payload: CoreDownloadProgressPayload) => void) => () => void;
};

type EmulatorSessionPayload =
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

type GuideHotkeys = {
  electronLabel: string;
  retroarchKeyLabel: string;
  controllerComboLabel: string;
};

type DetectedEmulator = {
  path: string;
  label: string;
  exists: boolean;
};

type DisplayApi = {
  getFullscreen: () => Promise<boolean>;
  setFullscreen: (value: boolean) => Promise<boolean>;
  toggleFullscreen: () => Promise<boolean>;
  onFullscreenChanged: (cb: (value: boolean) => void) => () => void;
};

type SettingsApi = {
  get: () => Promise<DesktopSettings>;
  set: (partial: Partial<DesktopSettings>) => Promise<DesktopSettings>;
  clearSetup: () => Promise<DesktopSettings>;
};

type EmulatorApi = {
  detect: () => Promise<DetectedEmulator[]>;
  isRunning: () => Promise<boolean>;
  activeSession: () => Promise<{
    gameId: string;
    title: string;
    pid: number;
    netplay?: boolean;
  } | null>;
  quit: (reason?: "quit" | "guide") => Promise<boolean>;
  guideHotkeys: () => Promise<GuideHotkeys>;
  /** Party turn-taking during netplay (play ↔ spectate). */
  passController?: () => Promise<{ ok: boolean; message: string }>;
  /**
   * Mid-play Worker RA harvest gate — deny while Guide overlay / paused /
   * unfocused / no recent pad. Post-session harvest does not use this.
   */
  midPlayHarvestGate?: () => Promise<{
    allow: boolean;
    reason: string;
    overlayOpen: boolean;
    raStatus: string;
    emulatorFocused: boolean;
    recentInput: boolean;
  }>;
  notePadActivity?: () => Promise<boolean>;
  onSession: (cb: (payload: EmulatorSessionPayload) => void) => () => void;
};

type ShellApi = {
  openExternal: (url: string) => Promise<boolean>;
  openRetroArchDownload: () => Promise<string>;
  quitApp: () => Promise<boolean>;
  /** Packaged / Electron `app.getVersion()` (from desktop package.json). */
  getVersion?: () => Promise<string>;
  /** Durable fail log path (userData/logs/fail.log). */
  getFailLogPath?: () => Promise<string>;
  appendFailLog?: (payload: {
    source?: string;
    message: string;
    detail?: string;
  }) => Promise<boolean>;
  /** Open the logs folder in Explorer / Finder. */
  revealFailLog?: () => Promise<boolean>;
  /** Deep link: vexis://join/{sessionId}. */
  onJoinSession?: (
    cb: (payload: { sessionId: string }) => void,
  ) => () => void;
  /** Soft Guide reclaim — re-wake Chromium Gamepad without a mouse click. */
  onFocusRestored?: (cb: () => void) => () => void;
  /**
   * Soft OS/webContents focus after boot → Who's Playing so Gamepad works
   * without clicking the window first.
   */
  claimFocus?: () => Promise<boolean>;
  /** In-game Guide overlay open/close — pause mid-play RA Worker polls. */
  onInGameGuide?: (cb: (payload: { open: boolean }) => void) => () => void;
  /** Guide Save filled all Quick-Resume slots — shell may unlock Memory Card Full. */
  onMedalCandidate?: (cb: (payload: { medalId: string }) => void) => () => void;
};

type GuideApi = {
  notifyPressed: () => void;
  /** Sticky shell AOT/soft-hold while the left Guide Menu flyout is open. */
  setShellMenuOpen?: (open: boolean) => void;
};

type GameBarGuideHookStatus = {
  useNexus: number | null;
  claimed: boolean;
  sessionApplied: boolean;
  platform: string;
  ownershipOn: boolean;
};

type GuideConflictsStatus = {
  steamRunning: boolean;
  steamGuideSuppressApplied: boolean;
  steamGuideDword: number | null;
  /** XboxPcApp.exe running (taskbar Xbox app). */
  xboxPcAppRunning: boolean;
  /** Alias of xboxPcAppRunning. */
  xboxStealerRunning: boolean;
  platform: string;
};

type SystemApi = {
  /** Live HKCU Game Bar controller-to-nexus status. */
  getGameBarGuideHook?: () => Promise<GameBarGuideHookStatus>;
  /**
   * Claim (true) / release (false) Guide from Xbox Game Bar via
   * ownership setting + HKCU UseNexusForGameBarEnabled (no UAC).
   */
  setGameBarGuideHook?: (enabled: boolean) => Promise<GameBarGuideHookStatus>;
  /** Steam running + Guide suppress conflict readout (Controllers badge). */
  getGuideConflicts?: () => Promise<GuideConflictsStatus>;
};

type GameOverlayStatePayload = {
  gameTitle: string;
  netplay: boolean;
  canInvite: boolean;
  sessionId: string | null;
  partyHint: string | null;
  /** True when this session has per-user RetroArch savestate roots. */
  canSaveLoad?: boolean;
  coverArtUrl?: string | null;
  consoleSystem?: string | null;
};

type OverlayStateSlot = {
  slot: number;
  exists: boolean;
  mtimeMs: number | null;
  thumbDataUrl?: string | null;
};

type OverlaySaveLoadResult = {
  ok: boolean;
  message: string;
  slots: OverlayStateSlot[];
};

type OverlayApi = {
  setSession: (state: GameOverlayStatePayload | null) => Promise<boolean>;
  getState: () => Promise<GameOverlayStatePayload | null>;
  show: () => Promise<boolean>;
  resume: () => Promise<boolean>;
  /** Guide / Start+Select — main-owned toggle (debounced vs XInput). */
  toggleGuide?: () => Promise<boolean>;
  closeGame: () => Promise<boolean>;
  listStateSlots?: () => Promise<OverlayStateSlot[]>;
  saveState?: (slot: number) => Promise<OverlaySaveLoadResult>;
  loadState?: (slot: number) => Promise<OverlaySaveLoadResult>;
  onState: (cb: (state: GameOverlayStatePayload) => void) => () => void;
  /** State refresh without resetting nested Save/Load/Friends view. */
  onSync?: (cb: (state: GameOverlayStatePayload) => void) => () => void;
  /** Fired when main steals OS focus onto the overlay window. */
  onFocusCapture?: (cb: () => void) => () => void;
  /** Main hid overlay (Guide chord close) — clear guideOpen so medal peek stays toast-only. */
  onClosed?: (cb: () => void) => () => void;
  /** Request main to copy shell Convex Auth into this overlay window. */
  pullConvexAuth?: () => Promise<boolean>;
  /** Shell Convex Auth tokens pushed by main for overlay setSession. */
  onConvexAuth?: (
    cb: (tokens: {
      accessToken: string;
      refreshToken: string;
      refreshTokenExpiresAt: number;
      userId: string;
    }) => void,
  ) => () => void;
  /** Forward RA/medal unlock toast to Guide overlay + OS notification. */
  notifyMedal?: (payload: {
    medalId: string;
    title: string;
    description?: string;
    vxValue: number;
    tier?: string;
    vxScore?: number;
    syncLevel?: number;
    gameTitle?: string;
    iconName?: string;
  }) => Promise<boolean>;
  /** Overlay window receives medal toast while Guide is open. */
  onMedalToast?: (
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
  ) => () => void;
};

type SessionApi = {
  /** Push signed-in Appwrite user id for per-user RetroArch save/state dirs. */
  setVexisUser?: (userId: string | null) => Promise<boolean>;
};

type RaCredentialStatus = {
  username: string | null;
  hasToken: boolean;
  hardcoreEnabled: boolean;
  source: "none" | "vexis" | "retroarch-cfg";
  statusLabel: string;
  readyForInGame: boolean;
};

type RaApi = {
  /** Optional cloud `ra_username` so status copy matches Profile when token is missing. */
  getStatus?: (
    preferUsername?: string | null,
  ) => Promise<RaCredentialStatus>;
  link?: (input: {
    username: string;
    password?: string | null;
    token?: string | null;
    hardcoreEnabled?: boolean;
  }) => Promise<{
    ok: boolean;
    status: RaCredentialStatus;
    message: string;
  }>;
  unlink?: () => Promise<RaCredentialStatus>;
  importFromRetroArch?: (
    preferUsername?: string | null,
  ) => Promise<RaCredentialStatus>;
};

type StoreDownloadKind =
  | "github_release"
  | "direct_zip"
  | "direct_rom"
  | "itch_click"
  | "build_from_source";

type StoreCatalogEntry = {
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
  featured?: boolean;
  genre?: string | null;
  blurb?: string | null;
  summary?: string | null;
  screenshotUrl?: string | null;
  screenshotUrls?: string[] | null;
  fileSize?: number | null;
  confidence: string;
  phase: number;
};

type StoreInstallProgress = {
  catalogId: string;
  phase: "downloading" | "extracting" | "registering" | "ready" | "error";
  percent?: number;
  message: string;
};

type StoreInstallResult =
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

type StoreApi = {
  installGame: (entry: StoreCatalogEntry) => Promise<StoreInstallResult>;
  onInstallProgress: (
    cb: (payload: StoreInstallProgress) => void,
  ) => () => void;
};

type LibraryApi = {
  list: () => Promise<LocalGame[]>;
  /** Rescan watched folders (no Explorer). */
  rescan: () => Promise<{
    games: LocalGame[];
    added: number;
    pruned: number;
    rematched: number;
    foldersScanned: number;
  }>;
  pickFolder: () => Promise<
    | { cancelled: true }
    | { cancelled: false; games: LocalGame[]; added: number; folder: string }
  >;
  pickFiles: () => Promise<
    | { cancelled: true }
    | { cancelled: false; games: LocalGame[]; added: number }
  >;
  remove: (gameId: string) => Promise<LocalGame[]>;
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
        | "customCoverOverride"
        | "screenshotUrls"
      >
    >,
  ) => Promise<LocalGame | null>;
  listStateSlots?: (romPath: string) => Promise<OverlayStateSlot[]>;
  launch: (
    gameRef: string | LibraryGameRef,
    netplay?: LaunchNetplayOptions | null,
    playOpts?: {
      resumeSlot?: number | null;
      hardcoreMode?: boolean | null;
    } | null,
  ) => Promise<LaunchResult>;
  joinNetplay?: (input: JoinNetplaySessionInput) => Promise<LaunchResult>;
  enrichCover: (gameRef: string | LibraryGameRef) => Promise<LocalGame | null>;
  enrichMedia: (gameRef: string | LibraryGameRef) => Promise<LocalGame | null>;
  /** Home/Library ambient — re-link local `*-art://banner` without scrape. */
  ensureLocalBanner?: (
    gameId: string,
    opts?: { replace?: boolean } | null,
  ) => Promise<LocalGame | null>;
  enrichMetadata: (
    gameRef: string | LibraryGameRef,
  ) => Promise<LocalGame | null>;
  queueScrape: (gameRef: string | LibraryGameRef) => Promise<boolean>;
  pickCover: (gameId: string) => Promise<
    | { cancelled: true }
    | {
        cancelled: false;
        ok: boolean;
        game: LocalGame | null;
        message?: string;
      }
  >;
  /** Clear Change Cover override and restore scrape/Store remote art. */
  clearCustomCover?: (gameId: string) => Promise<{
    ok: boolean;
    game: LocalGame | null;
    message?: string;
  }>;
  onGameUpdated: (cb: (game: LocalGame) => void) => () => void;
  onLibraryChanged: (cb: (games: LocalGame[]) => void) => () => void;
};

type DialogApi = {
  pickEmulator: () => Promise<
    | { cancelled: true }
    | { cancelled: false; emulatorPath: string; settings: DesktopSettings }
  >;
};


declare global {
  interface Window {
    retroConsole?: {
      platform: string;
      phase: number;
      display?: DisplayApi;
      settings?: SettingsApi;
      emulator?: EmulatorApi;
      shell?: ShellApi;
      overlay?: OverlayApi;
      session?: SessionApi;
      ra?: RaApi;
      guide?: GuideApi;
      system?: SystemApi;
      cores?: CoresApi;
      store?: StoreApi;
      library?: LibraryApi;
      dialog?: DialogApi;
      updater?: UpdaterApi;
    };
  }
}

export {};
