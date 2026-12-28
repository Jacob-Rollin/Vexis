export type {
  Profile,
  ProfileStatus,
  Friendship,
  FriendshipStatus,
  GameLibraryEntry,
  UserGame,
  UserGameShelfItem,
  UserTrophy,
  GameSession,
  JoinMethod,
  NetplayMode,
  SessionInvite,
  SessionInviteStatus,
  Message,
  GamepadFocusTarget,
  MedalTier,
  MedalUnlockType,
  MedalCatalogEntry,
  UserMedal,
} from "./types";

export { consoleTheme } from "./theme/tokens";
export type { ConsoleTheme } from "./theme/tokens";

export { createAppwriteClient } from "./appwrite/client";
export type { AppwriteEnv, AppwriteClients } from "./appwrite/client";

export {
  APPWRITE_ENDPOINT,
  APPWRITE_PROJECT_ID,
  APPWRITE_DATABASE_ID,
  APPWRITE_COLLECTIONS,
  APPWRITE_BUCKETS,
  APPWRITE_FUNCTIONS,
} from "./appwrite/constants";
export type {
  AppwriteCollectionName,
  AppwriteBucketName,
  AppwriteFunctionName,
} from "./appwrite/constants";

export {
  signUp,
  signIn,
  signOut,
  requestPasswordRecovery,
  completePasswordRecovery,
  getSession,
  getProfileForCurrentUser,
  invalidateOwnProfileCache,
  ensureProfile,
  updateProfileStatus,
  uploadAvatar,
  ensureAvatarFilePublic,
  healLegacyPoolAvatarUpload,
  parseAvatarStorageRef,
  validateUsername,
} from "./appwrite/auth";
export type {
  SignUpInput,
  SignInInput,
  AuthSession,
  AuthSessionUser,
} from "./appwrite/auth";

export {
  getDataBackend,
  isConvexBackend,
  isConvexConfigured,
  getConvexUrl,
} from "./backend";
export type { DataBackend } from "./backend";

export {
  mapConvexProfile,
  authSessionFromConvexProfile,
  convexAuthUser,
} from "./convex/authSession";
export type { ConvexPublicProfile } from "./convex/authSession";

export {
  updateProfile,
  listProfilesByIds,
  findProfileByUsername,
  searchProfiles,
  listVxLeaderboard,
  listActiveGameSessions,
  listFriends,
  listFriendsForProfile,
  sendFriendRequest,
  respondToFriendRequest,
  cancelFriendRequest,
  removeFriendship,
  listDirectMessages,
  listInboxMessages,
  messageFromRealtimePayload,
  appendDirectMessageCache,
  seedDirectMessageCache,
  sendDirectMessage,
  createGameSession,
  updateGameSession,
  getGameSession,
  endGameSession,
  deactivateActiveSessionsForHost,
  sendSessionInvite,
  listPendingSessionInvites,
  getSessionInvite,
  acceptSessionInvite,
  declineSessionInvite,
  searchGamesLibrary,
  listGamesLibrary,
  listGamesLibraryByIds,
  upsertUserGame,
  listUserGames,
  listUserGameShelf,
  dualPartyPermissions,
  formatSocialError,
  FRIENDS_CACHE_TTL_MS,
  getCachedFriends,
  getFriendsSnapshot,
  invalidateFriendsCache,
  patchFriendsCacheFromProfileDoc,
  subscribeFriendsCache,
  friendsCacheFresh,
} from "./appwrite/social";
export type {
  FriendsSnapshot,
  ListFriendsOptions,
  ProfileListSelect,
  ProfilePatch,
  FriendRow,
  CreateGameSessionInput,
  UpdateGameSessionPatch,
  SendSessionInviteInput,
  AcceptSessionInviteResult,
  UpsertUserGameInput,
} from "./appwrite/social";

export {
  NETPLAY_ALLOWLIST_SYSTEMS,
  DEFAULT_NETPLAY_RELAY,
  DEFAULT_NETPLAY_PORT,
  NETPLAY_RELAY_HOSTS,
  isNetplayAllowlistedSystem,
  resolveRelayConnectHost,
  defaultNetplayMode,
  sanitizeNetplayNick,
  generateNetplayPassword,
} from "./netplay";
export type { NetplayAllowlistSystem } from "./netplay";

/** @deprecated Use createAppwriteClient — Supabase backend retired. */
export { createSupabaseClient } from "./supabase/client";
/** @deprecated */
export type { SupabaseEnv } from "./supabase/client";

export {
  useGamepadNavigation,
  scrollFocusIntoNearestPort,
  resolveVerticalScrollPort,
  isVerticallyScrollablePort,
  isGamepadConnected,
  isLiveGamepad,
  resolveGamepadSlot,
  detectPadFamily,
  padHintLabels,
  CONSOLE_CHROME_FOCUS_ID,
  markPadDrivingUi,
  PAD_ACTIVE_CLASS,
} from "./hooks/useGamepad";
export type {
  GamepadNavigationState,
  GamepadAction,
  UseGamepadNavigationOptions,
  PadFamily,
} from "./hooks/useGamepad";
export {
  pickSpatialNeighbor,
  pickSpatialNeighborFromElements,
  isInDirection,
  primaryAxisGap,
  crossAxisGap,
  SPATIAL_BAND_SLOP,
  SPATIAL_ROW_BAND_SLOP,
} from "./hooks/spatialNav";
export type { SpatialRect, SpatialDirection } from "./hooks/spatialNav";

export { VexisLogo } from "./components/VexisLogo";
export type {
  VexisLogoProps,
  VexisLogoVariant,
  VexisLogoLayout,
  VexisLogoSize,
} from "./components/VexisLogo";

export { ControllerTester } from "./components/ControllerTester";
export type {
  ControllerTesterProps,
  ControllerLayout,
} from "./components/ControllerTester";

export { VexisFooter } from "./components/VexisFooter";
export type {
  VexisFooterProps,
  VexisFooterVariant,
} from "./components/VexisFooter";

export { LegalPageLayout } from "./components/LegalPageLayout";
export type {
  LegalPageLayoutProps,
  LegalSection,
} from "./components/LegalPageLayout";

export {
  VexisAvatar, // pragma: allowlist secret
  resolveAvatarSrc,
  AVATAR_POOL_SIZE,
  DEFAULT_AVATAR_SRC,
  AVATAR_SILHOUETTE_SRC,
  AVATAR_CROP_DEFAULT,
  AVATAR_CROP_OVERRIDES,
  poolCropScale,
} from "./components/VexisAvatar"; // pragma: allowlist secret
export {
  canonicalPoolAvatarSrc,
  extractPoolAvatarSrc,
  isFileProtocolRenderer,
  poolSrcFromLegacyUploadName,
  renderableAvatarSrc,
} from "./avatars/resolveAvatarSrc";
export type {
  VexisAvatarProps, // pragma: allowlist secret
  VexisAvatarSize, // pragma: allowlist secret
} from "./components/VexisAvatar"; // pragma: allowlist secret

export { useMedalUnlock } from "./hooks/useMedalUnlock";
export type {
  UseMedalUnlockOptions,
  UseMedalUnlockResult,
  MedalToastItem,
} from "./hooks/useMedalUnlock";

export {
  buildViewedUserMedalCatalog,
  synthesizeRaMedalEntry,
  tierForRaPoints,
  unlockIdsFromMedalsAndTrophies,
  synthesizeRaMedalStub,
  vxForMedalTier,
  withSystemMedalSeed,
} from "./medals/viewedCatalog";
export {
  buildMedalGameBadgeMaps,
  buildViewerTrophyGameIdByAch,
  resolveMedalGameId,
  resolveShelfGameForTrophy,
} from "./medals/medalGameBadge";
export type { MedalGameBadgeMeta } from "./medals/medalGameBadge";
export {
  EMPTY_KONAMI_PAD,
  KONAMI_SEQUENCE,
  KONAMI_STICK_DEADZONE,
  isKonamiToken,
  konamiPadEvent,
  sampleKonamiPad,
  stepKonami,
  stepKonamiKey,
  stepKonamiPadEvent,
} from "./medals/konami";
export type { KonamiPadHeld, KonamiStep, KonamiToken } from "./medals/konami";
export {
  CARTRIDGE_BLOW_MEDAL_ID,
  CARTRIDGE_BLOW_WINDOW_MS,
  EMPTY_CARTRIDGE_BLOW,
  EMPTY_WINDOW_SHOPPER,
  FRIDAY_NIGHT_COUCH_MEDAL_ID,
  MEMORY_CARD_FULL_MEDAL_ID,
  WINDOW_SHOPPER_FILTER_IDS,
  WINDOW_SHOPPER_MEDAL_ID,
  WINDOW_SHOPPER_PREVIEW_TARGET,
  deserializeWindowShopper,
  isMemoryCardFull,
  serializeWindowShopper,
  stepCartridgeBlowExit,
  stepCartridgeBlowLaunch,
  stepWindowShopperFilter,
  stepWindowShopperPreview,
} from "./medals/easterEggMedals";
export type {
  CartridgeBlowPhase,
  CartridgeBlowState,
  CartridgeBlowStep,
  WindowShopperFilterId,
  WindowShopperState,
  WindowShopperStep,
} from "./medals/easterEggMedals";

export {
  SYSTEM_MEDALS_SEED,
  PIONEER_MEDAL_ID,
  MEDAL_TIER_COLORS,
  MEDAL_TIER_VX,
  MEDAL_TIER_SHORT,
  MEDAL_INDIGO,
  CATALOG_ONLY_MEDAL_IDS,
  RETIRED_SYSTEM_MEDAL_IDS,
  RETIRED_SYSTEM_MEDALS,
  isRetiredSystemMedal,
  medalById,
  computeSyncLevel,
  computeVxFromMedals,
  isBountyCatalogMedal,
} from "./medals/catalog";

export {
  IN_GAME_STALE_MS,
  AWAY_AFTER_MS,
  OFFLINE_AFTER_MS,
  resolvePresence,
  displayPresenceStatus,
  isPresenceActive,
  presenceStatusLabel,
  formatPresenceRelativeAge,
  canShowPresenceLastOnline,
  presenceChromeLabel,
} from "./presence";
export type {
  ResolvedPresence,
  DisplayPresenceStatus,
  PresenceProfileFields,
  PresenceRelativeDensity,
  PresenceChromeOptions,
} from "./presence";

export {
  PROFILE_BANNER_THEMES,
  DEFAULT_BANNER_THEME,
  normalizeBannerTheme,
} from "./profile/bannerThemes";
export type { ProfileBannerThemeId } from "./profile/bannerThemes";

export {
  AVATAR_FRAME_IDS,
  AVATAR_FRAMES,
  AVATAR_COLORS,
  AVATAR_COLOR_IDS,
  AVATAR_FX,
  AVATAR_FX_IDS,
  DEFAULT_AVATAR_FRAME,
  isAvatarFrameId,
  isAvatarColorId,
  isAvatarFxId,
  parseAvatarFrame,
  serializeAvatarFrame,
  normalizeAvatarFrame,
  avatarFrameUnlocked,
  avatarColorUnlocked,
  avatarFxUnlocked,
  avatarFrameUnlockLabel,
  avatarFrameUnlockShortLabel,
  equippedChromeLabel,
  resolvePersistedAvatarFrame,
} from "./profile/avatarFrames";
export type {
  AvatarFrameId,
  AvatarFrameDef,
  AvatarColorId,
  AvatarColorDef,
  AvatarFxId,
  AvatarFxDef,
  EquippedAvatarChrome,
} from "./profile/avatarFrames";

export { AvatarChromePicker } from "./components/AvatarChromePicker"; // pragma: allowlist secret
export type {
  AvatarChromePickerProps,
  AvatarChromeOpenSection,
} from "./components/AvatarChromePicker";

export {
  localDateKey,
  calendarDayDiff,
  bumpPlayStreak,
  shouldSyncPlayStreak,
  reconcilePlayStreakWithCloud,
  replayPlayStreak,
  activePlayStreakDays,
  createPlayStreakSync,
  streakStorageKey,
  readLocalPlayStreak,
  writeLocalPlayStreak,
} from "./profile/playStreak";
export type {
  PlayStreakState,
  PlayStreakCloudFields,
  PlayStreakCloudPatch,
  PlayStreakSyncOptions,
} from "./profile/playStreak";
export { usePlayStreakSync } from "./hooks/usePlayStreakSync";

export {
  localHour,
  localWeekday,
  isFridayNightCouchLocal,
  isNightOwlLocalHour,
  isNightShiftLocalHour,
} from "./time/localClock";

export {
  discriminatorFromId,
  formatFriendTag,
  formatGamertag,
  copyText,
  isVexisFounder,
  FAVORITE_SYSTEM_OPTIONS,
} from "./profile/identity";

export {
  ON_THIS_DAY_ENTRIES,
  onThisDayKey,
  getOnThisDay,
} from "./trivia/onThisDay";
export type { OnThisDayEntry } from "./trivia/onThisDay";

export {
  BOUNTY_MEDAL_IDS,
  BOUNTY_POOL,
  WEEKLY_BOUNTIES,
  getWeekId,
  getWeeklyBountyWeekStartAt,
  getNextWeeklyBountyResetAt,
  formatWeeklyBountyResetCountdown,
  hashWeekId,
  getWeeklyBounties,
  bountyAwardKey,
  emptyBountyProgress,
  bountyProgressValue,
  bountyComplete,
  bountyProgressLabel,
  bountyStorageKey,
  readBountyProgress,
  writeBountyProgress,
  isHandheldSystem,
  isPolygonSystem,
  isNightShiftHour,
  trackBountyGameLaunch,
  trackBountyConsoleLaunch,
  trackBountySquad,
  trackBountySquadChat,
  trackBountySquadPlay,
  trackBountyFriendInvite,
  trackBountyFavoriteLaunch,
  trackBountyPlayMs,
  markBountyClaimed,
  isBountyMedalId,
} from "./bounties/weeklyBounties";
export type {
  BountyMedalId,
  BountyCategory,
  BountyKind,
  BountyLaunchInput,
  WeeklyBountyDef,
  WeeklyBountyProgress,
} from "./bounties/weeklyBounties";

export {
  UI_SFX_PACK_IDS,
  UI_SFX_PACKS,
  DEFAULT_UI_SFX_PACK,
  isUiSfxPackId,
  normalizeUiSfxPack,
  uiSfxPackUnlocked,
  uiSfxPackStorageKey,
  readLocalUiSfxPack,
  writeLocalUiSfxPack,
} from "./audio/sfxPacks";
export type { UiSfxPackId, UiSfxPackDef } from "./audio/sfxPacks";

export {
  AMBIENT_PAD_PACK_IDS,
  AMBIENT_PAD_PACKS,
  DEFAULT_AMBIENT_PAD_PACK,
  isAmbientPadPackId,
  normalizeAmbientPadPack,
  ambientPadPackStorageKey,
  readLocalAmbientPadPack,
  writeLocalAmbientPadPack,
} from "./audio/ambientPacks";
export type {
  AmbientPadPackId,
  AmbientPadPackDef,
} from "./audio/ambientPacks";

export {
  listMedalsCatalog,
  listUserMedals,
  listUserTrophies,
  invalidateUserMedalsCache,
  invalidateUserTrophiesCache,
  seedUserMedalsCache,
  requestMedalAward,
  mapMedalPayload,
} from "./medals/api";
export type { AwardMedalResult } from "./medals/api";
export {
  wasAwardedThisSession,
  markAwardedThisSession,
  unmarkAwardedThisSession,
  clearSessionAwardedGate,
} from "./medals/sessionAwardGate";

export {
  MEDALS_CATALOG_CACHE_VERSION,
  readCachedMedalsCatalog,
  writeCachedMedalsCatalog,
  clearCachedMedalsCatalog,
} from "./medals/catalogCache";

export {
  medalsCatalogSnapshotUrl,
  fetchMedalsCatalogSnapshot,
  snapshotEntryToCatalog,
} from "./medals/catalogSnapshot";

export {
  fetchMedalUnlockCounts,
  medalUnlockCountsSnapshotUrl,
  clearMedalUnlockCountsCache,
} from "./medals/unlockCountsSnapshot";

export {
  fetchProfileCardsByIds,
  fetchProfileCardByUsername,
  fetchProfileCardsSearch,
  clearProfileCardSnapshotCache,
} from "./appwrite/profileCardSnapshot";

export {
  fetchGamesLibraryByIds,
  fetchGamesLibrarySearch,
  fetchGamesLibraryList,
  clearGamesLibrarySnapshotCache,
} from "./appwrite/gamesLibrarySnapshot";

export {
  localUnlockedStorageKey,
  readLocalUnlockedMedals,
  persistLocalUnlockedMedal,
  persistLocalUnlockedMedals,
} from "./medals/localUnlocked";

export {
  ensureProgressLoaded,
  getProgressSnapshot,
  isProgressServerHydrated,
  seedProgressFromLocalCache,
  subscribeProgress,
  setProgressProfile,
  optimisticUnlockMedal,
  applyAwardedProgress,
  upsertCatalogEntries,
  clearProgressStore,
} from "./medals/progressStore";
export type { ProgressSnapshot } from "./medals/progressStore";

export {
  subscribeCollections,
  subscribeMessages,
  subscribeSocialInbox,
  subscribeSessionInvites,
  subscribeProfiles,
  isRealtimePollFallback,
} from "./appwrite/realtime";
export type {
  RealtimeUnsubscribe,
  CollectionEvent,
} from "./appwrite/realtime";

export { MedalToast } from "./components/MedalToast";
export type { MedalToastProps } from "./components/MedalToast";

export { MedalBadge, resolveMedalIcon } from "./components/MedalBadge";
export type { MedalBadgeProps } from "./components/MedalBadge";

export { VxProfileHeader } from "./components/VxProfileHeader";
export type { VxProfileHeaderProps } from "./components/VxProfileHeader";

export {
  ProfileStatsHud,
} from "./components/ProfileStatsHud";
export type {
  ProfileStatsHudProps,
} from "./components/ProfileStatsHud";

export {
  MedalsShowcase,
  MEDALS_FILTER_ORDER,
  MEDALS_FILTER_CHANGED_EVENT,
  GAME_DETAIL_RA_MEDALS_EVENT,
  matchesMedalsFilter,
} from "./components/MedalsShowcase";
export type {
  MedalsShowcaseProps,
  MedalsFilter,
} from "./components/MedalsShowcase";

export { ProfileFriendsRail } from "./components/ProfileFriendsRail";
export type {
  ProfileFriendsRailProps,
  ProfileFriendsRailItem,
} from "./components/ProfileFriendsRail";

export {
  playUiSfx,
  playUiSfxForMove,
  playUiSfxForTab,
  setUiSfxMuted,
  getUiSfxMuted,
  setUiVolume,
  getUiVolume,
  onUiSfxMuteChange,
  onUiVolumeChange,
  setUiSfxPack,
  getUiSfxPack,
  onUiSfxPackChange,
  getUiAudioGraph,
  resumeUiAudio,
  resumeUiAudioAsync,
  installUiAudioUnlock,
  setUiSfxRespectReducedMotion,
} from "./audio/uiSfx";
export type { UiSfxKind } from "./audio/uiSfx";

export {
  startAmbientPad,
  stopAmbientPad,
  setAmbientPadDucked,
  isAmbientPadRunning,
  getAmbientPadPack,
  setAmbientPadPack,
} from "./audio/ambientPad";

export {
  AMBIENT_IR_SECONDS,
  AMBIENT_WET,
  AMBIENT_DRY,
  AMBIENT_DUCK_SECONDS,
  AMBIENT_RISE_SECONDS,
  AMBIENT_CYCLE_SECONDS,
  getSoundGraph,
  resumeSoundEngine,
  createDecayingNoiseIR,
  createPinkNoiseBuffer,
  createTapeHissBuffer,
  exponentialRampGain,
} from "./audio/SoundEngine";

export {
  cleanRomTitle,
  formatDisplayTitle,
  looksLikeDumpTitle,
  reorderTitleArticle,
} from "./roms/cleanTitle";
export {
  emptyGameMetadata,
  gameMetadataQuery,
  gameMetadataUrl,
  httpsArtUrl,
  isMangledRaCoverUrl,
  isPublicHttpsUrl,
  isSteamGridDbHeroUrl,
  isTitleScreenAssetUrl,
  isWideHeroBannerRemoteUrl,
  normalizeMediaUrls,
  orderGameDetailShots,
  raMediaUrl,
  raSiteUrl,
} from "./roms/gameMetadata";
export { resolveSignatureGameCover } from "./profile/signatureCover";
export type {
  SignatureLocalGame,
  SignatureShelfItem,
} from "./profile/signatureCover";
export type {
  GameMetadataRequest,
  GameMetadataResponse,
} from "./roms/gameMetadata";
export {
  DEFAULT_GAME_METADATA_WORKER_ORIGIN,
  emptyRaProgress,
  healRaBadgeArtUrl,
  isMangledRaBadgeUrl,
  raBadgeUrl,
  raProgressQuery,
  raProgressUrl,
} from "./roms/raProgress";
export type {
  RaProgressBadge,
  RaProgressRequest,
  RaProgressResponse,
} from "./roms/raProgress";
export {
  RA_VIRTUAL_INCOMPATIBLE_BASE,
  RA_VIRTUAL_PATCH_REQUIRED_BASE,
  RA_VIRTUAL_UNTESTED_BASE,
  canonicalizeRaGameId,
  decodeRaVirtualGameId,
  isRaVirtualGameId,
  inferRaHashCompatibilityFromMd5,
  snesHasCopierHeader,
} from "./roms/raVirtualGameId";
export type { RaHashCompatibility } from "./roms/raVirtualGameId";
export {
  RA_PROGRESS_CLIENT_IDLE_TTL_MS,
  RA_PROGRESS_CLIENT_NEG_TTL_MS,
  RA_PROGRESS_CLIENT_TTL_MS,
  RA_PROGRESS_LAST_GOOD_TTL_MS,
  clearRaProgressClientCache,
  clearRaProgressLastGood,
  fetchRaProgressCached,
  idleRaTargetAlreadyInConvex,
  invalidateRaProgressClientCache,
  raProgressClientCacheKey,
  peekRaBadgeUrlForAchievement,
  peekRaGameIdForAchievement,
  peekRaProgressTitleByGameId,
  readRaProgressClientCache,
  readRaProgressClientNegative,
  readRaProgressLastGood,
  writeRaProgressClientCache,
  writeRaProgressClientNegative,
} from "./roms/raProgressClientCache";
export {
  clearTtlJson,
  readTtlJson,
  writeTtlJson,
} from "./cache/ttlStorage";
export type { TtlEnvelope } from "./cache/ttlStorage";
export {
  DURABLE_BLOB_TTL_MS,
  OWN_PROFILE_SWR_TTL_MS,
  STATIC_BLOB_APP_VERSION,
  clearDurableJson,
  durableCacheKey,
  ownMedalsSwrKey,
  ownProfileSwrKey,
  readDurableJson,
  readOwnMedalsSwr,
  readOwnProfileSwr,
  writeDurableJson,
  writeOwnMedalsSwr,
  writeOwnProfileSwr,
} from "./cache/staticBlobCache";
export {
  collectRaHardcoreUnlocks,
  medalEntryFromRaHardcoreItem,
  raAwardKeyForAchievement,
  raMedalIdForAchievement,
  syncRaHardcoreUnlocks,
} from "./roms/raUnlockSync";
export type {
  RaHardcoreBatchItem,
  RaUnlockCollectResult,
  RaUnlockSyncResult,
  RaUnlockSyncTarget,
} from "./roms/raUnlockSync";
export type { RaTrophyAwardPayload } from "./medals/api";
export {
  binBasenameOwnedByCue,
  collapseCueLessMultiTrackBins,
  collapseLibraryMultiFileSets,
  collapseMultiDiscSets,
  dedupeBinWhenCueExists,
  displayConsoleSystem,
  listMultiDiscPlayOptions,
  multiDiscStemAndNumber,
  multiTrackStemAndNumber,
  normalizeConsoleDisplayName,
  gameDisplayTitle,
  romBasename,
  romDirname,
} from "./roms/libraryDisplay";
export type { MultiDiscPlayOption } from "./roms/libraryDisplay";
export {
  AMBIGUOUS_DISC_EXTENSIONS,
  inferConsoleSystemFromFilename,
  inferConsoleSystemFromPath,
  isGenericPs1DiscLabel,
  resolveConsoleSystem,
  romPathFolderKeys,
} from "./roms/consoleFromPath";
export {
  isPs1LibretroThumbnailUrl,
  LIBRETRO_REPO_BY_EXT,
  LIBRETRO_REPO_BY_SYSTEM,
  resolveLibretroThumbnailRepo,
} from "./roms/libretroThumbnails";
