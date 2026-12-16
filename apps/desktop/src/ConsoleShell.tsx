import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useConvex, useMutation } from "convex/react";
import { ConvexMedalsDataProvider } from "./lib/ConvexMedalsDataProvider";
import {
  CARTRIDGE_BLOW_MEDAL_ID,
  collectRaHardcoreUnlocks,
  formatSocialError,
  FRIDAY_NIGHT_COUCH_MEDAL_ID,
  generateNetplayPassword,
  getUiSfxMuted,
  invalidateRaProgressClientCache,
  isFridayNightCouchLocal,
  isMemoryCardFull,
  isNetplayAllowlistedSystem,
  markAwardedThisSession,
  medalEntryFromRaHardcoreItem,
  MEMORY_CARD_FULL_MEDAL_ID,
  persistLocalUnlockedMedal,
  playUiSfx,
  raAwardKeyForAchievement,
  raMedalIdForAchievement,
  readLocalPlayStreak,
  synthesizeRaMedalEntry,
  readLocalAmbientPadPack,
  readLocalUiSfxPack,
  sanitizeNetplayNick,
  searchGamesLibrary,
  setAmbientPadDucked,
  setAmbientPadPack,
  setUiSfxMuted,
  setUiSfxPack,
  setUiVolume,
  startAmbientPad,
  stopAmbientPad,
  trackBountyGameLaunch,
  trackBountyPlayMs,
  trackBountySquadPlay,
  useGamepadNavigation,
  padHintLabels,
  collapseLibraryMultiFileSets,
  listMultiDiscPlayOptions,
  getProgressSnapshot,
  mapConvexProfile,
  VexisAvatar, // pragma: allowlist secret
  MEDALS_FILTER_CHANGED_EVENT,
  GAME_DETAIL_RA_MEDALS_EVENT,
  WINDOW_SHOPPER_MEDAL_ID,
  type AuthSession,
  type ConvexPublicProfile,
  type GamepadFocusTarget,
} from "@retro-gaming/shared";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { getAppwrite } from "./lib/appwrite";
import {
  FOCUS_HARVEST_BUDGET_MS,
  FOCUS_HARVEST_MO_ENABLED,
  filterConsoleFocusCandidatesBudgeted,
  isConsoleFocusCandidate,
  mutationsAffectConsoleFocus,
  resolveDetailShotLeaveOffFocusId,
  resolveHomeGameLeaveOffFocusId,
  resolveStoreGameLeaveOffFocusId,
  sameConsoleFocusTargets,
  toConsoleFocusTargets,
} from "./lib/consoleFocus";
import {
  keepAlivePaneIsActive,
  resolveKeepAlivePane,
  shellOverlayBlocksKeepAlive,
  visitKeepAlivePane,
  type KeepAlivePaneId,
} from "./lib/consoleKeepAlive";
import { setMicroCoverDrainPaused } from "./lib/microCoverWash";
import {
  ACCOUNT_STATUS_TOGGLE_FOCUS_ID,
  accountMenuColumnJump,
  captureAccountLeaveOffFocusId,
} from "./lib/accountMenuFocus";
import {
  peerProfileFromStack,
  popPeerProfileStack,
  pushPeerProfileStack,
  replacePeerProfileStack,
  type PeerProfileEntry,
} from "./lib/peerProfileStack";
import {
  librarySearchPadNav,
  readLibrarySearchPadContext,
} from "./lib/librarySearchPadNav";
import { nudgeRangeInput } from "./lib/nudgeRangeInput";
import { useUpdatePromptBlocksPad } from "./lib/updatePromptPad";
import {
  medalIdsForPlayStats,
  recordPlaySession,
} from "./lib/medalProgressLocal";
import { recordGamePlaySession } from "./lib/gamePlaytimeLocal";
import {
  bumpLocalPlayStreak,
  playStreakCloudPatchIfNeeded,
} from "./lib/playStreakSync";
import { joinGameSession } from "./lib/netplayJoin";
import { notifyFriendshipAccepted } from "./lib/notifications";
import { isFavorite } from "./lib/favorites";
import {
  syncFavoriteToCloud,
  syncGameArtToCloud,
  syncPlayedToCloud,
} from "./lib/userGamesSync";
import { syncShelfGameToConvex } from "./lib/convexUserGames";
import { avatarById, displayAvatarSrc, getSavedAvatarId } from "./lib/avatars";
import { formatGamertag } from "./lib/identity";

function romBasename(filePath: string): string {
  const parts = filePath.replace(/\\/g, "/").split("/");
  return parts[parts.length - 1] || filePath;
}
import AccountMenu from "./components/AccountMenu";
import ButtonPromptFooter, {
  type PromptScreen,
} from "./components/ButtonPromptFooter";
import ConsoleAtmosphere from "./components/ConsoleAtmosphere";
import MedalRuntime, {
  type MedalCelebrateOpts,
} from "./components/MedalRuntime";
import {
  noteCartridgeBlowExit,
  noteCartridgeBlowLaunch,
  noteWindowShopperFilter,
  noteWindowShopperPreview,
} from "./lib/easterEggMedalSession";
import ChatToast from "./components/ChatToast";
import NowPlayingOverlay from "./components/NowPlayingOverlay";
import OnScreenKeyboard, {
  isOskField,
  type OskTarget,
} from "./components/OnScreenKeyboard";
import SystemPowerMenu from "./components/SystemPowerMenu";
import GuideMenuFlyout, {
  type GuideMenuId,
} from "./components/GuideMenuFlyout";
import FriendsChatPanel, {
  FRIENDS_SUB_TABS,
  type FriendsFocusContext,
  type FriendsLeaveOff,
  type FriendsPanelTab,
} from "./components/FriendsChatPanel";
import HomeScreen from "./screens/HomeScreen";
import StoreScreen, {
  cycleStoreFilter,
  matchStoreInstalled,
  type StoreConsoleFilter,
} from "./screens/StoreScreen";
import LibraryScreen, {
  buildLibraryFilterTabs,
  cycleLibraryFilter,
  nextLibrarySort,
  type LibraryFilterId,
} from "./screens/LibraryScreen";
import GameDetailScreen from "./screens/GameDetailScreen";
import StoreGameDetailScreen, {
  type StoreCatalogEntry,
} from "./screens/StoreGameDetailScreen";
import ChatScreen from "./screens/ChatScreen";
import AccountScreen from "./screens/AccountScreen";
import FriendProfileScreen from "./screens/FriendProfileScreen";
import SettingsScreen, {
  SETTINGS_CONTENT_CHANGED_EVENT,
} from "./screens/SettingsScreen";
import SetupWizard from "./screens/SetupWizard";
import { useIdlePresence } from "./hooks/useIdlePresence";
import { useAttractMode } from "./hooks/useAttractMode";
import { useConvexPresenceHeartbeat } from "./hooks/useConvexPresenceHeartbeat";
import { useNotifications } from "./hooks/useNotifications";
import { isConvexConfigured } from "@retro-gaming/shared";
import AttractModeOverlay from "./components/AttractModeOverlay";
import DiscSelectModal from "./components/DiscSelectModal";
import { gameDisplayTitle } from "./lib/libraryDisplay";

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

type NavId = "home" | "store" | "library" | "friends" | "chat" | "account";

type PrimaryTabId = "home" | "store" | "library" | "friends" | "profile";

type LibrarySortMode = "title" | "recent" | "system";

type NowPlaying = {
  game: LocalGame;
  mode: string;
  sessionId: string | null;
  /** True when this play used RetroArch netplay host/client. */
  netplay: boolean;
  /** Host created the Convex lobby — only host may `sessions.end`. */
  hosting?: boolean;
  /** epoch ms when play presence started — for `user_games.play_seconds`. */
  startedAt: number;
  partySize?: number;
  partyMax?: number;
};

type SettingsCategory =
  | "account"
  | "general"
  | "audio"
  | "emulator"
  | "library"
  | "controllers"
  | "friends";

type Props = {
  session: AuthSession;
  onSessionChange: (session: AuthSession | null) => void;
  /** Soft switch — Who's Playing without deleting the Appwrite session. */
  onSwitchProfile?: () => void;
};

/** Guide / Y flyout — was the permanent left rail. */
const GUIDE_MENU: { id: GuideMenuId; label: string; icon: string }[] = [
  { id: "home", label: "Home", icon: "⌂" },
  { id: "store", label: "Store", icon: "🛒" },
  { id: "library", label: "Library", icon: "▦" },
  { id: "friends", label: "Friends & Chat", icon: "👥" },
  { id: "settings", label: "Settings", icon: "⚙" },
  { id: "system", label: "System", icon: "⏻" },
];

/** Top LB/RB primary tabs — Home • Store • Library • Friends • Profile. */
const PRIMARY_TABS: { id: PrimaryTabId; label: string }[] = [
  { id: "home", label: "Home" },
  { id: "store", label: "Store" },
  { id: "library", label: "Library" },
  { id: "friends", label: "Friends" },
  { id: "profile", label: "Profile" },
];

export default function ConsoleShell({
  session,
  onSessionChange,
  onSwitchProfile,
}: Props) {
  const convex = useConvex();
  const importRaBatch = useMutation(api.medals.importRaHardcoreBatch);
  const updateMineProfile = useMutation(api.profiles.updateMine);
  const createGameSessionMut = useMutation(api.sessions.create);
  const endGameSessionMut = useMutation(api.sessions.end);
  const sendSessionInviteMut = useMutation(api.sessions.sendInvite);
  const respondSessionInviteMut = useMutation(api.sessions.respondInvite);
  const setPresenceStatus = useMutation(api.profiles.setStatus);
  const importRaBatchRef = useRef(importRaBatch);
  importRaBatchRef.current = importRaBatch;
  const endGameSessionRef = useRef(endGameSessionMut);
  endGameSessionRef.current = endGameSessionMut;
  const setPresenceStatusRef = useRef(setPresenceStatus);
  setPresenceStatusRef.current = setPresenceStatus;
  const respondFriendship = useMutation(api.friendships.respond);
  const [nav, setNav] = useState<NavId>("home");
  /** Lazy keep-alive — mount each primary pane once, then show/hide. */
  const [visitedPanes, setVisitedPanes] = useState<Set<KeepAlivePaneId>>(
    () => new Set(["home"]),
  );
  const [games, setGames] = useState<LocalGame[]>([]);
  const [selected, setSelected] = useState<LocalGame | null>(null);
  /** After Game Details B — restore pad focus to this Library tile (not Search). */
  const [libraryLeaveOffFocusId, setLibraryLeaveOffFocusId] = useState<
    string | null
  >(null);
  /** After Home → Details B — restore pad focus to that game tile (not Resume). */
  const [homeLeaveOffFocusId, setHomeLeaveOffFocusId] = useState<string | null>(
    null,
  );
  /**
   * In-session leave-off — open Game Details per Home/Library tab (Friends
   * profileOpen class). Survives LB/RB / top-nav swap; B closes clears it.
   */
  const [homeLeaveOffGameId, setHomeLeaveOffGameId] = useState<string | null>(
    null,
  );
  const [libraryLeaveOffGameId, setLibraryLeaveOffGameId] = useState<
    string | null
  >(null);
  /** Store catalog entry open in unified Game Details (pre- or post-install). */
  const [selectedStoreEntry, setSelectedStoreEntry] =
    useState<StoreCatalogEntry | null>(null);
  /** After Store Details B — restore pad focus to this Store card. */
  const [storeLeaveOffFocusId, setStoreLeaveOffFocusId] = useState<
    string | null
  >(null);
  /** Game Details Highlights lightbox open — harvest dep (MO off). */
  const [shotLightboxOpen, setShotLightboxOpen] = useState(false);
  /** Multi-disc Play picker — choose Disc N before launch. */
  const [discPicker, setDiscPicker] = useState<{
    title: string;
    discs: Array<{ id: string; label: string; subtitle?: string; game: LocalGame }>;
    opts?: { hostNetplay?: boolean; resumeSlot?: number | null };
  } | null>(null);
  /** After lightbox B — restore pad focus to that Highlights thumb. */
  const [detailShotLeaveOffFocusId, setDetailShotLeaveOffFocusId] = useState<
    string | null
  >(null);
  const [storeFilterId, setStoreFilterId] =
    useState<StoreConsoleFilter>("all");
  const [storeQuickInstallNonce, setStoreQuickInstallNonce] = useState(0);
  const [storeOpenDetailsNonce, setStoreOpenDetailsNonce] = useState(0);
  const [storeInstallProgress, setStoreInstallProgress] = useState<{
    catalogId: string;
    phase: string;
    percent?: number;
    message: string;
  } | null>(null);
  const [storeInstallingId, setStoreInstallingId] = useState<string | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  /** Game ids added by the latest Refresh — Library shows light placeholders until covers settle. */
  const [freshGameIds, setFreshGameIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [hint, setHint] = useState("Confirm · Back · Guide · LB/RB tabs");
  const [launchStatus, setLaunchStatus] = useState<string | null>(null);
  /** Soft progress while auto-fetching a libretro core (0–100). */
  const [coreProgress, setCoreProgress] = useState<number | null>(null);
  /** First-run tip when entering gameplay (Guide available) — never on return. */
  const [exitTip, setExitTip] = useState<string | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [chatPeer, setChatPeer] = useState<{
    id: string;
    label: string;
  } | null>(null);
  const [clock, setClock] = useState(() => formatClock());
  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsCategory, setSettingsCategory] =
    useState<SettingsCategory>("account");
  const [friendsCount, setFriendsCount] = useState(0);
  const [systemOpen, setSystemOpen] = useState(false);
  /** Guide / Y left flyout (not a permanent rail). */
  const [guideMenuOpen, setGuideMenuOpen] = useState(false);
  /** Pad land target when reopening Guide (e.g. B from Settings → Settings row). */
  const [guideMenuFocusId, setGuideMenuFocusId] = useState<GuideMenuId | null>(
    null,
  );
  /** Settings opened from Guide — B closes Settings only and restores Guide. */
  const settingsFromGuideRef = useRef(false);
  /** Friends opened from Guide — B backs Chat→Friends→Main→Close. */
  const friendsFromGuideRef = useRef(false);
  /** Friends & Chat right panel (blur underneath). */
  /** @deprecated Prefer nav === "friends"; kept as alias for open state. */
  const [friendsPanelOpen, setFriendsPanelOpen] = useState(false);
  const [friendsPanelTab, setFriendsPanelTab] =
    useState<FriendsPanelTab>("friends");
  /** In-session leave-off — subtab is friendsPanelTab; peer/focus live here. */
  const [friendsLeaveOff, setFriendsLeaveOff] = useState<FriendsLeaveOff>({
    peer: null,
    chatFocused: false,
    focusId: null,
    profileOpen: false,
  });
  const friendsPanelTabRef = useRef(friendsPanelTab);
  friendsPanelTabRef.current = friendsPanelTab;
  const friendsLeaveOffRef = useRef(friendsLeaveOff);
  friendsLeaveOffRef.current = friendsLeaveOff;
  const gamesRef = useRef(games);
  gamesRef.current = games;
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const selectedStoreEntryRef = useRef(selectedStoreEntry);
  selectedStoreEntryRef.current = selectedStoreEntry;
  const navRef = useRef(nav);
  navRef.current = nav;
  const homeLeaveOffGameIdRef = useRef(homeLeaveOffGameId);
  homeLeaveOffGameIdRef.current = homeLeaveOffGameId;
  const libraryLeaveOffGameIdRef = useRef(libraryLeaveOffGameId);
  libraryLeaveOffGameIdRef.current = libraryLeaveOffGameId;

  /** Stamp open Details onto the current Home/Library tab before unmounting. */
  const stampSelectedGameLeaveOff = useCallback(() => {
    const cur = selectedRef.current;
    if (!cur) return;
    const tab = navRef.current;
    if (tab === "home") {
      homeLeaveOffGameIdRef.current = cur.id;
      setHomeLeaveOffGameId(cur.id);
    } else if (tab === "library") {
      libraryLeaveOffGameIdRef.current = cur.id;
      setLibraryLeaveOffGameId(cur.id);
    }
  }, []);

  /** Restore leave-off Details for Home/Library, or clear when landing elsewhere. */
  const restoreOrClearSelectedGame = useCallback((id: NavId): LocalGame | null => {
    if (id === "home" || id === "library") {
      const leaveId =
        id === "home"
          ? homeLeaveOffGameIdRef.current
          : libraryLeaveOffGameIdRef.current;
      const restored = leaveId
        ? (gamesRef.current.find((g) => g.id === leaveId) ?? null)
        : null;
      // Stale id (removed ROM) — drop leave-off so the grid shows.
      if (leaveId && !restored) {
        if (id === "home") {
          homeLeaveOffGameIdRef.current = null;
          setHomeLeaveOffGameId(null);
        } else {
          libraryLeaveOffGameIdRef.current = null;
          setLibraryLeaveOffGameId(null);
        }
      }
      setSelected(restored);
      setSelectedStoreEntry(null);
      if (restored) {
        setShotLightboxOpen(false);
        setDetailShotLeaveOffFocusId(null);
      }
      return restored;
    }
    setSelected(null);
    setSelectedStoreEntry(null);
    return null;
  }, []);
  const [friendsFocusCtx, setFriendsFocusCtx] =
    useState<FriendsFocusContext>("other");
  const [friendsOptionsKey, setFriendsOptionsKey] = useState(0);
  /** Bump to toggle Quick Chat radial (Y while in chat). */
  const [friendsQuickChatKey, setFriendsQuickChatKey] = useState(0);
  /** Portaled Profile Edit / Avatar picker — trap pad + block LB/RB. */
  const [portalPadLock, setPortalPadLock] = useState<
    "profile-edit" | "avatar-picker" | "link-ra" | null
  >(null);
  /** Friend Profile head-to-head Compare popup is open (Close / B only). */
  const [compareOpen, setCompareOpen] = useState(false);
  /** Bump to dismiss Options / Quick Chat without leaving Friends. */
  const [friendsOverlayDismissKey, setFriendsOverlayDismissKey] = useState(0);
  /** A / X / Right from a settings category → land on first right-pane control. */
  const [settingsPaneFocus, setSettingsPaneFocus] = useState<{
    id: string;
    nonce: number;
  } | null>(null);
  /**
   * Account menu column jump (D-pad L/R + LT/RT) → land on menu row or
   * Weekly Bounty card. Spatial row-band often misses the right column.
   */
  const [accountMenuFocus, setAccountMenuFocus] = useState<{
    id: string;
    nonce: number;
  } | null>(null);
  /**
   * Leave-off before Account open — Back/close restores this pad id.
   * Cleared when another overlay takes over or after a short post-close land.
   */
  const [accountLeaveOffFocusId, setAccountLeaveOffFocusId] = useState<
    string | null
  >(null);
  /** System → About update actions — bump reset so Restart/Download win over Back. */
  const [systemPreferredFocus, setSystemPreferredFocus] = useState<{
    id: string;
    nonce: number;
  } | null>(null);
  // Stable identity — inline arrow re-fired About layout effect every shell
  // paint and kept resetting pad focus on Check for updates (A/B felt dead).
  const bumpSystemPreferredFocus = useCallback((id: string) => {
    setSystemPreferredFocus({ id, nonce: Date.now() });
  }, []);
  /**
   * Friend Profile navigation stack — Friends/Own Profile start a root entry;
   * rail drills push; B/Back pops (selectors like Compare dismiss first).
   */
  const [peerProfileStack, setPeerProfileStack] = useState<PeerProfileEntry[]>(
    [],
  );
  const peerProfile = peerProfileFromStack(peerProfileStack);
  const peerProfileStackRef = useRef(peerProfileStack);
  peerProfileStackRef.current = peerProfileStack;
  const [emulatorRunning, setEmulatorRunning] = useState(false);
  const emulatorRunningRef = useRef(false);
  emulatorRunningRef.current = emulatorRunning;
  /** In-game Guide overlay (not shell Guide menu) — pause mid-play RA polls. */
  const [inGameGuideOpen, setInGameGuideOpen] = useState(false);
  const [libraryFilterId, setLibraryFilterId] =
    useState<LibraryFilterId>("all");
  const [librarySortMode, setLibrarySortMode] =
    useState<LibrarySortMode>("title");
  const [guideHotkeyHint, setGuideHotkeyHint] = useState(
    "Guide / Start+Select · Ctrl+Shift+G",
  );
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardChecked, setWizardChecked] = useState(false);
  const [nowPlaying, setNowPlaying] = useState<NowPlaying | null>(null);
  const [oskTarget, setOskTarget] = useState<OskTarget | null>(null);
  const [focusTargets, setFocusTargets] = useState<GamepadFocusTarget[]>([]);
  const [focusTick, setFocusTick] = useState(0);
  const [uiMuted, setUiMutedState] = useState(false);
  const shellRef = useRef<HTMLDivElement>(null);
  const medalUnlockRef = useRef<((medalId: string) => void) | null>(null);
  const medalCelebrateRef = useRef<
    ((medalId: string, opts?: MedalCelebrateOpts) => void) | null
  >(null);
  const nowPlayingRef = useRef<NowPlaying | null>(null);
  nowPlayingRef.current = nowPlaying;
  const activePrimaryTabLabelRef = useRef<string>("Home");
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const onSessionChangeRef = useRef(onSessionChange);
  onSessionChangeRef.current = onSessionChange;

  useIdlePresence({
    userId: session.user.$id,
    profileId: session.profile?.id,
    remoteStatus: session.profile?.status ?? "offline",
    enabled: !emulatorRunning,
    session,
    onSessionChange,
  });

  // Convex Online/Away/Offline — throttled; idle/minimize → Away (not Offline).
  useConvexPresenceHeartbeat({
    enabled: isConvexConfigured() && Boolean(session.user.$id),
    userId: session.user.$id,
    forceBeat: emulatorRunning,
  });

  const notifications = useNotifications({
    session,
    enabled: true,
  });

  const refreshLibrary = useCallback(async () => {
    const list = (await window.retroConsole?.library?.list()) ?? [];
    setGames(list);
  }, []);

  // Share mute + volume with boot Sound A (Audio / Guide).
  useEffect(() => {
    let cancelled = false;
    void window.retroConsole?.settings?.get().then((s) => {
      if (cancelled) return;
      const muted = Boolean(s?.muteBootSound);
      const vol = typeof s?.uiVolume === "number" ? s.uiVolume : 1;
      setUiSfxMuted(muted);
      setUiVolume(vol);
      setUiMutedState(muted);
      const pack =
        s && typeof s.uiSfxPack === "string" && s.uiSfxPack.trim()
          ? s.uiSfxPack
          : readLocalUiSfxPack(session.user.$id);
      setUiSfxPack(pack);
      const amb =
        s && typeof s.ambientPadPack === "string" && s.ambientPadPack.trim()
          ? s.ambientPadPack
          : readLocalAmbientPadPack(session.user.$id);
      setAmbientPadPack(amb);
    });
    return () => {
      cancelled = true;
    };
  }, [session.user.$id]);

  // Play streak: reconcile local with cloud first (never flash 1 over cloud 5),
  // then bump; ≤1 Convex write/day. Only lift session chrome upward.
  useEffect(() => {
    let cancelled = false;
    const local = bumpLocalPlayStreak(session.user.$id, session.profile);
    const cloudDays = Math.max(
      0,
      Math.floor(Number(session.profile?.play_streak_days ?? 0)),
    );
    const patch = playStreakCloudPatchIfNeeded(session.profile, local);
    if (!patch) {
      if (
        session.profile &&
        local.play_streak_days > cloudDays
      ) {
        onSessionChange({
          user: session.user,
          profile: {
            ...session.profile,
            play_streak_days: local.play_streak_days,
            last_active_date: local.last_active_date,
          },
        });
      }
      return;
    }
    void updateMineProfile({
      playStreakDays: patch.playStreakDays,
      lastActiveDate: patch.lastActiveDate,
    })
      .then((raw) => {
        if (cancelled || !raw) return;
        const next = mapConvexProfile(raw as ConvexPublicProfile);
        onSessionChange({ user: session.user, profile: next });
      })
      .catch(() => {
        /* keep local only */
      });
    return () => {
      cancelled = true;
    };
    // Re-run when cloud streak hydrates so cold local 1 cannot stick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.user.$id, session.profile?.play_streak_days, session.profile?.last_active_date]);

  // Ambient menu pad while in the shell; duck when a game is running.
  // Defer past first shell paint + claimFocus settle so IR graph build does
  // not stack with harvest/covers on mid-PC (app-wide Not Responding).
  useEffect(() => {
    let cancelled = false;
    const trail = window.setTimeout(() => {
      if (!cancelled) startAmbientPad();
    }, 560);
    return () => {
      cancelled = true;
      window.clearTimeout(trail);
      stopAmbientPad();
    };
  }, []);

  useEffect(() => {
    setAmbientPadDucked(emulatorRunning);
  }, [emulatorRunning]);

  useEffect(() => {
    void refreshLibrary();
  }, [refreshLibrary]);

  useEffect(() => {
    const id = window.setInterval(() => setClock(formatClock()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const settings = await window.retroConsole?.settings?.get();
      if (cancelled || !settings) {
        if (!cancelled) setWizardChecked(true);
        return;
      }
      const needsWizard =
        !settings.setupComplete ||
        (!settings.emulatorPath.trim() && settings.libraryFolders.length === 0);
      setWizardOpen(needsWizard);
      setWizardChecked(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const api = window.retroConsole?.display;
    if (!api) return;
    void api.getFullscreen().then(setFullscreen);
    return api.onFullscreenChanged(setFullscreen);
  }, []);

  useEffect(() => {
    const unsub = window.retroConsole?.store?.onInstallProgress((payload) => {
      setStoreInstallProgress(payload);
    });
    return () => {
      unsub?.();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void window.retroConsole?.emulator?.guideHotkeys?.().then((h) => {
      if (cancelled || !h) return;
      // controllerComboLabel is already "Guide / Start+Select" — do not nest.
      const combo =
        typeof h.controllerComboLabel === "string" && h.controllerComboLabel.trim()
          ? h.controllerComboLabel.trim()
          : "Guide / Start+Select";
      const key =
        typeof h.electronLabel === "string" && h.electronLabel.trim()
          ? h.electronLabel.trim()
          : "Ctrl+Shift+G";
      setGuideHotkeyHint(`${combo} · ${key}`);
    });
    void window.retroConsole?.emulator?.isRunning?.().then((running) => {
      if (!cancelled) setEmulatorRunning(Boolean(running));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Quiet background scrape: main-process queue pushes art/RA updates via IPC.
  // Trailing-batch patches (~3 frames) — cover fill used to setGames per game
  // and re-render the whole Library grid while Jacob was LB/RB cycling.
  useEffect(() => {
    const userId = session?.user?.$id ?? null;
    const pending = new Map<string, LocalGame>();
    let flushTimer = 0;
    const flushUpdates = () => {
      flushTimer = 0;
      if (pending.size === 0) return;
      const batch = Array.from(pending.values());
      pending.clear();
      setGames((prev) => {
        let next: LocalGame[] | null = null;
        for (const game of batch) {
          let idx = prev.findIndex((g) => g.id === game.id);
          // Path-heal when scrape resolved a rematched row under a new id —
          // dropping the IPC left N64 covers/DETAILS stuck as placeholders.
          if (idx < 0 && game.filePath) {
            const want = game.filePath
              .replace(/\\/g, "/")
              .replace(/\/+$/, "")
              .toLowerCase();
            idx = prev.findIndex(
              (g) =>
                (g.filePath || "")
                  .replace(/\\/g, "/")
                  .replace(/\/+$/, "")
                  .toLowerCase() === want,
            );
          }
          if (idx < 0) continue;
          if (!next) next = prev.slice();
          next[idx] = game;
        }
        return next ?? prev;
      });
      setSelected((cur) => {
        if (!cur) return cur;
        const byId = batch.find((g) => g.id === cur.id);
        if (byId) return byId;
        const want = (cur.filePath || "")
          .replace(/\\/g, "/")
          .replace(/\/+$/, "")
          .toLowerCase();
        if (!want) return cur;
        return (
          batch.find(
            (g) =>
              (g.filePath || "")
                .replace(/\\/g, "/")
                .replace(/\/+$/, "")
                .toLowerCase() === want,
          ) ?? cur
        );
      });
      for (const game of batch) {
        // Scrape often finishes after favorite/play sync — push public covers
        // so the web shelf is not stuck on letter tiles.
        if (
          userId &&
          ((game.coverRemoteUrl &&
            /^https?:\/\//i.test(game.coverRemoteUrl)) ||
            (game.bannerRemoteUrl &&
              /^https?:\/\//i.test(game.bannerRemoteUrl)) ||
            (game.screenshotUrls && game.screenshotUrls.length > 0))
        ) {
          void syncGameArtToCloud(getAppwrite(), userId, game);
        }
      }
    };
    const unsubUpdated = window.retroConsole?.library?.onGameUpdated?.(
      (game) => {
        pending.set(game.id, game);
        if (flushTimer) return;
        flushTimer = window.setTimeout(flushUpdates, 48);
      },
    );
    const unsubChanged = window.retroConsole?.library?.onLibraryChanged?.(
      (next) => {
        setGames((prev) => {
          // Main process wipe-guards before broadcast (and Remove uses
          // allowEmpty). Accept intentional [] so Advanced → Remove last
          // game is not immediately restored by this listener.
          if (!Array.isArray(next)) return prev;
          // Archive → extracted ROM rematch keeps the same id; push updated
          // console_system onto cloud favorites so the web shelf leaves ARCHIVE.
          if (userId) {
            const prevById = new Map(prev.map((g) => [g.id, g]));
            for (const game of next) {
              const was = prevById.get(game.id);
              if (
                was &&
                was.consoleSystem !== game.consoleSystem &&
                isFavorite(userId, game.id)
              ) {
                void syncFavoriteToCloud(getAppwrite(), userId, game, true);
                void syncShelfGameToConvex(convex, game, {
                  isFavorite: true,
                });
              }
            }
          }
          return next;
        });
        setSelected((cur) => {
          if (!cur) return cur;
          const byId = next.find((g) => g.id === cur.id);
          if (byId) return byId;
          // Rematch / rescan may rotate path-hash ids — recover by filePath
          // instead of keeping a stale id that breaks Play + scrape.
          const want = (cur.filePath || "")
            .replace(/\\/g, "/")
            .replace(/\/+$/, "")
            .toLowerCase();
          if (want) {
            const byPath = next.find(
              (g) =>
                (g.filePath || "")
                  .replace(/\\/g, "/")
                  .replace(/\/+$/, "")
                  .toLowerCase() === want,
            );
            if (byPath) return byPath;
          }
          return null;
        });
      },
    );
    return () => {
      if (flushTimer) window.clearTimeout(flushTimer);
      unsubUpdated?.();
      unsubChanged?.();
    };
  }, [session?.user?.$id]);

  useEffect(() => {
    const clients = getAppwrite();
    const userId = session?.user?.$id ?? null;
    if (games.length === 0) return;
    let cancelled = false;
    // Same trailing batch as onGameUpdated — catalog patchMeta used to setGames
    // per title and remount covers serially (MO→harvest storm on large shelves).
    const pending = new Map<string, LocalGame>();
    let flushTimer = 0;
    const flushPatches = () => {
      flushTimer = 0;
      if (pending.size === 0) return;
      const batch = Array.from(pending.values());
      pending.clear();
      setGames((prev) => {
        let next: LocalGame[] | null = null;
        for (const game of batch) {
          const idx = prev.findIndex((g) => g.id === game.id);
          if (idx < 0) continue;
          if (!next) next = prev.slice();
          next[idx] = game;
        }
        return next ?? prev;
      });
    };
    const queuePatch = (game: LocalGame) => {
      pending.set(game.id, game);
      if (flushTimer) return;
      flushTimer = window.setTimeout(flushPatches, 48);
    };
    (async () => {
      // Collapsed keepers only — junk Track bins must not steal the ≤48 scrape
      // / cloud-art budget (same soft filter as Library tiles).
      const scrapeShelf = collapseLibraryMultiFileSets(games);
      // Adaptive boot cap — Jacob ~8 still queues all; huge shelves enqueue less.
      const bootScrapeCap =
        scrapeShelf.length <= 24
          ? 48
          : scrapeShelf.length <= 80
            ? 24
            : scrapeShelf.length <= 200
              ? 16
              : 12;
      for (const game of scrapeShelf.slice(0, bootScrapeCap)) {
        if (cancelled) continue;
        // Queue cover / banner / RA scrape in main (no modal spam).
        // Missing public https coverRemoteUrl still needs a pass — desktop may
        // already have vexis-art:// local cache while the web shelf has nothing.
        const publicCover = Boolean(
          game.coverRemoteUrl && /^https?:\/\//i.test(game.coverRemoteUrl),
        );
        // Named_Titles remotes are not Home heroes — still queue SGDB scrape.
        const publicBanner = Boolean(
          game.bannerRemoteUrl &&
            /^https?:\/\//i.test(game.bannerRemoteUrl) &&
            !/Named_Titles/i.test(game.bannerRemoteUrl),
        );
        // Hot: missing local cover / banner / RA. https-only gaps are cold
        // (scraper-queue) — large libs used to enqueue 48× for remote fill.
        const needsCover = game.customCoverOverride
          ? false
          : !game.coverArtUrl;
        const shotCount = Array.isArray(game.screenshotUrls)
          ? game.screenshotUrls.filter(
              (u) => typeof u === "string" && u.trim(),
            ).length
          : 0;
        const needsScrape =
          needsCover ||
          !publicBanner ||
          game.raGameId == null ||
          (!game.developer &&
            !game.publisher &&
            !game.genre &&
            !game.year &&
            !game.description) ||
          shotCount < 1;
        if (needsScrape) {
          try {
            await window.retroConsole?.library?.queueScrape?.({
              id: game.id,
              filePath: game.filePath,
              contentSha1: game.contentSha1,
              contentCrc32: game.contentCrc32,
              contentMd5: game.contentMd5,
              consoleSystem: game.consoleSystem,
              title: game.title,
            });
          } catch {
            // ignore
          }
          // Yield so first shell paint / pad stay live during large enqueue.
          await new Promise<void>((r) => setTimeout(r, 0));
        }
        // Re-push public art for Cloud rows synced before remotes existed.
        if (
          userId &&
          (publicCover ||
            publicBanner ||
            (game.screenshotUrls && game.screenshotUrls.length > 0))
        ) {
          void syncGameArtToCloud(clients, userId, game);
        }
        if (!clients || game.remoteGameId || cancelled) continue;
        try {
          const hits = await searchGamesLibrary(clients, game.title);
          const hit = hits[0];
          if (!hit) continue;
          // Use in-memory row — library.list() per title re-read the full
          // shelf JSON up to 48× on shell enter (large-library main thrash).
          const current = pending.get(game.id) ?? game;
          const knownSystem = (() => {
            const cur = (game.consoleSystem || "").trim();
            if (!cur) return false;
            if (/^(unknown|archive)$/i.test(cur)) return false;
            return true;
          })();
          const patched = await window.retroConsole?.library?.patchMeta(game.id, {
            remoteGameId: hit.id,
            // Never clobber a Change Cover override with catalog art.
            coverArtUrl: current.customCoverOverride
              ? current.coverArtUrl
              : current.coverArtUrl || hit.cover_art_url,
            coverRemoteUrl: current.customCoverOverride
              ? current.coverRemoteUrl
              : current.coverRemoteUrl ||
                (hit.cover_art_url?.startsWith("http")
                  ? hit.cover_art_url
                  : current.coverRemoteUrl),
            // Keep extension-derived systems (N64/.z64) — fuzzy catalog title
            // hits must not rewrite console_system onto NES/SNES Mario rows.
            consoleSystem: knownSystem
              ? game.consoleSystem
              : hit.console_system || game.consoleSystem,
            raGameId: current.raGameId ?? hit.ra_game_id,
          });
          if (patched && !cancelled) queuePatch(patched);
        } catch {
          // Offline / empty catalog — ignore.
        }
      }
    })();
    return () => {
      cancelled = true;
      if (flushTimer) window.clearTimeout(flushTimer);
    };
  }, [games.length, session?.user?.$id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Soft focusTick bump (NOT MutationObserver). Chat Send enable / Accept busy
  // used to rely on attr MO → sync harvest. MO is permanently off for harvest
  // (#242 incomplete; 0.2.58 nuclear). Input/change/focusin cover those cases
  // without watching every cover-img childList under Library cards.
  const focusBumpTrailRef = useRef(0);
  /** Ignore soft bumps right after a harvest — pad `.focus()` fires focusin and
   * would otherwise schedule harvest → focus → focusin → harvest forever. */
  const harvestQuietUntilRef = useRef(0);
  const softFocusBump = useCallback(() => {
    if (performance.now() < harvestQuietUntilRef.current) return;
    if (focusBumpTrailRef.current) {
      window.clearTimeout(focusBumpTrailRef.current);
    }
    focusBumpTrailRef.current = window.setTimeout(() => {
      focusBumpTrailRef.current = 0;
      if (performance.now() < harvestQuietUntilRef.current) return;
      setFocusTick((n) => n + 1);
    }, 120);
  }, []);

  /**
   * Medals filter tab change (Unlocked / Locked / All / System OS / Games).
   * Must re-harvest even inside the post-paint quiet window — otherwise locked
   * (and newly visible) tiles never enter the pad/mouse target list while MO
   * is off. Double-rAF in MedalsShowcase already waited for paint; bump ASAP.
   * Same force path for Settings pane mounts (category / settings JSON load).
   */
  const forceMedalsFilterFocusBump = useCallback(() => {
    harvestQuietUntilRef.current = 0;
    if (focusBumpTrailRef.current) {
      window.clearTimeout(focusBumpTrailRef.current);
    }
    focusBumpTrailRef.current = window.setTimeout(() => {
      focusBumpTrailRef.current = 0;
      setFocusTick((n) => n + 1);
    }, 32);
  }, []);
  const forceSettingsContentFocusBump = forceMedalsFilterFocusBump;

  // Profile edit / avatar picker portal to document.body — watch body only.
  // Shell MutationObserver → focusTick is DISABLED (FOCUS_HARVEST_MO_ENABLED).
  useEffect(() => {
    const root = shellRef.current;
    const syncPortalLock = () => {
      const next = document.querySelector("[data-profile-edit]")
        ? "profile-edit"
        : document.querySelector("[data-avatar-picker]")
          ? "avatar-picker"
          : document.querySelector("[data-link-ra]")
            ? "link-ra"
            : null;
      // portalPadLock is a harvest dep — skip setState when unchanged so
      // unrelated body childList noise does not re-scan the whole shell.
      setPortalPadLock((prev) => (prev === next ? prev : next));
    };
    const syncCompareOpen = () => {
      const open = Boolean(
        document.querySelector("[data-friend-profile-compare]"),
      );
      setCompareOpen((prev) => (prev === open ? prev : open));
    };

    // Portaled Profile Edit / Avatar picker mount on body, not shell.
    const bodyMo = new MutationObserver(() => {
      syncPortalLock();
      syncCompareOpen();
    });
    bodyMo.observe(document.body, { childList: true, subtree: true });
    syncPortalLock();
    syncCompareOpen();

    // Optional legacy path — kept behind a hard kill switch for dogfood proof.
    let mo: MutationObserver | null = null;
    if (FOCUS_HARVEST_MO_ENABLED && root) {
      const bump = () => softFocusBump();
      mo = new MutationObserver((records) => {
        syncCompareOpen();
        if (mutationsAffectConsoleFocus(records)) bump();
      });
      mo.observe(root, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: [
          "disabled",
          "aria-disabled",
          "hidden",
          "data-console-focus",
          "data-account-status-open",
          "data-friend-profile-compare",
        ],
      });
    }

    // Cheap substitutes for attr MO: typing enables Chat Send; focus moves
    // after Accept/Deny remounts. Trailing debounce — never sync layout.
    // Skip pad-driven focusin (already `.is-focused`) — Store/Details open
    // used to soft-bump→re-harvest immediately after the post-paint harvest.
    const onSoft = () => softFocusBump();
    const onSoftFocusIn = (e: FocusEvent) => {
      const t = e.target;
      if (
        t instanceof HTMLElement &&
        t.classList.contains("is-focused") &&
        t.hasAttribute("data-console-focus")
      ) {
        return;
      }
      softFocusBump();
    };
    root?.addEventListener("input", onSoft, { passive: true, capture: true });
    root?.addEventListener("change", onSoft, { passive: true, capture: true });
    root?.addEventListener("focusin", onSoftFocusIn, {
      passive: true,
      capture: true,
    });
    // MedalsShowcase filter tabs — LT/RT `.click()` does not reliably focusin,
    // and mouse tab clicks land inside harvestQuietUntil. Force re-harvest so
    // locked medals (every filter) join the pad/hover set.
    // Game Details RA badges mount async after SWR — same force bump.
    window.addEventListener(
      MEDALS_FILTER_CHANGED_EVENT,
      forceMedalsFilterFocusBump,
    );
    window.addEventListener(
      GAME_DETAIL_RA_MEDALS_EVENT,
      forceMedalsFilterFocusBump,
    );
    window.addEventListener(
      SETTINGS_CONTENT_CHANGED_EVENT,
      forceSettingsContentFocusBump,
    );

    return () => {
      mo?.disconnect();
      bodyMo.disconnect();
      root?.removeEventListener("input", onSoft, true);
      root?.removeEventListener("change", onSoft, true);
      root?.removeEventListener("focusin", onSoftFocusIn, true);
      window.removeEventListener(
        MEDALS_FILTER_CHANGED_EVENT,
        forceMedalsFilterFocusBump,
      );
      window.removeEventListener(
        GAME_DETAIL_RA_MEDALS_EVENT,
        forceMedalsFilterFocusBump,
      );
      window.removeEventListener(
        SETTINGS_CONTENT_CHANGED_EVENT,
        forceSettingsContentFocusBump,
      );
      if (focusBumpTrailRef.current) {
        window.clearTimeout(focusBumpTrailRef.current);
        focusBumpTrailRef.current = 0;
      }
    };
  }, [
    softFocusBump,
    forceMedalsFilterFocusBump,
    forceSettingsContentFocusBump,
  ]);

  // Harvest AFTER paint — never useLayoutEffect. Prior sync harvest blocked
  // Chromium while screens sat mid fade → BrowserWindow #09090b black screen.
  // Dense Library: chunk candidate filter under FOCUS_HARVEST_BUDGET_MS so nav
  // cannot stall the shell into Windows Not Responding. Keep-alive panes stay
  // mounted; harvest scopes to `[data-console-pane].is-active` only.
  useEffect(() => {
    const root = shellRef.current;
    if (!root) {
      setFocusTargets([]);
      return;
    }

    let cancelled = false;
    let innerRaf = 0;
    let sliceRaf = 0;
    // Double-rAF: commit → browser paint → then harvest. Pad may lag one frame;
    // that is preferable to locking paint (Jacob black-screen class).
    const outerRaf = window.requestAnimationFrame(() => {
      innerRaf = window.requestAnimationFrame(() => {
        if (cancelled) return;

        // Portaled Profile Edit / Avatar / Link RA own their pad loops — clear
        // shell targets so lastFocusId survives close.
        const portalTrap = Boolean(
          document.querySelector(
            "[data-profile-edit], [data-avatar-picker], [data-link-ra]",
          ),
        );

        // Compare is portaled to document.body — Close is outside shellRef.
        const compareClose = compareOpen
          ? document.querySelector<HTMLElement>(
              '[data-friend-profile-compare] [data-console-focus="friend-profile-compare-close"]',
            )
          : null;
        const discSelectNodes = discPicker
          ? Array.from(
              document.querySelectorAll<HTMLElement>(
                "[data-disc-select-modal] [data-console-focus]",
              ),
            )
          : [];
        // Scope querySelectorAll to the active trap / keep-alive pane — never
        // walk hidden sibling panes (Library DOM stays mounted off-tab).
        let harvestRoots: HTMLElement[];
        if (discPicker && discSelectNodes.length > 0) {
          harvestRoots = discSelectNodes;
        } else if (compareOpen && compareClose) {
          harvestRoots = [compareClose];
        } else if (systemOpen) {
          harvestRoots = Array.from(
            root.querySelectorAll<HTMLElement>(
              "[data-system-power] [data-console-focus]",
            ),
          );
        } else if (guideMenuOpen) {
          harvestRoots = Array.from(
            root.querySelectorAll<HTMLElement>(
              "[data-guide-menu] [data-console-focus]",
            ),
          );
        } else if (menuOpen) {
          harvestRoots = Array.from(
            root.querySelectorAll<HTMLElement>(
              "[data-account-menu] [data-console-focus]",
            ),
          );
        } else if (settingsOpen) {
          harvestRoots = Array.from(
            root.querySelectorAll<HTMLElement>(
              ".settings-overlay [data-console-focus]",
            ),
          );
        } else {
          const page =
            root.querySelector<HTMLElement>(
              ".console-main [data-console-pane].is-active",
            ) ??
            root.querySelector<HTMLElement>(".console-main") ??
            root;
          const pageNodes = Array.from(
            page.querySelectorAll<HTMLElement>("[data-console-focus]"),
          );
          const chrome = [
            root.querySelector<HTMLElement>(
              '[data-console-focus="profile"]',
            ),
            root.querySelector<HTMLElement>(
              '[data-console-focus="notifications-bell"]',
            ),
          ].filter((el): el is HTMLElement => Boolean(el));
          harvestRoots = [...chrome, ...pageNodes];
        }

        const acceptNode = (el: HTMLElement): boolean => {
          if (!isConsoleFocusCandidate(el)) return false;
          if (portalTrap) return false;
          // Home / Library / Friends / Profile — LB/RB only; never D-pad/spatial.
          // Friends section tabs — LT/RT only (same underline-only chrome as primary).
          // Library / Store / Medals filter chips — LT/RT only (active = solid fill; no pad ring).
          const focusId = el.getAttribute("data-console-focus") || "";
          if (focusId.startsWith("primary-")) return false;
          if (focusId.startsWith("friends-tab-")) return false;
          if (focusId.startsWith("library-tab-")) return false;
          if (focusId.startsWith("store-filter-")) return false;
          if (focusId.startsWith("medals-filter-")) return false;
          // OSK owns its own gamepad loop — hide shell targets while open.
          if (oskTarget) return false;
          if (systemOpen) {
            return Boolean(el.closest("[data-system-power]"));
          }
          if (guideMenuOpen) {
            return Boolean(el.closest("[data-guide-menu]"));
          }
          // Friends is an in-shell page (not a focus trap) so LB/RB + chrome stay live.
          // Options / Quick Chat overlays still trap briefly.
          if (
            el.closest("[data-friend-options]") ||
            el.closest("[data-quick-chat]")
          ) {
            return Boolean(
              el.closest("[data-friend-options]") ||
                el.closest("[data-quick-chat]"),
            );
          }
          if (document.querySelector("[data-friend-options], [data-quick-chat]")) {
            return false;
          }
          // Account dropdown: trap focus to menu items only.
          // Status selector open → only Online/Away/Offline options (not Settings).
          if (menuOpen) {
            if (document.querySelector("[data-account-status-open]")) {
              return Boolean(el.closest(".account-menu-status-list"));
            }
            return Boolean(el.closest("[data-account-menu]"));
          }
          // Settings modal owns pad focus while open (no mouse traps).
          if (settingsOpen) return Boolean(el.closest(".settings-overlay"));
          if (wizardOpen) return false;
          // Game Details screenshot lightbox owns pad until closed.
          if (document.querySelector("[data-shot-lightbox]")) {
            return Boolean(el.closest("[data-shot-lightbox]"));
          }
          // Head-to-head Compare — only Close is focusable (no full-modal ring).
          if (compareOpen) {
            return focusId === "friend-profile-compare-close";
          }
          return (
            !el.closest("[data-system-power]") &&
            !el.closest("[data-account-menu]") &&
            !el.closest("[data-guide-menu]")
          );
        };

        const accepted: HTMLElement[] = [];
        let cursor = 0;
        const finishHarvest = (nodes: HTMLElement[]) => {
          if (cancelled) return;
          const next = toConsoleFocusTargets(
            nodes,
            (el, i) =>
              el.getAttribute("data-console-focus") || el.id || `focus-${i}`,
          );
          // Avoid churning useGamepad when scrape/re-render re-harvests the same
          // tile set (new array identity used to re-run scroll/align work).
          setFocusTargets((prev) =>
            sameConsoleFocusTargets(prev, next) ? prev : next,
          );
          // Pad focus() will fire capture focusin on the shell — quiet soft bumps
          // so Store/Library detail open/back/next cannot thrash harvest (MO stays off).
          // 320ms covers Library remount harvest after Back before the next open.
          harvestQuietUntilRef.current = performance.now() + 320;
        };
        const runSlice = () => {
          if (cancelled) return;
          const slice = filterConsoleFocusCandidatesBudgeted(
            harvestRoots,
            acceptNode,
            { startIndex: cursor, budgetMs: FOCUS_HARVEST_BUDGET_MS },
          );
          accepted.push(...slice.accepted);
          cursor = slice.nextIndex;
          if (!slice.done) {
            sliceRaf = window.requestAnimationFrame(runSlice);
            return;
          }
          finishHarvest(accepted);
        };
        runSlice();
      });
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(outerRaf);
      if (innerRaf) window.cancelAnimationFrame(innerRaf);
      if (sliceRaf) window.cancelAnimationFrame(sliceRaf);
    };
  }, [
    nav,
    // Id only — scrape patches replace the selected object every cover fill.
    selected?.id,
    // Store Details open/close must re-harvest (MO off). Without this, B leaves
    // detached store-detail targets → D-pad dead until LB/RB remounts nav.
    selectedStoreEntry?.id,
    // Highlights lightbox open/close must re-harvest (MO off). Without this, B
    // leaves detached detail-shot-close/prev/next → pad dead until leave/reopen.
    shotLightboxOpen,
    discPicker,
    systemOpen,
    // System → About / Check for updates swaps focus nodes with MO off — nonce
    // from onPreferredFocus must re-harvest or pad stays on detached rows.
    systemPreferredFocus?.nonce,
    guideMenuOpen,
    friendsPanelOpen,
    friendsPanelTab,
    friendsFocusCtx,
    friendsOptionsKey,
    friendsQuickChatKey,
    peerProfile,
    emulatorRunning,
    nowPlaying,
    settingsOpen,
    // Category swap remounts pane controls (MO off) — harvest with the event
    // bump; keep category in deps so open→Account/… always rescans.
    settingsCategory,
    menuOpen,
    // Account status open/close swaps focus nodes (status options ↔ Online
    // toggle) with MO off — nonce from onStatusSelectorChange must re-harvest
    // or pad stays on detached Away/Online rows after A select.
    accountMenuFocus?.nonce,
    wizardOpen,
    oskTarget,
    // Length only — full `games` identity changes on every cover scrape.
    // No MO→focusTick; async enable/disable uses softFocusBump (input/change).
    games.length,
    busy,
    focusTick,
    libraryFilterId,
    librarySortMode,
    exitTip,
    portalPadLock,
    compareOpen,
  ]);

  const openFriendsPanel = useCallback((tab?: FriendsPanelTab) => {
    // Omit tab → restore leave-off subtab (primary LB/RB / top-nav swap back).
    const nextTab = tab ?? friendsPanelTabRef.current;
    if (tab !== undefined) setFriendsPanelTab(tab);
    setFriendsPanelOpen(true);
    setNav("friends");
    // Restore Friend Profile view when leave-off says so (not Notifications deep-link).
    // Leave-off keeps the deepest open peer; stack depth is not persisted across tabs.
    const leave = friendsLeaveOffRef.current;
    if (tab === "notifications") {
      setPeerProfileStack([]);
    } else if (leave.profileOpen && leave.peer) {
      setPeerProfileStack(
        replacePeerProfileStack({
          id: leave.peer.id,
          label: leave.peer.label,
        }),
      );
    } else {
      setPeerProfileStack([]);
    }
    setGuideMenuOpen(false);
    setAccountLeaveOffFocusId(null);
    setMenuOpen(false);
    setSystemOpen(false);
    setSettingsOpen((wasOpen) => {
      if (wasOpen) playUiSfx("modalClose");
      return false;
    });
    // Keep Home/Library Details leave-off; only clear the on-screen page.
    stampSelectedGameLeaveOff();
    setSelected(null);
    const restoredProfile =
      tab !== "notifications" && leave.profileOpen && leave.peer;
    setHint(
      nextTab === "notifications"
        ? "Notifications"
        : restoredProfile
          ? `Profile · ${leave.peer!.label}`
          : "Friends & Chat",
    );
    // No page-local confirm/bed — LB/RB already plays tab SFX; shell ambient
    // stays the only bed (same as Home/Store/Library).
  }, [stampSelectedGameLeaveOff]);

  const runJoinSession = useCallback(
    async (sessionId: string, inviteId?: string | null) => {
      setBusy(true);
      setLaunchStatus(null);
      try {
        const outcome = await joinGameSession(convex, session, sessionId, {
          inviteId,
        });
        await notifications.refresh();
        if (!outcome.ok) {
          setLaunchStatus(outcome.message);
          setHint(outcome.message);
          if (outcome.code === "needs_setup") {
            setWizardOpen(true);
          }
          playUiSfx("back");
          return;
        }

        const playedGame = outcome.session;
        const profile = session.profile;
        if (profile) {
          try {
            await setPresenceStatus({
              status: "in_game",
              currentGameTitle: outcome.gameTitle,
              currentConsole: playedGame.console_system,
            });
            onSessionChange({
              user: session.user,
              profile: {
                ...profile,
                status: "in_game",
                current_game_title: outcome.gameTitle,
                current_console: playedGame.console_system,
              },
            });
          } catch {
            // Presence is best-effort.
          }
        }

        // Local library game for Now Playing chrome (may be null if only title known).
        const local =
          (await window.retroConsole?.library?.list())?.find(
            (g) =>
              (playedGame.rom_sha1 &&
                g.contentSha1?.toLowerCase() ===
                  playedGame.rom_sha1.toLowerCase()) ||
              (playedGame.rom_crc &&
                g.contentCrc32?.toLowerCase() ===
                  playedGame.rom_crc.toLowerCase()),
          ) ?? null;

        if (local) {
          const guestPlaying: NowPlaying = {
            game: local,
            mode: "emulator",
            sessionId: playedGame.id,
            netplay: true,
            hosting: false,
            startedAt: Date.now(),
            partySize: 2,
            partyMax: 2,
          };
          setNowPlaying(guestPlaying);
          setSelected(local);
          void window.retroConsole?.overlay?.setSession?.({
            gameTitle: local.title,
            netplay: true,
            canInvite: false,
            sessionId: playedGame.id,
            partyHint: "Netplay guest · Pass controller for turn-taking",
            coverArtUrl: local.coverArtUrl ?? null,
            consoleSystem: local.consoleSystem ?? null,
          });
        }
        setEmulatorRunning(true);
        playUiSfx("launch");
        setHint(`Joined ${outcome.gameTitle} · netplay · Guide opens overlay`);
        setLaunchStatus(outcome.message);
        setFriendsPanelOpen(false);
        setSystemOpen(false);
        // Friday Night Couch — join Co-Op Fri/Sat after 7 PM local.
        if (isFridayNightCouchLocal(new Date())) {
          medalUnlockRef.current?.(FRIDAY_NIGHT_COUCH_MEDAL_ID);
        }
      } catch (err) {
        const message = formatSocialError(err, "Could not join session.");
        setLaunchStatus(message);
        setHint(message);
        playUiSfx("back");
      } finally {
        setBusy(false);
      }
    },
    [convex, session, notifications, onSessionChange, setPresenceStatus],
  );

  const respondSessionInvite = useCallback(
    async (
      inviteId: string,
      action: "accepted" | "declined",
      sessionId?: string | null,
    ) => {
      if (action === "declined") {
        await respondSessionInviteMut({
          inviteId: inviteId as Id<"session_invites">,
          status: "declined",
        });
        await notifications.refresh();
        playUiSfx("back");
        setHint("Invite declined");
        return;
      }
      const sid = sessionId;
      if (!sid) throw new Error("Invite is missing a session id.");
      await runJoinSession(sid, inviteId);
    },
    [notifications, runJoinSession, respondSessionInviteMut],
  );

  const inviteFriendToSession = useCallback(
    async (peerUserId: string, label: string) => {
      const sid = nowPlaying?.sessionId;
      if (!sid || !nowPlaying?.hosting) {
        throw new Error("Host Co-Op first, then invite friends.");
      }
      await sendSessionInviteMut({
        sessionId: sid as Id<"game_sessions">,
        inviteeUserId: peerUserId as Id<"users">,
        body: `Join me in ${nowPlaying?.game.title || "a co-op session"}!`,
      });
      playUiSfx("confirm");
      setHint(`Invited ${label}`);
      awardMedal("sys_party_host");
    },
    [nowPlaying, sendSessionInviteMut, awardMedal],
  );

  // Deep link: vexis://join/{sessionId}
  useEffect(() => {
    const off = window.retroConsole?.shell?.onJoinSession?.(({ sessionId }) => {
      if (!sessionId) return;
      void runJoinSession(sessionId);
    });
    return () => {
      off?.();
    };
  }, [runJoinSession]);

  // Soft Guide reclaim → wake Chromium Gamepad without a mouse click.
  // App.tsx also bridges this for Who's Playing (shell unmounted); duplicate
  // dispatch is fine — useGamepad wakePad is trailing-throttled.
  useEffect(() => {
    const off = window.retroConsole?.shell?.onFocusRestored?.(() => {
      window.dispatchEvent(new Event("vexis:shell-focus-restored"));
    });
    return () => {
      off?.();
    };
  }, []);

  // Entering shell from Who's Playing: one soft re-harvest after paint so
  // Home tiles are pad-reachable without MO or a mouse click into the window.
  useEffect(() => {
    softFocusBump();
  }, [softFocusBump]);

  // Stable handlers — pad navigation re-renders the shell every move; inline
  // lambdas previously re-fired FriendsChatPanel effects (Invite/Accept flash).
  const onFriendsNotificationsOpened = useCallback(() => {
    notifications.markAllSeen();
  }, [notifications.markAllSeen]);

  const onFriendsNotificationsRefresh = useCallback(() => {
    void notifications.refresh();
  }, [notifications.refresh]);

  const onFriendsNotificationsClearAll = useCallback(() => {
    notifications.clearAll();
  }, [notifications.clearAll]);

  // Active DM thread — swallow toast for that peer (badge still bumps).
  useEffect(() => {
    const toast = notifications.chatToast;
    if (!toast?.fromUserId || !chatPeer?.id) return;
    if (toast.fromUserId === chatPeer.id) {
      notifications.dismissChatToast();
    }
  }, [notifications.chatToast, notifications.dismissChatToast, chatPeer?.id]);

  const openChat = useCallback((peerUserId: string, label: string) => {
    setChatPeer({ id: peerUserId, label });
    setFriendsLeaveOff({
      peer: { id: peerUserId, label, friendshipId: "" },
      chatFocused: true,
      focusId: "friends-chat-compose",
      profileOpen: false,
    });
    setFriendsPanelTab("friends");
    setFriendsPanelOpen(true);
    setNav("friends");
    setPeerProfileStack([]);
    stampSelectedGameLeaveOff();
    setSelected(null);
    setSystemOpen(false);
    setGuideMenuOpen(false);
    setSettingsOpen(false);
  }, [stampSelectedGameLeaveOff]);

  /** Friends list / Own Profile → open Friend Profile as stack root. */
  const openPeerProfileRoot = useCallback(
    (peerUserId: string, label: string) => {
      const entry: PeerProfileEntry = {
        id: peerUserId,
        label: label || peerUserId.slice(0, 8),
      };
      const next = replacePeerProfileStack(entry);
      peerProfileStackRef.current = next;
      setPeerProfileStack(next);
      return entry;
    },
    [],
  );

  /** Friend Profile rail → push another profile onto the stack. */
  const pushOpenPeerProfile = useCallback(
    (peerUserId: string, label: string) => {
      const entry: PeerProfileEntry = {
        id: peerUserId,
        label: label || peerUserId.slice(0, 8),
      };
      const next = pushPeerProfileStack(peerProfileStackRef.current, entry);
      peerProfileStackRef.current = next;
      setPeerProfileStack(next);
      // Keep leave-off on the deepest peer so Friends tab restore matches.
      setFriendsLeaveOff((prev) => {
        if (!prev.profileOpen) return prev;
        return {
          ...prev,
          peer: {
            id: entry.id,
            label: entry.label,
            friendshipId:
              prev.peer?.id === entry.id ? prev.peer.friendshipId : "",
          },
        };
      });
      setHint(`Profile · ${entry.label}`);
    },
    [],
  );

  /**
   * B / Back on Friend Profile — pop stack; last pop exits to Friends or Own
   * Profile. Compare / other selectors are dismissed earlier in onBack.
   */
  const closePeerProfile = useCallback(() => {
    const prev = peerProfileStackRef.current;
    if (prev.length > 1) {
      const next = popPeerProfileStack(prev);
      const top = peerProfileFromStack(next);
      peerProfileStackRef.current = next;
      setPeerProfileStack(next);
      if (top) {
        setHint(`Profile · ${top.label}`);
        setFriendsLeaveOff((lo) => {
          if (!lo.profileOpen) return lo;
          return {
            ...lo,
            peer: {
              id: top.id,
              label: top.label,
              friendshipId:
                lo.peer?.id === top.id ? (lo.peer.friendshipId ?? "") : "",
            },
          };
        });
      }
      softFocusBump();
      return;
    }
    peerProfileStackRef.current = [];
    setPeerProfileStack([]);
    setFriendsLeaveOff((lo) => ({ ...lo, profileOpen: false }));
    setFriendsFocusCtx("list");
    setHint(navRef.current === "account" ? "Profile" : "Friends & Chat");
    softFocusBump();
  }, [softFocusBump]);

  const onFriendsOpenGame = useCallback(
    (gameId: string) => {
      const g = games.find((x) => x.id === gameId);
      if (!g) return;
      setFriendsPanelOpen(false);
      setSelected(g);
      setLaunchStatus(null);
    },
    [games],
  );

  const onRespondFriendRequest = useCallback(
    async (friendshipId: string, status: "accepted" | "blocked") => {
      await respondFriendship({
        friendshipId: friendshipId as never,
        status,
      });
      await notifications.refresh();
      if (status === "accepted") {
        try {
          // Count-only — no peer profile joins (avoids fat listMine one-shot).
          const accepted = await convex.query(
            api.friendships.acceptedCount,
            {},
          );
          setFriendsCount(accepted);
          if (accepted >= 5) medalUnlockRef.current?.("sys_friends_5");
        } catch {
          /* best-effort */
        }
        medalUnlockRef.current?.("sys_first_friend");
      }
      playUiSfx("confirm");
      setHint(
        status === "accepted" ? "Friend request accepted" : "Request denied",
      );
    },
    [convex, notifications.refresh, respondFriendship],
  );

  const openGuideMenu = useCallback(() => {
    settingsFromGuideRef.current = false;
    friendsFromGuideRef.current = false;
    setGuideMenuFocusId(null);
    setAccountLeaveOffFocusId(null);
    setSettingsOpen((wasOpen) => {
      if (wasOpen) playUiSfx("modalClose");
      return false;
    });
    setFriendsPanelOpen(false);
    setMenuOpen(false);
    setSystemOpen(false);
    setGuideMenuOpen((wasOpen) => {
      if (!wasOpen) playUiSfx("guideOpen");
      return true;
    });
    setHint("Menu");
  }, []);

  /**
   * Close Account flyout. When `restoreFocus` is true (Back / View toggle /
   * Escape), keep leave-off so shell `initialFocusId` lands on the prior
   * control after focusResetKey leaves account-menu. Action exits
   * (Profile / Settings / Switch) pass restoreFocus:false.
   * Back already plays the pad "back" cue — skip modalClose there.
   */
  const closeAccountMenu = useCallback(
    (opts?: { restoreFocus?: boolean; playCloseSfx?: boolean }) => {
      const restore = opts?.restoreFocus !== false;
      const playSfx = opts?.playCloseSfx !== false;
      setMenuOpen((wasOpen) => {
        if (wasOpen && playSfx) playUiSfx("modalClose");
        return false;
      });
      setAccountMenuFocus(null);
      if (!restore) setAccountLeaveOffFocusId(null);
    },
    [],
  );

  /** Same Account flyout as the top profile badge (View alone / chip click). */
  const toggleAccountMenu = useCallback(() => {
    setMenuOpen((v) => {
      const next = !v;
      // Seed pad land on My profile before harvest so
      // focusResetKey + initialFocusId agree on first open.
      if (next) {
        // Stamp leave-off before account-menu wipe of lastFocusId.
        setAccountLeaveOffFocusId(captureAccountLeaveOffFocusId());
        setAccountMenuFocus((prev) => ({
          id: "account-profile",
          nonce: (prev?.nonce ?? 0) + 1,
        }));
      } else {
        setAccountMenuFocus(null);
        // Closing via toggle/View — keep leave-off for restore.
      }
      playUiSfx(next ? "modalOpen" : "modalClose");
      return next;
    });
    setSystemOpen((wasOpen) => {
      if (wasOpen) playUiSfx("guideClose");
      return false;
    });
    setGuideMenuOpen(false);
    setFriendsPanelOpen(false);
  }, []);

  const closeGuideMenu = useCallback(() => {
    setGuideMenuFocusId(null);
    friendsFromGuideRef.current = false;
    setGuideMenuOpen((wasOpen) => {
      if (wasOpen) playUiSfx("guideClose");
      return false;
    });
    setHint("Closed menu");
  }, []);

  // Notify main of Menu open/close. Focused shell → quiet pad nudge + soft FS
  // seal (no show/stealer storms). Stolen focus → soft-hold reclaim.
  // Skip the initial false so cold shell mount does not soft-hold/dismiss.
  const guideMenuHoldArmedRef = useRef(false);
  useEffect(() => {
    if (!guideMenuOpen && !guideMenuHoldArmedRef.current) return;
    guideMenuHoldArmedRef.current = true;
    window.retroConsole?.guide?.setShellMenuOpen?.(guideMenuOpen);
    // Re-harvest after open/close so Select into Settings/Friends lands pad.
    softFocusBump();
  }, [guideMenuOpen, softFocusBump]);

  const openSettings = useCallback(
    (
      category: SettingsCategory = "account",
      opts?: { fromGuide?: boolean },
    ) => {
      settingsFromGuideRef.current = Boolean(opts?.fromGuide);
      setGuideMenuFocusId(null);
      setAccountLeaveOffFocusId(null);
      setSettingsCategory(category);
      setSettingsPaneFocus(null);
      setSettingsOpen((wasOpen) => {
        if (!wasOpen) playUiSfx("modalOpen");
        return true;
      });
      setMenuOpen(false);
      setGuideMenuOpen(false);
      setFriendsPanelOpen(false);
      setSystemOpen((wasOpen) => {
        if (wasOpen) playUiSfx("guideClose");
        return false;
      });
    },
    [],
  );

  const closeSettings = useCallback(() => {
    setSettingsPaneFocus(null);
    const returnToGuide = settingsFromGuideRef.current;
    settingsFromGuideRef.current = false;
    setSettingsOpen((wasOpen) => {
      if (wasOpen) playUiSfx("modalClose");
      return false;
    });
    if (returnToGuide) {
      setGuideMenuFocusId("settings");
      setGuideMenuOpen(true);
      setHint("Menu");
    }
  }, []);

  /** First right-pane control after a settings category (A / X / Right). */
  const firstSettingsContentFocusId = useCallback((): string | null => {
    const nodes = Array.from(
      document.querySelectorAll<HTMLElement>(
        ".settings-content [data-console-focus]",
      ),
    );
    for (const el of nodes) {
      if (!isConsoleFocusCandidate(el)) continue;
      if (
        el instanceof HTMLInputElement &&
        el.type === "range" &&
        el.disabled
      ) {
        continue;
      }
      const id = el.getAttribute("data-console-focus");
      if (id) return id;
    }
    return null;
  }, []);

  /** Select/Right while Settings content still Loading… — land after harvest. */
  const pendingSettingsEnterRef = useRef(false);

  /**
   * Move pad from left nav into the active Settings page.
   * #258/#260 bumped a focus nonce but never re-harvested after settings JSON
   * load / category swap (MO off) — preferred id was missing from targets so
   * Select/Right appeared dead. Force harvest, then land via pane focus nonce.
   */
  const enterSettingsContentPane = useCallback(() => {
    forceSettingsContentFocusBump();
    const land = () => {
      const id = firstSettingsContentFocusId();
      if (!id) return false;
      pendingSettingsEnterRef.current = false;
      setSettingsPaneFocus((prev) => ({
        id,
        nonce: (prev?.nonce ?? 0) + 1,
      }));
      setHint("Settings");
      return true;
    };
    if (land()) return;
    pendingSettingsEnterRef.current = true;
    // Content may still be Loading… — retry after the forced harvest paints.
    window.setTimeout(() => {
      if (!pendingSettingsEnterRef.current) return;
      land();
    }, 48);
    window.setTimeout(() => {
      if (!pendingSettingsEnterRef.current) return;
      land();
    }, 160);
  }, [firstSettingsContentFocusId, forceSettingsContentFocusBump]);

  useEffect(() => {
    if (!settingsOpen) {
      pendingSettingsEnterRef.current = false;
      return;
    }
    if (!pendingSettingsEnterRef.current) return;
    const id = firstSettingsContentFocusId();
    if (!id) return;
    pendingSettingsEnterRef.current = false;
    setSettingsPaneFocus((prev) => ({
      id,
      nonce: (prev?.nonce ?? 0) + 1,
    }));
  }, [
    settingsOpen,
    settingsCategory,
    focusTick,
    firstSettingsContentFocusId,
  ]);

  const onSettingsCategoryChange = useCallback(
    (category: typeof settingsCategory) => {
      setSettingsCategory(category);
      forceSettingsContentFocusBump();
    },
    [forceSettingsContentFocusBump],
  );

  const firstAccountBountyFocusId = useCallback((): string | null => {
    const el = document.querySelector<HTMLElement>(
      '[data-account-menu] [data-console-focus^="account-bounty-"]',
    );
    return el?.getAttribute("data-console-focus") || null;
  }, []);

  const jumpAccountMenuFocus = useCallback((id: string) => {
    setAccountMenuFocus((prev) => ({
      id,
      nonce: (prev?.nonce ?? 0) + 1,
    }));
  }, []);

  const onAccountStatusSelectorChange = useCallback(
    ({ focusId }: { open: boolean; focusId: string | null }) => {
      if (focusId) jumpAccountMenuFocus(focusId);
    },
    [jumpAccountMenuFocus],
  );

  useEffect(() => {
    if (!menuOpen) setAccountMenuFocus(null);
  }, [menuOpen]);

  // After Back/close lands via accountLeaveOffFocusId, drop it so later
  // shell focusResetKey changes (Details B, tab swap) don't re-steal pad.
  useEffect(() => {
    if (menuOpen || !accountLeaveOffFocusId) return;
    const t = window.setTimeout(() => {
      setAccountLeaveOffFocusId(null);
    }, 450);
    return () => window.clearTimeout(t);
  }, [menuOpen, accountLeaveOffFocusId]);

  const busyRef = useRef(false);
  busyRef.current = busy;

  const openSystemMenu = useCallback((opts?: { force?: boolean }) => {
    // Mid-Play reclaim must not steal the game detail / core progress UI.
    // Explicit Guide / Y / rail still passes force (or busy is false).
    if (busyRef.current && !opts?.force) return;
    setAccountLeaveOffFocusId(null);
    setSettingsOpen((wasOpen) => {
      if (wasOpen) playUiSfx("modalClose");
      return false;
    });
    setMenuOpen(false);
    setGuideMenuOpen(false);
    setFriendsPanelOpen(false);
    // Keep the selected game — Play errors / core progress live on detail.
    // Clearing here made failed launches look like a jump into System → About.
    setUiMutedState(getUiSfxMuted());
    setSystemOpen((wasOpen) => {
      if (!wasOpen) playUiSfx("guideOpen");
      return true;
    });
    setHint("System");
  }, []);

  const closeSystemMenu = useCallback(() => {
    setSystemOpen(false);
    setHint("Closed System");
  }, []);

  const clearPresence = useCallback(
    async (opts?: { hint?: string | null }) => {
      const clients = getAppwrite();
      const profile = sessionRef.current.profile;
      const playing = nowPlayingRef.current;
      const authUserId = sessionRef.current.user.$id;

      // Clear local chrome FIRST — never wait on cloud sync (sticky Now Playing
      // + PLAYING tip after Close while RA/profile writes were still in flight).
      setExitTip(null);
      setNowPlaying(null);
      nowPlayingRef.current = null;
      void window.retroConsole?.overlay?.setSession?.(null);
      if (opts?.hint !== null) {
        setHint(opts?.hint ?? "Presence cleared");
      }

      if (playing?.game) {
        const elapsedSec = Math.max(
          0,
          Math.floor((Date.now() - playing.startedAt) / 1000),
        );
        // Local Medal counters always — works offline before cloud sync.
        const stats = recordPlaySession(authUserId, elapsedSec);
        const streakDays = Math.max(
          readLocalPlayStreak(authUserId)?.play_streak_days ?? 0,
          sessionRef.current.profile?.play_streak_days ?? 0,
        );
        for (const id of medalIdsForPlayStats(stats, streakDays)) {
          medalUnlockRef.current?.(id);
        }
        // Per-game hours for Attract / Game Details — local map only
        // (stable content/RA/library key; never Convex session writes).
        if (elapsedSec > 0) {
          recordGamePlaySession(authUserId, playing.game, elapsedSec);
        }
        // Weekly playtime / handheld / marathon bounties — local only.
        if (elapsedSec > 0) {
          const ms = elapsedSec * 1000;
          trackBountyPlayMs(authUserId, ms, {
            consoleSystem: playing.game.consoleSystem,
            sessionMs: ms,
          });
        }
        if (playing.netplay) {
          trackBountySquadPlay(authUserId);
        }
      }
      // Convex shelf — not gated on Appwrite clients (always null post hard-cut).
      // Piggyback play_seconds on this same upsert (no extra mutation).
      if (playing?.game) {
        const elapsedSec = Math.max(
          0,
          Math.floor((Date.now() - playing.startedAt) / 1000),
        );
        void syncShelfGameToConvex(convex, playing.game, {
          touchPlayed: true,
          isFavorite: isFavorite(authUserId, playing.game.id),
          ...(elapsedSec > 0 ? { playSecondsAdd: elapsedSec } : {}),
        });
      }

      // Host ends Convex lobby; guests only clear presence.
      if (playing?.hosting && playing.sessionId) {
        await endGameSessionRef
          .current({
            sessionId: playing.sessionId as Id<"game_sessions">,
          })
          .catch(() => null);
      }

      // Clear sticky in_game via Convex (Appwrite path is dead post hard-cut).
      if (
        profile &&
        (profile.status === "in_game" ||
          profile.current_game_title ||
          playing)
      ) {
        try {
          await setPresenceStatusRef.current({
            status: "online",
            currentGameTitle: null,
            currentConsole: null,
          });
          onSessionChangeRef.current({
            user: sessionRef.current.user,
            profile: {
              ...profile,
              status: "online",
              current_game_title: null,
              current_console: null,
            },
          });
        } catch {
          // ignore
        }
      }

      if (clients && profile && playing?.game) {
        try {
          const elapsedSec = Math.max(
            0,
            Math.floor((Date.now() - playing.startedAt) / 1000),
          );
          await syncPlayedToCloud(clients, authUserId, playing.game, {
            lastPlayedAt: new Date().toISOString(),
            playSecondsAdd: elapsedSec > 0 ? elapsedSec : undefined,
          });
        } catch {
          // ignore
        }
      }

      // Post-session: hardcore RA → Convex medals (independent of Appwrite).
      // Bust client progress cache so Game Details shows live unlocks next open.
      const raUser = profile?.ra_username?.trim();
      const raGameId = playing?.game?.raGameId;
      if (
        raUser &&
        typeof raGameId === "number" &&
        Number.isFinite(raGameId) &&
        raGameId > 0
      ) {
        invalidateRaProgressClientCache({
          username: raUser,
          raGameId,
        });
        try {
          const collected = await collectRaHardcoreUnlocks({
            username: raUser,
            knownUnlockedIds: getProgressSnapshot()?.unlockedIds,
            targets: [
              {
                raGameId,
                gameId: playing?.game?.remoteGameId ?? playing?.game?.id,
                title: playing?.game?.title,
              },
            ],
            limit: 24,
            // Post-session must see unlocks earned during the just-finished play.
            fresh: true,
          });
          if (collected.items.length) {
            const sync = await importRaBatchRef.current({
              items: collected.items,
            });
            const cur = sessionRef.current.profile;
            if (cur && typeof sync.vx_score === "number") {
              const nextVx = Math.max(cur.vx_score ?? 0, sync.vx_score);
              const nextSync = Math.max(
                cur.sync_level ?? 1,
                sync.sync_level ?? 1,
              );
              if (nextVx !== cur.vx_score || nextSync !== cur.sync_level) {
                onSessionChangeRef.current({
                  user: sessionRef.current.user,
                  profile: {
                    ...cur,
                    vx_score: nextVx,
                    sync_level: nextSync,
                  },
                });
              }
            }
            const itemByMedalId = new Map(
              collected.items.map((item) => [
                raMedalIdForAchievement(item.achievementId),
                item,
              ]),
            );
            for (const medalId of sync.awardedMedalIds ?? []) {
              const achMatch = /^ra-(\d+)$/.exec(medalId);
              const achId = achMatch ? Number(achMatch[1]) : 0;
              if (achId > 0) {
                markAwardedThisSession(
                  authUserId,
                  medalId,
                  raAwardKeyForAchievement(achId, true),
                );
              }
              const batchItem = itemByMedalId.get(medalId);
              const medal = batchItem
                ? medalEntryFromRaHardcoreItem(batchItem)
                : synthesizeRaMedalEntry(medalId);
              persistLocalUnlockedMedal(authUserId, medalId);
              medalCelebrateRef.current?.(medalId, {
                vx_score: sync.vx_score,
                sync_level: sync.sync_level,
                medal,
                badgeUrl: batchItem?.badgeUrl ?? null,
              });
            }
            if (sync.awarded > 0) {
              setHint(
                `${sync.awarded} RA hardcore unlock${sync.awarded === 1 ? "" : "s"} synced`,
              );
            }
          }
        } catch {
          // ignore
        }
      }
    },
    [],
  );

  const clearPresenceRef = useRef(clearPresence);
  clearPresenceRef.current = clearPresence;

  // Heal sticky in_game left from a prior crash / missing exit clear.
  useEffect(() => {
    const profile = session.profile;
    if (!profile) return;
    if (profile.status === "in_game" || profile.current_game_title) {
      void clearPresenceRef.current({ hint: null });
    }
    // Only on shell mount — launch path re-sets presence after spawn.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount heal only
  }, []);

  useEffect(() => {
    const unsub = window.retroConsole?.cores?.onProgress?.((payload) => {
      setLaunchStatus(payload.message);
      if (payload.phase === "downloading" && typeof payload.percent === "number") {
        setCoreProgress(payload.percent);
      } else if (payload.phase === "ready") {
        setCoreProgress(100);
      } else if (payload.phase === "error") {
        setCoreProgress(null);
      } else if (payload.phase === "extracting" || payload.phase === "checking") {
        setCoreProgress((prev) => (prev == null ? 0 : prev));
      }
    });
    return () => {
      unsub?.();
    };
  }, []);

  useEffect(() => {
    const unsubGuide = window.retroConsole?.shell?.onInGameGuide?.((payload) => {
      setInGameGuideOpen(Boolean(payload?.open));
    });
    return () => {
      unsubGuide?.();
    };
  }, []);

  // Memory Card Full — Guide Save may fill the last slot while Details is unmounted.
  useEffect(() => {
    const unsub = window.retroConsole?.shell?.onMedalCandidate?.((payload) => {
      if (payload?.medalId === MEMORY_CARD_FULL_MEDAL_ID) {
        medalUnlockRef.current?.(MEMORY_CARD_FULL_MEDAL_ID);
      }
    });
    return () => {
      unsub?.();
    };
  }, []);

  // Window Shopper — count the active Store filter when entering the tab.
  useEffect(() => {
    if (nav !== "store") return;
    if (noteWindowShopperFilter(storeFilterId)) {
      medalUnlockRef.current?.(WINDOW_SHOPPER_MEDAL_ID);
    }
  }, [nav, storeFilterId]);

  useEffect(() => {
    const unsub = window.retroConsole?.emulator?.onSession?.((payload) => {
      if (payload.type === "started") {
        setEmulatorRunning(true);
        setInGameGuideOpen(false);
        // Play handoff: never carry a pre-launch / mid-launch shell Menu.
        setGuideMenuOpen(false);
        setHint(`Playing ${payload.title}`);
        return;
      }
      if (payload.type === "open-guide") {
        // In-game Guide must never open shell System (LB/RB / other-app leaks).
        // Main owns overlay; this path is shell-only when no emulator is alive.
        if (emulatorRunningRef.current) {
          void window.retroConsole?.overlay?.show?.();
          return;
        }
        // Play launch / core download: Guide must not open shell Menu (0.2.87).
        if (busyRef.current) return;
        // Main reclaim / Start+Select / Ctrl+Shift+G → Guide flyout (ensure),
        // never the System power modal (that was the Guide→System leak).
        openGuideMenu();
        return;
      }
      if (payload.type === "exited") {
        setEmulatorRunning(false);
        setInGameGuideOpen(false);
        // Quit/Close → game detail without left Menu drawer (0.2.87 dogfood).
        setGuideMenuOpen(false);
        setExitTip(null);
        // Cartridge Blow exit edge (pairs with next same-game launch).
        noteCartridgeBlowExit();
        const exitRomPath = nowPlayingRef.current?.game?.filePath ?? null;
        // Wake Chromium Gamepad after hard reclaim (main sends shell:focus-restored).
        try {
          void navigator.getGamepads?.();
        } catch {
          /* ignore */
        }
        window.dispatchEvent(new Event("vexis:shell-focus-restored"));
        // End lobby + clear in_game; never leave sticky Now Playing / tip.
        // Never reopen shell Guide Menu after in-game Close/Quit.
        void (async () => {
          await clearPresenceRef.current({ hint: null });
          setHint(
            payload.reason === "guide"
              ? "Returned from game"
              : `Left ${payload.title}`,
          );
          // Memory Card Full — check Quick-Resume slots after a session ends.
          if (exitRomPath) {
            try {
              const slots =
                (await window.retroConsole?.library?.listStateSlots?.(
                  exitRomPath,
                )) ?? [];
              if (isMemoryCardFull(slots)) {
                medalUnlockRef.current?.(MEMORY_CARD_FULL_MEDAL_ID);
              }
            } catch {
              /* best-effort */
            }
          }
        })();
      }
    });
    return () => {
      unsub?.();
    };
  }, [openGuideMenu]);

  const goNav = useCallback((id: NavId): LocalGame | null => {
    // Stamp open Details onto the tab we're leaving (Friends profileOpen class).
    stampSelectedGameLeaveOff();
    setNav(id);
    // Restore per-tab Details leave-off on Home/Library; clear elsewhere.
    const restored = restoreOrClearSelectedGame(id);
    // Tile focus leave-offs only apply on B-back within the page; tab swap
    // clears them (keep-alive panes stay mounted — Details game ids stay).
    setLibraryLeaveOffFocusId(null);
    setHomeLeaveOffFocusId(null);
    setStoreLeaveOffFocusId(null);
    setSystemOpen(false);
    setMenuOpen(false);
    setGuideMenuOpen(false);
    // Clear the on-screen Friend Profile stack, but keep leave-off.profileOpen so
    // LB/RB / top-nav return to Friends restores that profile (not Options).
    setPeerProfileStack([]);
    setFriendsFocusCtx("list");
    setFriendsPanelOpen(id === "friends");
    setSettingsOpen((wasOpen) => {
      if (wasOpen) playUiSfx("modalClose");
      return false;
    });
    return restored;
  }, [stampSelectedGameLeaveOff, restoreOrClearSelectedGame]);

  /** Close Game Details and land pad focus on the opened Home/Library tile. */
  const closeSelectedGame = useCallback(() => {
    const cur = selectedRef.current;
    if (cur) {
      if (navRef.current === "home") {
        // Prefer leave-off stamped at open (Home unmounts under Details).
        setHomeLeaveOffFocusId(
          (prev) => prev ?? `home-recent-${cur.id}`,
        );
        // Explicit B — clear open-Details leave-off for this tab.
        homeLeaveOffGameIdRef.current = null;
        setHomeLeaveOffGameId(null);
      } else {
        setLibraryLeaveOffFocusId(`library-card-${cur.id}`);
        libraryLeaveOffGameIdRef.current = null;
        setLibraryLeaveOffGameId(null);
      }
    }
    setShotLightboxOpen(false);
    setDetailShotLeaveOffFocusId(null);
    setSelected(null);
  }, []);

  /** Highlights lightbox — re-harvest + stamp shot leave-off (Store/Home class). */
  const onShotLightboxChange = useCallback(
    (open: boolean, shotFocusId: string | null) => {
      setShotLightboxOpen(open);
      if (open) {
        const leaveOff = resolveDetailShotLeaveOffFocusId(shotFocusId);
        if (leaveOff) setDetailShotLeaveOffFocusId(leaveOff);
      }
    },
    [],
  );

  /** Close Store Game Details and land pad focus on the opened card. */
  const closeSelectedStoreEntry = useCallback(() => {
    const cur = selectedStoreEntryRef.current;
    if (cur) {
      // Prefer leave-off stamped at open (Store unmounts under Details).
      setStoreLeaveOffFocusId(
        (prev) => prev ?? `store-card-${cur.id}`,
      );
    }
    setSelectedStoreEntry(null);
  }, []);

  const addFolder = useCallback(async () => {
    setBusy(true);
    try {
      const result = await window.retroConsole?.library?.pickFolder();
      if (result && !result.cancelled) {
        setGames(result.games);
        setHint(`Added ${result.added} from ${result.folder}`);
        setNav("library");
        setSelected(null);
        setSystemOpen(false);
        setSettingsOpen(false);
        setMenuOpen(false);
        setGuideMenuOpen(false);
        setFriendsPanelOpen(false);
      }
    } finally {
      setBusy(false);
    }
  }, []);

  /** Rescan watched library folders — no Explorer / file picker. */
  const refreshGames = useCallback(async () => {
    // Keep current tiles visible; only disable Refresh while scan runs.
    setHint("Refreshing library…");
    setBusy(true);
    try {
      const result = await window.retroConsole?.library?.rescan?.();
      if (!result) {
        setHint("Refresh unavailable");
        return;
      }
      // Only keep the prior shelf when Refresh walked nothing (offline /
      // missing folders). An intentional empty merge (all removed / excluded)
      // must clear the grid.
      let nextFresh: ReadonlySet<string> = new Set();
      setGames((prev) => {
        if (
          Array.isArray(result.games) &&
          result.games.length === 0 &&
          prev.length > 0 &&
          (result.foldersScanned ?? 0) === 0
        ) {
          nextFresh = new Set();
          return prev;
        }
        const next = result.games ?? prev;
        if (Array.isArray(result.games) && (result.added ?? 0) > 0) {
          const before = new Set(prev.map((g) => g.id));
          nextFresh = new Set(
            result.games
              .map((g) => g.id)
              .filter((id): id is string => Boolean(id) && !before.has(id)),
          );
        } else {
          nextFresh = new Set();
        }
        return next;
      });
      setFreshGameIds(nextFresh);
      const pruned = result.pruned ?? 0;
      const rematched = result.rematched ?? 0;
      if (
        result.foldersScanned === 0 &&
        pruned === 0 &&
        (result.games?.length ?? 0) === 0
      ) {
        setHint("No watched folders — Add games first");
      } else if (result.added > 0 || pruned > 0 || rematched > 0) {
        const parts: string[] = [];
        if (result.added > 0) parts.push(`+${result.added}`);
        if (rematched > 0) parts.push(`${rematched} relinked`);
        if (pruned > 0) parts.push(`${pruned} removed`);
        setHint(
          `Library updated · ${parts.join(" · ")} · ${result.foldersScanned} folder${result.foldersScanned === 1 ? "" : "s"}`,
        );
      } else {
        setHint(
          `Library up to date · scanned ${result.foldersScanned} folder${result.foldersScanned === 1 ? "" : "s"}`,
        );
      }
    } finally {
      setBusy(false);
    }
  }, []);

  const onGuideMenuSelect = useCallback(
    (id: GuideMenuId) => {
      setGuideMenuFocusId(null);
      setGuideMenuOpen(false);
      if (id === "system") {
        friendsFromGuideRef.current = false;
        openSystemMenu({ force: true });
        // Nested panel after Menu Select — wake pad (0.2.85 regression).
        softFocusBump();
        return;
      }
      if (id === "settings") {
        friendsFromGuideRef.current = false;
        setSystemOpen((wasOpen) => {
          if (wasOpen) playUiSfx("guideClose");
          return false;
        });
        stampSelectedGameLeaveOff();
        setSelected(null);
        openSettings("account", { fromGuide: true });
        setHint("Settings");
        softFocusBump();
        return;
      }
      if (id === "friends") {
        friendsFromGuideRef.current = true;
        openFriendsPanel();
        softFocusBump();
        return;
      }
      friendsFromGuideRef.current = false;
      const restored = goNav(id);
      setHint(
        restored?.title ??
          (id === "home"
            ? "Home"
            : id === "store"
              ? "Store"
              : id === "library"
                ? "Library"
                : "Friends"),
      );
      softFocusBump();
    },
    [
      goNav,
      openSystemMenu,
      openSettings,
      openFriendsPanel,
      stampSelectedGameLeaveOff,
      softFocusBump,
    ],
  );

  const activeGuideMenuId = ((): GuideMenuId => {
    if (systemOpen) return "system";
    if (settingsOpen) return "settings";
    if (nav === "friends" || friendsPanelOpen || nav === "chat") return "friends";
    if (nav === "store") return "store";
    if (nav === "library") return "library";
    return "home";
  })();

  const activePrimaryTab = ((): PrimaryTabId => {
    if (nav === "friends" || friendsPanelOpen || nav === "chat") return "friends";
    if (nav === "account") return "profile";
    if (nav === "store") return "store";
    if (nav === "library") return "library";
    return "home";
  })();

  const activePrimaryTabLabel =
    PRIMARY_TABS.find((t) => t.id === activePrimaryTab)?.label ?? "Home";
  activePrimaryTabLabelRef.current = activePrimaryTabLabel;


  const goPrimaryTab = useCallback(
    (id: PrimaryTabId) => {
      if (id === "friends") {
        // Restore leave-off subtab + friend highlight (not default Friends).
        // Bell / notify flow still deep-links notifications separately.
        openFriendsPanel();
        return;
      }
      if (id === "profile") {
        goNav("account");
        setHint("Profile");
        return;
      }
      const restored = goNav(id);
      setHint(
        restored?.title ??
          (id === "home" ? "Home" : id === "store" ? "Store" : "Library"),
      );
    },
    [goNav, openFriendsPanel],
  );

  const cycleFriendsSubTabs = useCallback(
    (direction: -1 | 1) => {
      const idx = FRIENDS_SUB_TABS.findIndex((t) => t.id === friendsPanelTab);
      const current = idx >= 0 ? idx : 0;
      const next =
        (current + direction + FRIENDS_SUB_TABS.length) %
        FRIENDS_SUB_TABS.length;
      const tab = FRIENDS_SUB_TABS[next];
      if (!tab) return;
      setFriendsPanelTab(tab.id);
      setHint(tab.label);
      if (tab.id === "notifications") notifications.markAllSeen();
    },
    [friendsPanelTab, notifications.markAllSeen],
  );

  const cyclePrimaryTabs = useCallback(
    (direction: -1 | 1) => {
      const idx = PRIMARY_TABS.findIndex((t) => t.id === activePrimaryTab);
      const current = idx >= 0 ? idx : 0;
      const next =
        (current + direction + PRIMARY_TABS.length) % PRIMARY_TABS.length;
      const tab = PRIMARY_TABS[next];
      if (!tab) return;
      goPrimaryTab(tab.id);
    },
    [activePrimaryTab, goPrimaryTab],
  );

  const cycleLibraryFilters = useCallback(
    (direction: -1 | 1) => {
      const tabs = buildLibraryFilterTabs(collapseLibraryMultiFileSets(games));
      const next = cycleLibraryFilter(tabs, libraryFilterId, direction);
      setLibraryFilterId(next);
      const label = tabs.find((t) => t.id === next)?.label ?? next;
      setHint(`Filter · ${label}`);
    },
    [games, libraryFilterId],
  );

  // Wizard / OSK / update toast block shell pad; settings stays closed via shoulders / B.
  const updateBlocksPad = useUpdatePromptBlocksPad();

  // While RetroArch is alive, shell must NOT see the pad — Start+Select / Guide
  // are owned by main → overlay only. Enabling shell pad leaked LB/RB tab changes.
  // Profile Edit / Avatar picker own their pad loops — keep shell pad off so
  // residual A/B cannot auto-close the portal or open OSK on mount.
  const overlaysBlockPad =
    wizardOpen ||
    Boolean(oskTarget) ||
    updateBlocksPad ||
    emulatorRunning ||
    Boolean(portalPadLock);

  const openOskFor = useCallback((el: HTMLInputElement | HTMLTextAreaElement) => {
    const id =
      el.getAttribute("data-console-focus") ||
      el.getAttribute("data-osk") ||
      el.id ||
      "osk-field";
    setOskTarget({ id, element: el });
    setHint("On-screen keyboard");
  }, []);

  // Profile Edit portal owns pad — A on name/bio dispatches this to open OSK.
  useEffect(() => {
    function onOpenOsk(e: Event) {
      const el = (e as CustomEvent<unknown>).detail;
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
        openOskFor(el);
      }
    }
    window.addEventListener("vexis:open-osk", onOpenOsk);
    return () => window.removeEventListener("vexis:open-osk", onOpenOsk);
  }, [openOskFor]);

  const keepAlivePane = resolveKeepAlivePane({ nav, friendsPanelOpen });
  const keepAliveOverlayOpen = shellOverlayBlocksKeepAlive({
    selected: Boolean(selected),
    selectedStoreEntry: Boolean(selectedStoreEntry),
    peerProfile: Boolean(peerProfile),
    nav,
  });

  useEffect(() => {
    setVisitedPanes((prev) => visitKeepAlivePane(prev, keepAlivePane));
  }, [keepAlivePane]);

  const homePaneActive = keepAlivePaneIsActive({
    paneId: "home",
    activePane: keepAlivePane,
    overlayOpen: keepAliveOverlayOpen,
  });
  const storePaneActive = keepAlivePaneIsActive({
    paneId: "store",
    activePane: keepAlivePane,
    overlayOpen: keepAliveOverlayOpen,
  });
  const libraryPaneActive = keepAlivePaneIsActive({
    paneId: "library",
    activePane: keepAlivePane,
    overlayOpen: keepAliveOverlayOpen,
  });
  const friendsPaneActive = keepAlivePaneIsActive({
    paneId: "friends",
    activePane: keepAlivePane,
    overlayOpen: keepAliveOverlayOpen,
  });
  const accountPaneActive = keepAlivePaneIsActive({
    paneId: "account",
    activePane: keepAlivePane,
    overlayOpen: keepAliveOverlayOpen,
  });

  // Pause micro-cover JPEG drain while Home/Library are off-tab (keep-alive).
  useEffect(() => {
    const needWash = homePaneActive || libraryPaneActive;
    setMicroCoverDrainPaused(!needWash);
    return () => setMicroCoverDrainPaused(false);
  }, [homePaneActive, libraryPaneActive]);

  const friendsPageActive =
    (nav === "friends" || friendsPanelOpen) &&
    !peerProfile &&
    !selected &&
    !selectedStoreEntry &&
    !systemOpen &&
    !settingsOpen &&
    !guideMenuOpen &&
    !menuOpen;

  const homeActive =
    nav === "home" &&
    !selected &&
    !selectedStoreEntry &&
    !systemOpen &&
    !settingsOpen &&
    !guideMenuOpen &&
    !menuOpen;

  // Attract: Home-only, 3 min idle, no emulator / modals / Guide / picker.
  // Independent of 5 min Away presence — dismiss must not force Online.
  const attractEnabled =
    homeActive &&
    !emulatorRunning &&
    !wizardOpen &&
    !oskTarget &&
    !menuOpen &&
    !systemOpen &&
    !settingsOpen &&
    !guideMenuOpen &&
    !peerProfile &&
    !portalPadLock &&
    !updateBlocksPad;
  const attract = useAttractMode({ enabled: attractEnabled });

  const libraryActive =
    nav === "library" &&
    !selected &&
    !selectedStoreEntry &&
    !systemOpen &&
    !settingsOpen &&
    !guideMenuOpen &&
    !menuOpen;

  const storeActive =
    nav === "store" &&
    !selected &&
    !selectedStoreEntry &&
    !systemOpen &&
    !settingsOpen &&
    !guideMenuOpen &&
    !menuOpen;

  const cycleStoreFilters = useCallback(
    (direction: -1 | 1) => {
      const next = cycleStoreFilter(storeFilterId, direction);
      setStoreFilterId(next);
      if (noteWindowShopperFilter(next)) {
        medalUnlockRef.current?.(WINDOW_SHOPPER_MEDAL_ID);
      }
      const label =
        next === "all"
          ? "All"
          : next === "nes"
            ? "NES"
            : next === "gbc"
              ? "GB / GBC"
              : "GBA";
      setHint(`Filter · ${label}`);
    },
    [storeFilterId],
  );

  /** Profile / Friend Profile medals pills — LT/RT cycle Unlocked→Locked→All→System OS→Games. */
  const cycleMedalsFilters = useCallback((direction: -1 | 1) => {
    const tabs = Array.from(
      document.querySelectorAll<HTMLButtonElement>(".medals-showcase-tab"),
    );
    if (tabs.length === 0) return false;
    const activeIdx = tabs.findIndex(
      (t) =>
        t.classList.contains("is-active") ||
        t.getAttribute("aria-selected") === "true",
    );
    const i = activeIdx < 0 ? 0 : activeIdx;
    const next = (i + direction + tabs.length) % tabs.length;
    const btn = tabs[next];
    if (!btn) return false;
    btn.click();
    setHint(`Medals · ${btn.textContent?.trim() || "Filter"}`);
    return true;
  }, []);

  /** Ignore residual A/X when System just opened (launch reclaim / Guide). */
  const systemConfirmArmedRef = useRef(true);
  useEffect(() => {
    if (!systemOpen) {
      systemConfirmArmedRef.current = true;
      return;
    }
    systemConfirmArmedRef.current = false;
    const t = window.setTimeout(() => {
      systemConfirmArmedRef.current = true;
    }, 450);
    return () => window.clearTimeout(t);
  }, [systemOpen]);

  useEffect(() => {
    if (!systemOpen) setSystemPreferredFocus(null);
  }, [systemOpen]);

  /**
   * After opening Game Details from Home/Library, suppress A on detail-play
   * briefly so a held/residual confirm cannot auto-launch Play.
   */
  const detailPlayArmedRef = useRef(true);
  const prevSelectedIdRef = useRef<string | null>(null);
  useEffect(() => {
    const id = selected?.id ?? null;
    if (id && id !== prevSelectedIdRef.current) {
      detailPlayArmedRef.current = false;
      const t = window.setTimeout(() => {
        detailPlayArmedRef.current = true;
      }, 450);
      prevSelectedIdRef.current = id;
      return () => window.clearTimeout(t);
    }
    if (!id) {
      prevSelectedIdRef.current = null;
      detailPlayArmedRef.current = true;
    }
  }, [selected?.id]);

  /**
   * After OSK closes, suppress shell B briefly so residual Circle/B from
   * dismiss cannot leave Friends, change tabs, or go Home. While OSK is open
   * the shell pad loop is already disabled (`overlaysBlockPad`).
   */
  const oskBackArmedRef = useRef(true);
  const wasOskOpenRef = useRef(false);
  useEffect(() => {
    if (oskTarget) {
      wasOskOpenRef.current = true;
      oskBackArmedRef.current = false;
      return;
    }
    if (!wasOskOpenRef.current) return;
    wasOskOpenRef.current = false;
    oskBackArmedRef.current = false;
    const t = window.setTimeout(() => {
      oskBackArmedRef.current = true;
    }, 450);
    return () => window.clearTimeout(t);
  }, [oskTarget]);

  // Friend Profile + Own Profile keep LB/RB live even if Friends options/
  // quickchat ctx was left stale (would otherwise eat shoulders).
  const primaryTabsActive =
    !oskTarget &&
    !systemOpen &&
    !settingsOpen &&
    !guideMenuOpen &&
    !menuOpen &&
    !wizardOpen &&
    !portalPadLock &&
    !compareOpen &&
    (Boolean(peerProfile) ||
      nav === "account" ||
      (friendsFocusCtx !== "options" && friendsFocusCtx !== "quickchat"));

  const gamepad = useGamepadNavigation({
    targets: focusTargets,
    enabled: !overlaysBlockPad,
    // Spatial nearest-neighbor everywhere — Guide/System/Friends/menus included.
    // Index mode forced weird D-pad routes (can't always Up to nearby UI).
    mode: "spatial",
    // Entering a game from Library must reset pad focus — otherwise the
    // remembered library-card id vanishes and recovery lands on primary-home.
    // Include primary tab so LB/RB / top-nav switches drop focus off the
    // previous tab (active = solid inner pill; focus ring is separate).
    focusResetKey: systemOpen
      ? systemPreferredFocus
        ? `system:${systemPreferredFocus.nonce}`
        : "system"
      : guideMenuOpen
        ? "guide"
        : settingsOpen
          ? settingsPaneFocus
            ? `settings-pane:${settingsPaneFocus.nonce}`
            : "settings"
          : menuOpen
            ? accountMenuFocus
              ? `account-menu:${accountMenuFocus.nonce}`
              : "account-menu"
            : discPicker
              ? `disc-select:${discPicker.discs.map((d) => d.id).join(",")}`
              : compareOpen
                ? "friend-profile-compare"
                : peerProfile
                  ? `friend-profile:${peerProfile.id}`
                  : friendsPageActive
                    ? // Keep key stable across LT/RT so leave-off focusId can restore
                      // on return; tab swaps focus via FriendsChatPanel itself.
                      "friends"
                    : selected && shotLightboxOpen
                      ? `detail-lightbox:${selected.id}`
                      : selected
                        ? `detail:${selected.id}`
                        : selectedStoreEntry
                          ? `store-detail:${selectedStoreEntry.id}`
                          : `shell-${activePrimaryTab}`,
    // When Guide flyout opens, land on a menu item — never keep detail-play
    // (which is filtered out of targets and left the pad with nowhere to go).
    // Profile Edit / Avatar picker keep shell focusResetKey stable so
    // lastFocusId (Edit Profile / Change Avatar) restores after B close.
    // Account menu: always prefer My profile on first open. Without a
    // preferred id, focusResetKey "account-menu" can consume against stale
    // pre-harvest targets, then the next harvest keeps the numeric
    // activeIndex → account-status-toggle (Online) while AccountMenu's
    // DOM focus still rings My profile (:focus-visible) — dual rings.
    // Compare popup: land on Close only — never the full modal box.
    // Highlights lightbox: Close is always harvestable (prev/next may be
    // disabled). After B, prefer the stamped shot thumb over detail-play.
    initialFocusId:
      systemOpen && systemPreferredFocus
        ? systemPreferredFocus.id
        : settingsOpen && settingsPaneFocus
        ? settingsPaneFocus.id
        : menuOpen
          ? accountMenuFocus?.id ?? "account-profile"
          : guideMenuOpen
            ? `guide-menu-${activeGuideMenuId}`
            : discPicker
              ? discPicker.discs[0]
                ? `disc-select-${discPicker.discs[0].id}`
                : "disc-select-cancel"
              : compareOpen
                ? "friend-profile-compare-close"
                : friendsPageActive && friendsLeaveOff.focusId
                  ? friendsLeaveOff.focusId
                  : selected && shotLightboxOpen
                    ? "detail-shot-close"
                    : selected
                      ? detailShotLeaveOffFocusId ?? "detail-play"
                      : selectedStoreEntry
                        ? "store-detail-primary"
                        : accountLeaveOffFocusId
                          ? accountLeaveOffFocusId
                          : homeLeaveOffFocusId && homeActive
                            ? homeLeaveOffFocusId
                            : libraryLeaveOffFocusId && libraryActive
                              ? libraryLeaveOffFocusId
                              : storeLeaveOffFocusId && storeActive
                                ? storeLeaveOffFocusId
                                : null,
    onConfirm: (t) => {
      if (systemOpen && !systemConfirmArmedRef.current) return false;
      // Home/Library → Details: block residual A from clicking Play.
      if (
        selected &&
        (t.id === "detail-play" || t.id === "detail-host-party") &&
        !detailPlayArmedRef.current
      ) {
        return false;
      }
      // While Play is downloading a core / waiting on RetroArch, keep focus on
      // the game — don't let held A activate Back or other chrome.
      if (busy && !systemOpen && t.id !== "detail-back" && t.id !== "detail-play") {
        return false;
      }
      if (isOskField(t.element)) {
        openOskFor(t.element);
        return false;
      }
      // Settings left nav: A enters the right pane (category already previewed on focus).
      if (settingsOpen && t.id.startsWith("settings-cat-")) {
        enterSettingsContentPane();
        return false;
      }
      // Store browse: A / Select → Details (X = quick Install/Play). Skip card/hero click.
      if (
        storeActive &&
        (t.id.startsWith("store-card-") ||
          t.id === "store-hero-primary" ||
          t.id === "store-hero-details")
      ) {
        setStoreOpenDetailsNonce((n) => n + 1);
        setHint("Details");
        return false;
      }
      // Friends list: A / click → Message (compose + OSK). X opens Options.
      if (
        friendsPageActive &&
        friendsPanelTab === "friends" &&
        (friendsFocusCtx === "list" || friendsFocusCtx === "dm") &&
        t.id.startsWith("friends-row-")
      ) {
        setHint("Message");
        return;
      }
      // Highlighted chat history: A jumps to Type a message… + OSK (RS scrolls).
      if (friendsPageActive && t.id === "friends-chat-messages") {
        const el = document.querySelector<HTMLInputElement>(
          '[data-console-focus="friends-chat-compose"]',
        );
        el?.focus({ preventScroll: true });
        if (el) {
          window.dispatchEvent(
            new CustomEvent("vexis:open-osk", { detail: el }),
          );
        }
        setHint("Message");
        return false;
      }
      setHint(`Selected ${t.id}`);
    },
    // Friends list: Right from a hovered/focused player → Write a message.
    // Settings: Right from a category → first right-pane control.
    // Chat: highlight messages + right stick / D-pad scroll (Jacob option 1).
    onDirection: (direction, from) => {
      if (settingsOpen) {
        const activeCatId = () =>
          document
            .querySelector<HTMLElement>(
              ".settings-cat.is-active[data-console-focus]",
            )
            ?.getAttribute("data-console-focus") || null;

        // Same path as A / X / Select — bump pane focus nonce so D-pad lands in content.
        if (direction === "right" && from.id.startsWith("settings-cat-")) {
          enterSettingsContentPane();
          return false;
        }

        // Controllers uses cmap-* ids; treat any `.settings-content` focus as pane.
        const inContentPane =
          Boolean(from.element?.closest(".settings-content")) ||
          (from.id.startsWith("settings-") &&
            !from.id.startsWith("settings-cat-") &&
            from.id !== "settings-close");

        const settingsContentIds = () =>
          Array.from(
            document.querySelectorAll<HTMLElement>(
              ".settings-content [data-console-focus]",
            ),
          )
            .filter((el) => {
              if (!isConsoleFocusCandidate(el)) return false;
              // Muted → UI volume disabled; skip so pad never lands dead.
              if (
                el instanceof HTMLInputElement &&
                el.type === "range" &&
                el.disabled
              ) {
                return false;
              }
              return true;
            })
            .map((el) => el.getAttribute("data-console-focus") || "")
            .filter(Boolean);

        // Range sliders: Left/Right nudge value; Up/Down stay in pane order.
        // Prototype setter so React controlled volume/zoom actually update.
        if (
          inContentPane &&
          (direction === "left" || direction === "right") &&
          (from.id === "settings-ui-volume" || from.id === "settings-zoom")
        ) {
          const result = nudgeRangeInput(from.element, direction);
          if (result.ok) return false;
          // At floor, Left leaves to the sidebar (same as other pane rows).
          if (result.reason === "at-min" && direction === "left") {
            return activeCatId() || false;
          }
          // at-max / at-min(Right) / disabled / missing — stay put.
          return false;
        }

        // Left/Right step through pane controls (Account Manage → Switch…).
        // Left from the first control returns to the active category.
        if (
          inContentPane &&
          (direction === "left" || direction === "right")
        ) {
          const contentIds = settingsContentIds();
          const idx = contentIds.indexOf(from.id);
          if (idx < 0) {
            return direction === "left" ? activeCatId() || false : false;
          }
          const next = direction === "right" ? idx + 1 : idx - 1;
          if (next < 0) return activeCatId() || false;
          if (next >= contentIds.length) return false;
          return contentIds[next];
        }

        // Up/Down trapped in the open pane (General zoom, Audio ambient, …).
        if (
          inContentPane &&
          (direction === "up" || direction === "down")
        ) {
          const contentIds = settingsContentIds();
          const idx = contentIds.indexOf(from.id);
          if (idx < 0) return false;
          const next = direction === "down" ? idx + 1 : idx - 1;
          if (next < 0 || next >= contentIds.length) return false;
          return contentIds[next];
        }
      }
      // Account menu: two columns — menu left, Weekly Bounties right.
      // Spatial row-band (~40px) often skips the bounty stack; force the jump.
      // Status selector traps Left/Right so Settings/bounties stay unfocused.
      if (menuOpen) {
        const jump = accountMenuColumnJump(
          direction,
          from.id,
          firstAccountBountyFocusId(),
          {
            statusSelectorOpen: Boolean(
              document.querySelector("[data-account-status-open]"),
            ),
          },
        );
        if (jump !== undefined) return jump;
      }
      // Library Search: Left → Sort; Down → cover under / near far-right upper row
      // (spatial otherwise sends Down → Sort and Left has no same-row neighbor).
      if (libraryActive && from.id === "library-filter") {
        const ctx = readLibrarySearchPadContext();
        const jump = librarySearchPadNav(direction, from.id, ctx);
        if (jump !== undefined) return jump;
      }
      if (
        direction === "right" &&
        friendsPageActive &&
        friendsPanelTab === "friends" &&
        (friendsFocusCtx === "list" || friendsFocusCtx === "dm") &&
        from.id.startsWith("friends-row-")
      ) {
        return "friends-chat-compose";
      }
      // Chat pane pad graph — Friends, Parties & Groups, and Notifications.
      if (!friendsPageActive) return;

      if (from.id === "friends-chat-messages") {
        const bubbles = document.querySelector<HTMLElement>(
          ".friends-bpm-chat-bubbles",
        );
        if (direction === "up" || direction === "down") {
          if (!bubbles) return false;
          const step = Math.max(72, Math.floor(bubbles.clientHeight * 0.45));
          const atTop = bubbles.scrollTop <= 12;
          const atBottom =
            bubbles.scrollTop + bubbles.clientHeight >=
            bubbles.scrollHeight - 12;
          if (direction === "up") {
            if (atTop) return "friends-chat-invite-header";
            bubbles.scrollBy({ top: -step, behavior: "smooth" });
            return false;
          }
          if (atBottom) return "friends-chat-compose";
          bubbles.scrollBy({ top: step, behavior: "smooth" });
          return false;
        }
        if (direction === "right") return "friends-chat-compose";
        if (direction === "left") {
          const selected = document.querySelector<HTMLElement>(
            '[data-friends-chat-panel] .friend-row.is-selected[data-console-focus], [data-friends-chat-panel] .friend-row.is-focused[data-console-focus]',
          );
          const id = selected?.getAttribute("data-console-focus");
          if (id) return id;
          const first = document.querySelector<HTMLElement>(
            '[data-friends-chat-panel] [data-console-focus^="friends-row-"]',
          );
          return first?.getAttribute("data-console-focus") || false;
        }
      }

      if (
        direction === "up" &&
        (from.id === "friends-chat-compose" || from.id === "friends-chat-send")
      ) {
        // Reachable chat history (highlight + RS scroll). Header is Up from top.
        return "friends-chat-messages";
      }
      if (
        direction === "down" &&
        (from.id === "friends-chat-invite-header" ||
          from.id === "friends-chat-view-profile")
      ) {
        return "friends-chat-messages";
      }
    },
    onBack: () => {
      // OSK owns B while open (dismiss only). After close, oskBackArmedRef
      // blocks residual B from navigating Back / leaving Friends / Home.
      if (wizardOpen || oskTarget || !oskBackArmedRef.current) return false;
      // B already plays "back" in useGamepadNavigation — don't stack close cues.
      if (systemOpen) {
        // About (Check for updates): B = Back to System list, not close overlay.
        // Escape already does this; pad B used to dismiss the whole modal.
        const aboutBack = document.querySelector<HTMLElement>(
          '[data-system-about="true"] [data-console-focus="system-about-back"]',
        );
        if (aboutBack) {
          aboutBack.click();
          return;
        }
        closeSystemMenu();
        return;
      }
      if (guideMenuOpen) {
        // Main Menu → Close (end of Chat→Friends→Main→Close stack).
        closeGuideMenu();
        return;
      }
      // Multi-disc Play picker — B cancels without launching.
      if (discPicker) {
        setDiscPicker(null);
        softFocusBump();
        setHint("Cancelled disc select");
        return;
      }
      // Head-to-head Compare — B closes popup only (stay on friend profile).
      if (compareOpen) {
        document
          .querySelector<HTMLElement>(
            '[data-console-focus="friend-profile-compare-close"]',
          )
          ?.click();
        setHint("Closed compare");
        return;
      }
      // Friend profile owns B before Friends overlays — pop stack (or exit flow).
      // Selectors (Compare above) dismiss first; then previous profile / list.
      // (Opening Profile from Options left friendsFocusCtx="options" after unmount,
      // so the overlay dismiss branch used to steal the first B.)
      if (peerProfile) {
        closePeerProfile();
        return;
      }
      // Options / Quick Chat: B closes overlay only — stay on Friends (LB/RB stay live).
      if (
        friendsPageActive &&
        (friendsFocusCtx === "options" || friendsFocusCtx === "quickchat")
      ) {
        setFriendsOverlayDismissKey((n) => n + 1);
        setFriendsFocusCtx("list");
        setHint("Closed");
        return;
      }
      // Create Party Host Co-Op picker — collapse list; stay on Parties.
      if (
        friendsPageActive &&
        document.querySelector(".friends-party-host-list")
      ) {
        setFriendsOverlayDismissKey((n) => n + 1);
        setHint("Parties");
        window.requestAnimationFrame(() => {
          document
            .querySelector<HTMLElement>(
              '[data-console-focus="friends-create-party"]',
            )
            ?.focus();
        });
        return;
      }
      // Friends stack: Chat/DM → list first (primary tab + Guide entry).
      if (friendsPageActive) {
        const inChat =
          friendsLeaveOff.chatFocused ||
          friendsFocusCtx === "chat" ||
          friendsFocusCtx === "dm" ||
          Boolean(
            document
              .querySelector<HTMLElement>(".is-focused[data-console-focus]")
              ?.getAttribute("data-console-focus")
              ?.startsWith("friends-chat-"),
          );
        if (inChat) {
          setFriendsLeaveOff((prev) => ({
            ...prev,
            chatFocused: false,
            focusId:
              prev.peer != null
                ? `friends-row-${prev.peer.id}`
                : prev.focusId?.startsWith("friends-row-")
                  ? prev.focusId
                  : null,
          }));
          setFriendsFocusCtx("list");
          softFocusBump();
          setHint("Friends");
          return;
        }
        // Guide → Friends list → Main Menu (restore focus on Friends row).
        if (friendsFromGuideRef.current) {
          friendsFromGuideRef.current = false;
          setFriendsPanelOpen(false);
          setPeerProfileStack([]);
          setGuideMenuFocusId("friends");
          setGuideMenuOpen(true);
          softFocusBump();
          setHint("Menu");
          return;
        }
      }
      if (settingsOpen) {
        // B from right pane → sidebar category first; second B closes Settings.
        // Controllers cmap-* ids live in `.settings-content` without settings- prefix.
        const focused = focusTargets.find((x) =>
          Boolean(x.element?.classList.contains("is-focused")),
        );
        const inSettingsPane =
          focused &&
          focused.id !== "settings-close" &&
          !focused.id.startsWith("settings-cat-") &&
          (Boolean(focused.element?.closest(".settings-content")) ||
            (focused.id.startsWith("settings-") &&
              !focused.id.startsWith("settings-cat-")));
        if (inSettingsPane) {
          const active = document.querySelector<HTMLElement>(
            ".settings-cat.is-active[data-console-focus]",
          );
          const catId = active?.getAttribute("data-console-focus");
          if (catId) {
            setSettingsPaneFocus((prev) => ({
              id: catId,
              nonce: (prev?.nonce ?? 0) + 1,
            }));
            setHint("Settings");
            return;
          }
        }
        // From Guide → Settings: closeSettings restores Guide + Settings row.
        // Elsewhere: just dismiss Settings.
        const fromGuide = settingsFromGuideRef.current;
        closeSettings();
        if (!fromGuide) setHint("Closed Settings");
        return;
      }
      if (menuOpen) {
        // B closes status selector first — Settings/bounties stay out of the ring.
        if (document.querySelector("[data-account-status-open]")) {
          document
            .querySelector<HTMLElement>(
              `[data-console-focus="${ACCOUNT_STATUS_TOGGLE_FOCUS_ID}"]`,
            )
            ?.click();
          jumpAccountMenuFocus(ACCOUNT_STATUS_TOGGLE_FOCUS_ID);
          setHint("Status");
          return;
        }
        closeAccountMenu({ restoreFocus: true, playCloseSfx: false });
        setHint("Closed account menu");
        return;
      }
      // Portaled Profile Edit / Avatar picker — B closes, restore Profile focus.
      if (portalPadLock === "profile-edit") {
        document
          .querySelector<HTMLElement>(
            '[data-console-focus="profile-edit-cancel"]',
          )
          ?.click();
        setHint("Closed Edit Profile");
        return;
      }
      if (portalPadLock === "avatar-picker") {
        document
          .querySelector<HTMLElement>(
            '[data-console-focus="avatar-picker-close"]',
          )
          ?.click();
        setHint("Closed avatar picker");
        return;
      }
      if (portalPadLock === "link-ra") {
        document
          .querySelector<HTMLElement>(
            '[data-console-focus="link-ra-close"]',
          )
          ?.click();
        setHint("Closed Link RA");
        return;
      }
      // Screenshot lightbox: B closes fullscreen only (stay on Game Details).
      if (document.querySelector("[data-shot-lightbox]")) {
        const closeBtn = document.querySelector<HTMLElement>(
          '[data-console-focus="detail-shot-close"]',
        );
        closeBtn?.click();
        setHint("Closed screenshot");
        return;
      }
      if (selected) {
        closeSelectedGame();
        setHint("Back");
        return;
      }
      if (selectedStoreEntry) {
        closeSelectedStoreEntry();
        setHint("Back");
        return;
      }
      if (nav === "chat") {
        if (friendsFromGuideRef.current) {
          setFriendsLeaveOff((prev) => ({
            ...prev,
            chatFocused: false,
            focusId:
              prev.peer != null ? `friends-row-${prev.peer.id}` : prev.focusId,
          }));
          setFriendsFocusCtx("list");
          openFriendsPanel("friends");
          softFocusBump();
          setHint("Friends");
          return;
        }
        openFriendsPanel("friends");
        return;
      }
      if (nav === "friends" || friendsPanelOpen) {
        // Root of Friends (like Library/Store): stay — don't jump to Home.
        // Popups / chat / Guide stack handled above.
        setHint("Friends & Chat");
        return;
      }
      if (nav === "account") {
        // Root of Profile (like Library/Store): stay — don't jump to Home.
        // Edit Profile / Avatar / Link RA portals dismiss earlier via pad lock.
        setFriendsFocusCtx("list");
        setHint("Profile");
        return;
      }
      // B / Circle is Back within UI only — never exit fullscreen / windowed.
    },
    onGuide: () => {
      if (wizardOpen || oskTarget) return;
      // In-game: shell pad should already be disabled; never open System.
      if (emulatorRunning) {
        playUiSfx("guideOpen");
        void window.retroConsole?.overlay?.show?.();
        return;
      }
      // Play → RA handoff: Guide must not open shell Menu (stays leaked after Quit).
      if (busy) return;
      if (systemOpen) {
        // Guide while System is up → close power modal (back to page).
        playUiSfx("guideClose");
        closeSystemMenu();
        return;
      }
      if (guideMenuOpen) {
        closeGuideMenu();
        return;
      }
      // Guide / Y / Start+Select → left Menu flyout over the current page.
      // Never jump Home or tear down Friends / Profile / Library underneath.
      // Never auto-open System — that is a Menu item (Y Menu → System).
      openGuideMenu();
    },
    onSelect: () => {
      // View alone → Account (same as profile badge). View+Menu stays Guide.
      if (wizardOpen || oskTarget || emulatorRunning || busy) return;
      const opening = !menuOpen;
      toggleAccountMenu();
      setHint(opening ? "Account" : "Closed account menu");
    },
    onShoulderLeft: () => {
      if (!primaryTabsActive) return;
      cyclePrimaryTabs(-1);
    },
    onShoulderRight: () => {
      if (!primaryTabsActive) return;
      cyclePrimaryTabs(1);
    },
    onTriggerLeft: () => {
      if (oskTarget || systemOpen || settingsOpen || guideMenuOpen) return;
      // Friend Profile / own Profile medals: LT cycles filter pills.
      if (
        peerProfile ||
        (nav === "account" &&
          !menuOpen &&
          !selected &&
          !selectedStoreEntry)
      ) {
        if (cycleMedalsFilters(-1)) return;
      }
      if (peerProfile) return;
      // Account menu: LT → menu column (same idea as Settings left pane).
      // Status selector owns the pad — do not jump to Settings/profile.
      if (menuOpen) {
        if (document.querySelector("[data-account-status-open]")) return;
        jumpAccountMenuFocus("account-profile");
        setHint("Account menu");
        return;
      }
      if (friendsPageActive) {
        cycleFriendsSubTabs(-1);
        return;
      }
      if (libraryActive) cycleLibraryFilters(-1);
      if (storeActive) cycleStoreFilters(-1);
    },
    onTriggerRight: () => {
      if (oskTarget || systemOpen || settingsOpen || guideMenuOpen) return;
      // Friend Profile / own Profile medals: RT cycles filter pills.
      if (
        peerProfile ||
        (nav === "account" &&
          !menuOpen &&
          !selected &&
          !selectedStoreEntry)
      ) {
        if (cycleMedalsFilters(1)) return;
      }
      if (peerProfile) return;
      // Account menu: RT → Weekly Bounties (claimable with A).
      // Status selector owns the pad — do not jump to bounties.
      if (menuOpen) {
        if (document.querySelector("[data-account-status-open]")) return;
        const id = firstAccountBountyFocusId();
        if (!id) return;
        jumpAccountMenuFocus(id);
        setHint("Weekly Bounties");
        return;
      }
      if (friendsPageActive) {
        cycleFriendsSubTabs(1);
        return;
      }
      if (libraryActive) cycleLibraryFilters(1);
      if (storeActive) cycleStoreFilters(1);
    },
    onStart: () => {
      // OSK owns Start while open (Enter / send for compose fields).
      if (oskTarget || systemOpen || settingsOpen || guideMenuOpen || peerProfile)
        return;
      if (!friendsPageActive || friendsPanelTab !== "friends") return;

      // Compose / Send / chat pane: Start submits the draft — never Options.
      const composeEl = document.querySelector<HTMLInputElement>(
        '[data-console-focus="friends-chat-compose"]',
      );
      const sendEl = document.querySelector<HTMLButtonElement>(
        '[data-console-focus="friends-chat-send"]',
      );
      const composeOrSendFocused = Boolean(
        composeEl?.classList.contains("is-focused") ||
          sendEl?.classList.contains("is-focused") ||
          (composeEl && document.activeElement === composeEl) ||
          (sendEl && document.activeElement === sendEl),
      );
      const draftNonEmpty = Boolean(composeEl?.value.trim());
      if (
        friendsFocusCtx === "chat" ||
        composeOrSendFocused ||
        (draftNonEmpty && friendsFocusCtx !== "list")
      ) {
        sendEl?.click();
        return;
      }

      // Options from friend-list / DM preview when a peer is open.
      // Never on tab focus alone.
      if (friendsFocusCtx === "list" || friendsFocusCtx === "dm") {
        setFriendsOptionsKey((n) => n + 1);
      }
    },
    onFaceWest: () => {
      if (oskTarget || systemOpen || guideMenuOpen || peerProfile) return;
      // Settings left nav: X enters the right pane (same as A / Right).
      if (settingsOpen) {
        const t = focusTargets.find((x) =>
          Boolean(x.element?.classList.contains("is-focused")),
        );
        if (t?.id.startsWith("settings-cat-")) {
          enterSettingsContentPane();
        }
        return;
      }
      // Friends DM open: X / □ always opens Options (not Invite).
      if (
        friendsPageActive &&
        (friendsFocusCtx === "list" ||
          friendsFocusCtx === "dm" ||
          friendsFocusCtx === "chat")
      ) {
        setFriendsOptionsKey((n) => n + 1);
        setHint("Options");
        return;
      }
      // Library: X = Sort By (filters stay LT/RT only).
      if (libraryActive) {
        const next = nextLibrarySort(librarySortMode);
        setLibrarySortMode(next);
        setHint(
          `Sort · ${
            next === "title"
              ? "Title A-Z"
              : next === "recent"
                ? "Recently Played"
                : "Console System"
          }`,
        );
        return;
      }
      // Store: X = quick Install/Play (A / Select opens Details).
      if (storeActive) {
        setStoreQuickInstallNonce((n) => n + 1);
        setHint("Install/Play");
        return;
      }
      if (busy) return;

      // X mirrors A on focused content (covers, CTAs, forms).
      // Host Co-Op stays on Game Details as an on-screen CTA — not a Home pad chord.
      const t = focusTargets.find((x) =>
        Boolean(x.element?.classList.contains("is-focused")),
      );
      // Don't let X open System from the left rail — A already Select.
      if (t?.id === "rail-system" || t?.id?.startsWith("rail-")) return;
      const el = t?.element;
      if (el) {
        if (isOskField(el)) {
          openOskFor(el);
          return;
        }
        el.click();
      }
    },
    // Library Y = Guide/Menu like other pages (Sort moved to X).
    // Friends DM open: Y toggles Quick Chat radial.
    // Elsewhere leave undefined so Y / △ falls through to Guide (Menu).
    onFaceNorth:
      friendsPageActive &&
      (friendsFocusCtx === "chat" || friendsFocusCtx === "dm")
        ? () => {
            setFriendsQuickChatKey((n) => n + 1);
            setHint("Quick Chat · Y · B close");
          }
        : undefined,
  });

  const promptScreen = ((): PromptScreen => {
    if (wizardOpen) return "wizard";
    if (oskTarget) return "osk";
    if (emulatorRunning) return "playing";
    if (systemOpen) return "system";
    if (guideMenuOpen) return "guide";
    if (settingsOpen) return "settings";
    if (selected) return "detail";
    if (selectedStoreEntry) return "storeDetail";
    if (peerProfile) return "account";
    if (friendsPageActive) {
      // DM open (list preview or chat pane): A Message · X Options · RS Scroll.
      if (friendsFocusCtx === "chat" || friendsFocusCtx === "dm") return "chat";
      return "friends";
    }
    if (nav === "store") return "store";
    if (nav === "library") return "library";
    if (nav === "chat") return "chat";
    if (nav === "account") return "account";
    return "home";
  })();

  async function addFiles() {
    setBusy(true);
    try {
      const result = await window.retroConsole?.library?.pickFiles();
      if (result && !result.cancelled) {
        setGames(result.games);
        setHint(`Library updated (+${result.added} selected)`);
      }
    } finally {
      setBusy(false);
    }
  }

  /**
   * Launch a game. Solo Play never passes RetroArch netplay argv
   * (`--host` / `--nick` / …) — that was exiting N64 (and others) immediately.
   * Pass `hostNetplay: true` only from explicit Host party.
   * Multi-disc sets open a disc picker unless `discPicked` (already chosen).
   */
  async function playGame(
    game: LocalGame,
    opts?: {
      hostNetplay?: boolean;
      resumeSlot?: number | null;
      discPicked?: boolean;
    },
  ) {
    if (!opts?.discPicked) {
      const siblings = listMultiDiscPlayOptions(game, games);
      if (siblings.length > 1) {
        setDiscPicker({
          title: gameDisplayTitle(game.title) || "Select disc",
          discs: siblings.map((s) => ({
            id: s.game.id,
            label: s.label,
            subtitle: `${s.game.extension.toUpperCase()} · ${s.game.filePath.replace(/\\/g, "/").split("/").pop() || ""}`,
            game: s.game,
          })),
          opts: {
            hostNetplay: opts?.hostNetplay,
            resumeSlot: opts?.resumeSlot,
          },
        });
        softFocusBump();
        return;
      }
    }

    setBusy(true);
    setLaunchStatus(null);
    setCoreProgress(null);
    // Stay on this game while launching — show progress/errors here, never About.
    setSelected(game);
    setSystemOpen(false);
    // Drop shell Guide drawer before handoff — in-game Guide is overlay-only.
    setGuideMenuOpen(false);
    const wantHost =
      Boolean(opts?.hostNetplay) &&
      isNetplayAllowlistedSystem(game.consoleSystem);
    const hostNick = sanitizeNetplayNick(
      session.profile?.username || session.profile?.display_name || "Host",
    );
    const netplayPassword = wantHost ? generateNetplayPassword() : null;
    const resumeSlot =
      typeof opts?.resumeSlot === "number" ? opts.resumeSlot : null;
    if (resumeSlot != null) {
      setHint("Softcore this session — medals still earn");
    }
    try {
      const result = await window.retroConsole?.library?.launch(
        {
          id: game.id,
          filePath: game.filePath,
          contentSha1: game.contentSha1,
          contentCrc32: game.contentCrc32,
          contentMd5: game.contentMd5,
          consoleSystem: game.consoleSystem,
          title: game.title,
        },
        wantHost
          ? {
              role: "host",
              nick: hostNick,
              mode: "relay",
              password: netplayPassword,
            }
          : null,
        // Softcore for Host Co-Op / Quick-Resume; solo Play stays Hardcore.
        wantHost || resumeSlot != null
          ? {
              ...(resumeSlot != null ? { resumeSlot } : {}),
              hardcoreMode: false,
            }
          : { hardcoreMode: true },
      );
      if (!result) {
        setLaunchStatus("Launcher unavailable outside Electron.");
        return;
      }
      if (result.needsSetup) {
        setLaunchStatus(result.message);
        setSystemOpen(false);
        setWizardOpen(true);
        return;
      }
      if (result.needsCore) {
        // Soft failure: stay on the game — Play again retries download.
        // Never dump into RetroArch core picker / Settings / About.
        setLaunchStatus(result.message);
        setSystemOpen(false);
        setSelected(game);
        setCoreProgress(null);
        if (!result.coreDownloadFailed && /ambiguous|Arguments/i.test(result.message)) {
          openSettings("emulator");
        }
        return;
      }
      setCoreProgress(null);
      if (result.game) {
        setGames((prev) =>
          prev.map((g) => (g.id === result.game!.id ? result.game! : g)),
        );
        setSelected(result.game);
      }

      // Never set Now Playing / in_game presence if spawn failed or exited immediately.
      if (!result.ok) {
        setLaunchStatus(result.message);
        setSystemOpen(false);
        setSelected(result.game ?? game);
        return;
      }

      // Success — keep Game Details clean (no "LAUNCHED FULLSCREEN WITH … CORE …").
      setLaunchStatus(null);

      // Weekly bounty launch hooks + play streak bump.
      trackBountyGameLaunch(session.user.$id, {
        consoleSystem: game.consoleSystem,
        gameId: game.id,
        priorPlaySeconds: game.lastPlayedAt ? 1 : 0,
        favorited: isFavorite(session.user.$id, game.id),
      });
      {
        const streak = bumpLocalPlayStreak(session.user.$id);
        const streakPatch = playStreakCloudPatchIfNeeded(
          session.profile,
          streak,
        );
        if (streakPatch) {
          void updateMineProfile({
            playStreakDays: streakPatch.playStreakDays,
            lastActiveDate: streakPatch.lastActiveDate,
          }).catch(() => {
            /* local streak still valid */
          });
        }
      }
      if (wantHost) {
        trackBountySquadPlay(session.user.$id);
      }

      let sessionId: string | null = null;
      const clients = getAppwrite();
      const profile = session.profile;
      const playedGame = result.game ?? game;
      // Eager play-live before Cartridge Blow (and other launch-edge medals) so
      // MedalRuntime.notify can use the in-game overlay/OS path — shell toast
      // sits behind RetroArch once the session is up.
      if (result.mode === "emulator") {
        emulatorRunningRef.current = true;
        setEmulatorRunning(true);
      }
      // Cartridge Blow — in-memory relaunch counter; unlock only when earned.
      if (noteCartridgeBlowLaunch(playedGame.id)) {
        medalUnlockRef.current?.(CARTRIDGE_BLOW_MEDAL_ID);
      }
      void syncShelfGameToConvex(convex, playedGame, {
        touchPlayed: true,
        isFavorite: isFavorite(session.user.$id, playedGame.id),
      });
      if (clients && profile) {
        void syncPlayedToCloud(clients, session.user.$id, playedGame, {
          lastPlayedAt: new Date().toISOString(),
        });
      }

      // Host Co-Op → Convex lobby (solo Play does not create a session).
      if (wantHost) {
        try {
          const gs = await createGameSessionMut({
            title: game.title,
            gameId: game.remoteGameId ?? null,
            joinMethod: "retroarch_netplay",
            netplayMode: "relay",
            netplayNick: hostNick,
            netplayPassword,
            coreName: result.coreName ?? null,
            romCrc: playedGame.contentCrc32 ?? null,
            romSha1: playedGame.contentSha1 ?? null,
            romFilename: romBasename(playedGame.filePath),
            consoleSystem: playedGame.consoleSystem,
            maxPlayers: 2,
          });
          sessionId = String(gs.id);
          // Friday Night Couch — host Co-Op Fri/Sat after 7 PM local.
          if (isFridayNightCouchLocal(new Date())) {
            medalUnlockRef.current?.(FRIDAY_NIGHT_COUCH_MEDAL_ID);
          }
        } catch (err) {
          setLaunchStatus(
            formatSocialError(
              err,
              "Hosted in RetroArch, but cloud lobby failed — friends cannot join yet.",
            ),
          );
        }
      }

      // Presence: in_game for solo or host (Convex).
      if (profile) {
        try {
          await setPresenceStatus({
            status: "in_game",
            currentGameTitle: game.title,
            currentConsole: game.consoleSystem,
          });
          onSessionChange({
            user: session.user,
            profile: {
              ...profile,
              status: "in_game",
              current_game_title: game.title,
              current_console: game.consoleSystem,
            },
          });
        } catch {
          // Presence is best-effort.
        }
      }

      const playStartedAt = Date.now();
      const playingNext: NowPlaying = {
        game: playedGame,
        mode: result.mode,
        sessionId,
        netplay: wantHost,
        hosting: wantHost,
        startedAt: playStartedAt,
        partySize: wantHost ? 1 : undefined,
        partyMax: wantHost ? 2 : undefined,
      };
      setNowPlaying(playingNext);
      if (result.mode === "emulator") {
        // emulatorRunning may already be true (eager flag before launch medals).
        emulatorRunningRef.current = true;
        setEmulatorRunning(true);
        playUiSfx("launch");
        void window.retroConsole?.overlay?.setSession?.({
          gameTitle: playedGame.title,
          netplay: wantHost,
          canInvite: Boolean(wantHost && sessionId),
          sessionId,
          partyHint: wantHost
            ? sessionId
              ? "Netplay host · Softcore · Invite / Pass controller from Guide"
              : "Netplay host · Softcore · Lobby sync failed — try Close + Host again"
            : null,
          coverArtUrl: playedGame.coverArtUrl ?? null,
          consoleSystem: playedGame.consoleSystem ?? null,
        });
        // First-run tip only when entering gameplay with Guide — never on return.
        const tipKey = `vexis.tip.guide-playing.${session.user.$id}`;
        let tipSeen = false;
        try {
          tipSeen = window.localStorage.getItem(tipKey) === "1";
        } catch {
          tipSeen = true;
        }
        if (!tipSeen) {
          setExitTip(
            wantHost
              ? `Hosting (softcore) — Guide opens Invite / Pass controller · ${guideHotkeyHint}`
              : `Press Guide or Start+Select for the overlay · Ctrl+Shift+G`,
          );
          try {
            window.localStorage.setItem(tipKey, "1");
          } catch {
            /* ignore */
          }
        }
      }
      const n64Note =
        wantHost && game.consoleSystem === "N64"
          ? " · N64 locked core-options preset (still can desync)"
          : "";
      setHint(
        wantHost
          ? `Hosting ${game.title} (relay · softcore) · Guide opens overlay${n64Note}`
          : `Playing ${game.title} · Guide opens overlay · ${guideHotkeyHint}`,
      );
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!exitTip) return;
    const t = window.setTimeout(() => setExitTip(null), 10000);
    return () => window.clearTimeout(t);
  }, [exitTip]);

  async function closeGameFromSystem() {
    setBusy(true);
    try {
      setExitTip(null);
      // Clear local chrome first — never wait on kill/cloud for sticky NP.
      setEmulatorRunning(false);
      closeSystemMenu();
      await clearPresence({ hint: "Game closed · back in Vexis" });
      // Always hard-quit — tracking can be null while RetroArch still lives.
      await window.retroConsole?.emulator?.quit("quit");
      try {
        void navigator.getGamepads?.();
      } catch {
        /* ignore */
      }
      window.dispatchEvent(new Event("vexis:shell-focus-restored"));
    } finally {
      setBusy(false);
    }
  }

  async function switchProfileFromSystem() {
    setBusy(true);
    try {
      setExitTip(null);
      await window.retroConsole?.emulator?.quit("quit");
      setEmulatorRunning(false);
      await clearPresence({ hint: null });
      closeSystemMenu();
      // Keep Appwrite session warm — Who's Playing can re-enter without re-auth.
      onSwitchProfile?.();
    } finally {
      setBusy(false);
    }
  }

  async function quitAppFromSystem() {
    setBusy(true);
    try {
      setExitTip(null);
      await window.retroConsole?.emulator?.quit("quit");
      setEmulatorRunning(false);
      await clearPresence({ hint: null });
      await window.retroConsole?.shell?.quitApp();
    } finally {
      setBusy(false);
    }
  }

  async function removeGame(game: LocalGame) {
    setBusy(true);
    try {
      const next = (await window.retroConsole?.library?.remove(game.id)) ?? [];
      setGames(next);
      setSelected(null);
      // Drop leave-off if this was the stamped Details game.
      if (homeLeaveOffGameIdRef.current === game.id) {
        homeLeaveOffGameIdRef.current = null;
        setHomeLeaveOffGameId(null);
      }
      if (libraryLeaveOffGameIdRef.current === game.id) {
        libraryLeaveOffGameIdRef.current = null;
        setLibraryLeaveOffGameId(null);
      }
      setHint(`Removed ${game.title}`);
    } finally {
      setBusy(false);
    }
  }

  function openGame(game: LocalGame) {
    setSelectedStoreEntry(null);
    setStoreLeaveOffFocusId(null);
    setShotLightboxOpen(false);
    setDetailShotLeaveOffFocusId(null);
    if (nav === "home") {
      const focusedId =
        document
          .querySelector<HTMLElement>(".is-focused[data-console-focus]")
          ?.getAttribute("data-console-focus") ?? null;
      setHomeLeaveOffFocusId(
        resolveHomeGameLeaveOffFocusId(game.id, focusedId, (id) =>
          Boolean(
            document.querySelector(`[data-console-focus="${id}"]`),
          ),
        ),
      );
      setLibraryLeaveOffFocusId(null);
      // Stamp open-Details leave-off (survives tab swap; B clears).
      homeLeaveOffGameIdRef.current = game.id;
      setHomeLeaveOffGameId(game.id);
    } else {
      setHomeLeaveOffFocusId(null);
      setLibraryLeaveOffFocusId(`library-card-${game.id}`);
      libraryLeaveOffGameIdRef.current = game.id;
      setLibraryLeaveOffGameId(game.id);
    }
    setSelected(game);
    setLaunchStatus(null);
  }

  function openStoreDetails(entry: StoreCatalogEntry) {
    setSelected(null);
    setLibraryLeaveOffFocusId(null);
    setHomeLeaveOffFocusId(null);
    setShotLightboxOpen(false);
    setDetailShotLeaveOffFocusId(null);
    const focusedId =
      document
        .querySelector<HTMLElement>(".is-focused[data-console-focus]")
        ?.getAttribute("data-console-focus") ?? null;
    setStoreLeaveOffFocusId(
      resolveStoreGameLeaveOffFocusId(entry.id, focusedId, (id) =>
        Boolean(document.querySelector(`[data-console-focus="${id}"]`)),
      ),
    );
    setSelectedStoreEntry(entry);
    setLaunchStatus(null);
    setHint(entry.title);
    // Window Shopper — session counters only; unlock when filters+previews earned.
    if (noteWindowShopperPreview(entry.id)) {
      medalUnlockRef.current?.(WINDOW_SHOPPER_MEDAL_ID);
    }
  }

  async function installStoreEntry(entry: StoreCatalogEntry) {
    if (storeInstallingId) return;
    setStoreInstallingId(entry.id);
    setStoreInstallProgress({
      catalogId: entry.id,
      phase: "downloading",
      percent: 0,
      message: `Downloading ${entry.title}…`,
    });
    try {
      const result = await window.retroConsole?.store?.installGame(entry);
      if (!result) {
        setHint("Store install unavailable.");
        return;
      }
      if (result.ok) {
        setGames(result.games);
        setStoreInstallProgress({
          catalogId: entry.id,
          phase: "ready",
          percent: 100,
          message: `${entry.title} installed`,
        });
        setHint(`${entry.title} installed`);
        window.setTimeout(() => {
          setStoreInstallProgress((cur) =>
            cur?.catalogId === entry.id && cur.phase === "ready" ? null : cur,
          );
        }, 1600);
      } else {
        setHint(result.message || "Install failed.");
        setStoreInstallProgress({
          catalogId: entry.id,
          phase: "error",
          message: result.message,
        });
      }
    } finally {
      setStoreInstallingId(null);
    }
  }

  const display =
    session.profile?.display_name ||
    session.profile?.username ||
    session.user.name ||
    session.user.email;

  const tag = formatGamertag(
    session.profile?.username || display,
    session.user.$id,
  );

  const poolAvatar = avatarById(getSavedAvatarId());
  const avatarSrc =
    displayAvatarSrc(session.profile?.avatar_url) || poolAvatar?.src || null;
  const vxScore = session.profile?.vx_score ?? 0;
  const syncLevel = session.profile?.sync_level ?? 1;

  function awardMedal(medalId: string) {
    medalUnlockRef.current?.(medalId);
  }

  function celebrateMedal(medalId: string, opts?: MedalCelebrateOpts) {
    medalCelebrateRef.current?.(medalId, opts);
  }

  const activeRaTarget = (() => {
    const raGameId = nowPlaying?.game?.raGameId;
    if (
      typeof raGameId !== "number" ||
      !Number.isFinite(raGameId) ||
      raGameId <= 0
    ) {
      return null;
    }
    return {
      raGameId,
      gameId: nowPlaying?.game?.remoteGameId ?? nowPlaying?.game?.id ?? null,
      title: nowPlaying?.game?.title ?? null,
    };
  })();

  // Fat medals catalog/mine/trophies only while Account or Friend Profile
  // needs them — keep-alive Home/Library/Friends must not keep take(2000)
  // listCatalog hot (DB I/O). MedalRuntime awards stay mutation-only.
  const medalsQueriesEnabled = accountPaneActive || Boolean(peerProfile);

  return (
    <ConvexMedalsDataProvider enabled={medalsQueriesEnabled}>
    <div className="xbox-shell console-home" ref={shellRef}>
      {/* Static atmosphere shell-wide — animated wash/topo under every menu
          was a continuous GPU hitch on mid-PC dogfood (app-wide NR). */}
      <ConsoleAtmosphere staticMotion />
      <MedalRuntime
        session={session}
        fullscreen={fullscreen}
        unlockRef={medalUnlockRef}
        celebrateRef={medalCelebrateRef}
        libraryGames={games}
        friendsCount={friendsCount}
        emulatorRunning={emulatorRunning}
        emulatorRunningRef={emulatorRunningRef}
        inGameGuideOpen={inGameGuideOpen}
        activeRaTarget={activeRaTarget}
        onProgress={(vx, sync) => {
          // Use sessionRef — render `session` can be stale after RA link
          // (or other profile writes) and would wipe fields like ra_username.
          const current = sessionRef.current;
          if (!current.profile) return;
          const curVx = current.profile.vx_score ?? 0;
          const curSync = current.profile.sync_level ?? 1;
          // Never regress mid-session from offline seed / placeholder 0·1
          // award responses (Convex remains source of truth after load).
          if (
            !Number.isFinite(vx) ||
            !Number.isFinite(sync) ||
            (vx < curVx && sync <= curSync)
          ) {
            return;
          }
          const nextVx = Math.max(curVx, vx);
          const nextSync = Math.max(curSync, sync);
          if (nextVx === curVx && nextSync === curSync) return;
          onSessionChangeRef.current({
            user: current.user,
            profile: {
              ...current.profile,
              vx_score: nextVx,
              sync_level: nextSync,
            },
          });
        }}
      />
      {notifications.chatToast &&
      notifications.chatToast.fromUserId !== chatPeer?.id ? (
        <div className="medal-toast-host" data-toast="chat">
          <ChatToast
            toast={notifications.chatToast}
            onDismiss={notifications.dismissChatToast}
            onOpen={openChat}
            durationMs={6000}
            muted={uiMuted}
          />
        </div>
      ) : null}
      <header className="console-topbar">
        <div className="console-topbar-left">
          <div className="console-profile-wrap">
            <button
              type="button"
              className="console-profile-chip"
              data-console-focus="profile"
              aria-label="Account"
              aria-expanded={menuOpen}
              onClick={() => {
                toggleAccountMenu();
              }}
            >
              <VexisAvatar // pragma: allowlist secret
                src={avatarSrc}
                size="sm"
                frameId={session.profile?.avatar_frame}
                alt=""
              />
              <span className="console-profile-text">
                <span className="console-profile-name">{tag}</span>
                <span className="console-profile-meta">
                  <span className="console-profile-score">
                    VX {vxScore} · Sync {syncLevel}
                  </span>
                </span>
              </span>
            </button>
            <AccountMenu
              open={menuOpen}
              session={session}
              onClose={() => {
                closeAccountMenu({ restoreFocus: true });
              }}
              onSessionChange={onSessionChange}
              onOpenProfile={() => {
                closeAccountMenu({ restoreFocus: false });
                goNav("account");
              }}
              onOpenSettings={() => openSettings("account")}
              avatarFallbackSrc={poolAvatar?.src ?? null}
              onSwitchProfile={
                onSwitchProfile
                  ? () => {
                      closeAccountMenu({ restoreFocus: false });
                      onSwitchProfile();
                    }
                  : undefined
              }
              onCelebrateMedal={celebrateMedal}
              onStatusSelectorChange={onAccountStatusSelectorChange}
            />
          </div>
        </div>

        <nav className="console-primary-menu" aria-label="Primary">
          <span className="console-primary-shoulder" aria-hidden>
            {padHintLabels(gamepad.padFamily).shoulderLeft}
          </span>
          <div className="console-primary-tabs" data-console-scroll-row>
            {PRIMARY_TABS.map((tab) => {
              // Keep Home/Library (and Store) pill lit while Game Details is open.
              const active = tab.id === activePrimaryTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  className={`console-primary-item ${active ? "is-active" : ""}`}
                  data-console-focus={`primary-${tab.id}`}
                  aria-current={active ? "page" : undefined}
                  tabIndex={-1}
                  onClick={() => goPrimaryTab(tab.id)}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
          <span className="console-primary-shoulder" aria-hidden>
            {padHintLabels(gamepad.padFamily).shoulderRight}
          </span>
        </nav>

        <div className="console-topbar-right">
          {/* Deferred: controller battery HUD (show-when-available) — Phase B+. */}
          <button
            type="button"
            className={`console-topbar-icon notifications-bell ${
              notifications.unread > 0 ? "has-unread" : ""
            }`}
            data-console-focus="notifications-bell"
            aria-label={
              notifications.unread > 0
                ? `Notifications, ${notifications.unread} unread`
                : "Notifications"
            }
            aria-expanded={
              friendsPageActive && friendsPanelTab === "notifications"
            }
            onClick={() => {
              // Already on Notifications — stay put (A/Select on the bell must
              // not close Friends and dump the user on Home).
              if (friendsPageActive && friendsPanelTab === "notifications") {
                setHint("Notifications");
                return;
              }
              openFriendsPanel("notifications");
            }}
          >
            <span aria-hidden>🔔</span>
            {notifications.unread > 0 ? (
              <span className="notifications-bell-dot" aria-hidden />
            ) : null}
          </button>
          <span className="console-clock" aria-label="Current time">
            {clock}
          </span>
        </div>
      </header>

      <div className="console-body">
        <div className="console-main">
          {/* Exclusive overlays — remount OK; sit above keep-alive panes. */}
          {selected ? (
            <div
              data-console-pane="game-detail"
              className="console-pane is-active"
            >
              <GameDetailScreen
                game={selected}
                userId={session.user.$id}
                raUsername={session.profile?.ra_username ?? null}
                onBack={closeSelectedGame}
                onPlay={() => void playGame(selected)}
                onResumeSlot={(slot) =>
                  void playGame(selected, { resumeSlot: slot })
                }
                onHostParty={
                  isNetplayAllowlistedSystem(selected.consoleSystem)
                    ? () => void playGame(selected, { hostNetplay: true })
                    : undefined
                }
                onRemove={() => void removeGame(selected)}
                onUninstall={
                  selected.metadataSource === "[REDACTED]-store"
                    ? () => void removeGame(selected)
                    : undefined
                }
                onOpenProfile={() => {
                  closeSelectedGame();
                  goNav("account");
                }}
                onCoverChange={(g) => {
                  setSelected(g);
                  setGames((prev) => prev.map((x) => (x.id === g.id ? g : x)));
                  if (g.customCoverOverride) awardMedal("sys_cover_curator");
                }}
                onMedalUnlock={awardMedal}
                onShotLightboxChange={onShotLightboxChange}
                unlockedMedalIds={(() => {
                  try {
                    const raw = window.localStorage.getItem(
                      `[REDACTED].medals.unlocked.${session.user.$id}`,
                    );
                    if (!raw) return [];
                    const parsed = JSON.parse(raw) as unknown;
                    return Array.isArray(parsed)
                      ? parsed.filter(
                          (id): id is string => typeof id === "string",
                        )
                      : [];
                  } catch {
                    return [];
                  }
                })()}
                busy={busy}
                status={launchStatus}
                coreProgress={coreProgress}
              />
            </div>
          ) : null}
          {!selected && selectedStoreEntry ? (
            <div
              data-console-pane="store-detail"
              className="console-pane is-active"
            >
              <StoreGameDetailScreen
                entry={selectedStoreEntry}
                installed={matchStoreInstalled(selectedStoreEntry, games)}
                onBack={closeSelectedStoreEntry}
                onInstall={() => void installStoreEntry(selectedStoreEntry)}
                onPlay={() => {
                  const g = matchStoreInstalled(selectedStoreEntry, games);
                  if (g) void playGame(g);
                }}
                onHostParty={(() => {
                  const g = matchStoreInstalled(selectedStoreEntry, games);
                  if (!g) return undefined;
                  if (!isNetplayAllowlistedSystem(g.consoleSystem)) {
                    return undefined;
                  }
                  return () => void playGame(g, { hostNetplay: true });
                })()}
                onUninstall={() => {
                  const g = matchStoreInstalled(selectedStoreEntry, games);
                  if (g) void removeGame(g);
                }}
                installing={storeInstallingId === selectedStoreEntry.id}
                progress={
                  storeInstallProgress?.catalogId === selectedStoreEntry.id
                    ? storeInstallProgress
                    : null
                }
                busy={busy}
                status={launchStatus}
              />
            </div>
          ) : null}
          {!selected && !selectedStoreEntry && peerProfile ? (
            <div
              data-console-pane="friend-profile"
              className="console-pane is-active"
            >
              <FriendProfileScreen
                key={peerProfile.id}
                peerUserId={peerProfile.id}
                viewerUserId={session.user.$id}
                fallbackLabel={peerProfile.label}
                localGames={games}
                activeSessionId={
                  nowPlaying?.hosting &&
                  nowPlaying?.netplay &&
                  nowPlaying?.sessionId &&
                  isNetplayAllowlistedSystem(nowPlaying.game.consoleSystem)
                    ? nowPlaying.sessionId
                    : null
                }
                onBack={closePeerProfile}
                onMessage={(peerUserId, label) => {
                  // Use openChat — openFriendsPanel reads leave-off sync and would
                  // restore Friend Profile (profileOpen still true on the ref).
                  openChat(peerUserId, label);
                }}
                onInviteToSession={inviteFriendToSession}
                onJoinGame={(game) => {
                  const full = games.find((g) => g.id === game.id);
                  if (full) openGame(full);
                }}
                onOpenFriends={() => openFriendsPanel()}
                onOpenFriendProfile={pushOpenPeerProfile}
              />
            </div>
          ) : null}
          {nav === "chat" &&
          !selected &&
          !selectedStoreEntry &&
          !peerProfile ? (
            <div data-console-pane="chat" className="console-pane is-active">
              <ChatScreen
                session={session}
                initialPeerId={chatPeer?.id}
                initialPeerLabel={chatPeer?.label}
                onMedalUnlock={awardMedal}
              />
            </div>
          ) : null}

          {/* Lazy keep-alive primary panes — first visit mounts; LB/RB show/hide. */}
          {visitedPanes.has("home") ? (
            <div
              data-console-pane="home"
              className={
                homePaneActive ? "console-pane is-active" : "console-pane"
              }
              hidden={!homePaneActive}
              {...(!homePaneActive ? { inert: true } : {})}
            >
              <HomeScreen
                games={games}
                onOpenGame={openGame}
                onPlayGame={(g) => void playGame(g)}
                onHostCoOp={(g) => void playGame(g, { hostNetplay: true })}
                onAddFolder={() => void addFolder()}
                onGoLibrary={() => goNav("library")}
                onGoStore={() => goNav("store")}
                onOpenSetup={() => setWizardOpen(true)}
                onOpenEmulatorSettings={() => openSettings("emulator")}
                raUsername={session.profile?.ra_username ?? null}
                busy={busy}
                paneActive={homePaneActive}
              />
            </div>
          ) : null}
          {visitedPanes.has("store") ? (
            <div
              data-console-pane="store"
              className={
                storePaneActive ? "console-pane is-active" : "console-pane"
              }
              hidden={!storePaneActive}
              {...(!storePaneActive ? { inert: true } : {})}
            >
              <StoreScreen
                games={games}
                onGamesChange={setGames}
                onOpenDetails={openStoreDetails}
                onLaunchGame={(g) => void playGame(g)}
                onHint={setHint}
                busy={busy}
                filterId={storeFilterId}
                onFilterIdChange={(id) => {
                  setStoreFilterId(id);
                  if (noteWindowShopperFilter(id)) {
                    medalUnlockRef.current?.(WINDOW_SHOPPER_MEDAL_ID);
                  }
                }}
                quickInstallNonce={storeQuickInstallNonce}
                openDetailsNonce={storeOpenDetailsNonce}
              />
            </div>
          ) : null}
          {visitedPanes.has("library") ? (
            <div
              data-console-pane="library"
              className={
                libraryPaneActive ? "console-pane is-active" : "console-pane"
              }
              hidden={!libraryPaneActive}
              {...(!libraryPaneActive ? { inert: true } : {})}
            >
              <LibraryScreen
                games={games}
                userId={session.user.$id}
                raUsername={session.profile?.ra_username ?? null}
                onOpenGame={openGame}
                onRefreshGames={() => void refreshGames()}
                onAddFolder={() => void addFolder()}
                onAddFiles={() => void addFiles()}
                onGoStore={() => goNav("store")}
                busy={busy}
                freshGameIds={freshGameIds}
                onFreshGameReady={(id) => {
                  setFreshGameIds((prev) => {
                    if (!prev.has(id)) return prev;
                    const next = new Set(prev);
                    next.delete(id);
                    return next;
                  });
                }}
                filterId={libraryFilterId}
                onFilterIdChange={setLibraryFilterId}
                sortMode={librarySortMode}
                onSortModeChange={setLibrarySortMode}
                paneActive={libraryPaneActive}
              />
            </div>
          ) : null}
          {visitedPanes.has("friends") ? (
            <div
              data-console-pane="friends"
              className={
                friendsPaneActive ? "console-pane is-active" : "console-pane"
              }
              hidden={!friendsPaneActive}
              {...(!friendsPaneActive ? { inert: true } : {})}
            >
              <FriendsChatPanel
                open={friendsPaneActive}
                session={session}
                tab={friendsPanelTab}
                onTabChange={setFriendsPanelTab}
                onOpenChat={(peerUserId, label) => {
                  setChatPeer({ id: peerUserId, label });
                }}
                onOpenProfile={(peerUserId, label) => {
                  const entry = openPeerProfileRoot(peerUserId, label);
                  // Clear Options/Quick Chat pad ctx — panel unmounts and would
                  // otherwise leave shoulders/B stuck on overlay handlers.
                  setFriendsFocusCtx("list");
                  setFriendsOverlayDismissKey((n) => n + 1);
                  setFriendsLeaveOff((prev) => ({
                    peer: {
                      id: entry.id,
                      label: entry.label,
                      friendshipId:
                        prev.peer?.id === entry.id
                          ? prev.peer.friendshipId
                          : "",
                    },
                    chatFocused: false,
                    focusId: null,
                    profileOpen: true,
                  }));
                  setHint(`Profile · ${entry.label}`);
                  playUiSfx("confirm");
                }}
                onFriendsCount={setFriendsCount}
                notifications={notifications.items}
                notificationsUnread={notifications.unread}
                onNotificationsOpened={onFriendsNotificationsOpened}
                onNotificationsRefresh={onFriendsNotificationsRefresh}
                onNotificationsClearAll={onFriendsNotificationsClearAll}
                activeSessionId={
                  nowPlaying?.hosting &&
                  nowPlaying?.netplay &&
                  nowPlaying?.sessionId &&
                  isNetplayAllowlistedSystem(nowPlaying.game.consoleSystem)
                    ? nowPlaying.sessionId
                    : null
                }
                activeGameTitle={nowPlaying?.game.title ?? null}
                onInviteToSession={inviteFriendToSession}
                games={games}
                onOpenGame={onFriendsOpenGame}
                onHostCoOp={(gameId) => {
                  const g = games.find((x) => x.id === gameId);
                  if (!g) return;
                  if (!isNetplayAllowlistedSystem(g.consoleSystem)) {
                    setHint("That title isn't available for Host Co-Op.");
                    return;
                  }
                  setFriendsPanelOpen(false);
                  setSelected(g);
                  setLaunchStatus(null);
                  void playGame(g, { hostNetplay: true });
                }}
                onRespondFriendRequest={onRespondFriendRequest}
                onRespondSessionInvite={respondSessionInvite}
                onMedalUnlock={awardMedal}
                optionsRequestKey={friendsOptionsKey}
                quickChatRequestKey={friendsQuickChatKey}
                overlayDismissKey={friendsOverlayDismissKey}
                onFocusContextChange={setFriendsFocusCtx}
                initialPeerId={chatPeer?.id}
                initialPeerLabel={chatPeer?.label}
                leaveOff={friendsLeaveOff}
                onLeaveOffChange={setFriendsLeaveOff}
              />
            </div>
          ) : null}
          {visitedPanes.has("account") ? (
            <div
              data-console-pane="account"
              className={
                accountPaneActive ? "console-pane is-active" : "console-pane"
              }
              hidden={!accountPaneActive}
              {...(!accountPaneActive ? { inert: true } : {})}
            >
              <AccountScreen
                session={session}
                onSessionChange={onSessionChange}
                friendsCount={friendsCount}
                games={games}
                onMedalUnlock={awardMedal}
                onSwitchProfile={onSwitchProfile}
                onOpenFriends={() => openFriendsPanel()}
                onOpenFriendProfile={openPeerProfileRoot}
                queriesEnabled={accountPaneActive}
              />
            </div>
          ) : null}
        </div>
      </div>

      <GuideMenuFlyout
        open={guideMenuOpen}
        items={GUIDE_MENU}
        activeId={activeGuideMenuId}
        focusId={guideMenuFocusId}
        onClose={closeGuideMenu}
        onSelect={onGuideMenuSelect}
      />

      <SystemPowerMenu
        open={systemOpen}
        onPreferredFocus={bumpSystemPreferredFocus}
        gameTitle={nowPlaying?.game.title ?? null}
        canCloseGame={emulatorRunning || Boolean(nowPlaying)}
        canInviteToSession={Boolean(
          nowPlaying?.hosting &&
            nowPlaying?.netplay &&
            nowPlaying?.sessionId &&
            isNetplayAllowlistedSystem(nowPlaying.game.consoleSystem),
        )}
        canPassController={Boolean(emulatorRunning && nowPlaying?.netplay)}
        uiMuted={uiMuted}
        onUiMutedChange={(m) => {
          setUiMutedState(m);
          void window.retroConsole?.settings?.set({ muteBootSound: m });
        }}
        onClose={() => {
          playUiSfx("guideClose");
          closeSystemMenu();
        }}
        onCloseGame={() => void closeGameFromSystem()}
        onInviteFriends={() => {
          closeSystemMenu();
          openFriendsPanel("friends");
          setHint("Pick a friend · Invite to game");
        }}
        onPassController={() => {
          void (async () => {
            playUiSfx("confirm");
            closeSystemMenu();
            const result =
              await window.retroConsole?.emulator?.passController?.();
            const message =
              result?.message ??
              "Press F9 in RetroArch to toggle play/spectate.";
            setHint(message);
            setLaunchStatus(message);
            if (result?.ok) playUiSfx("launch");
            else playUiSfx("back");
          })();
        }}
        onRefreshGames={() => {
          closeSystemMenu();
          void refreshGames();
        }}
        onSwitchProfile={() => void switchProfileFromSystem()}
        onQuitApp={() => void quitAppFromSystem()}
      />

      {nowPlaying && (
        <NowPlayingOverlay
          title={nowPlaying.game.title}
          consoleSystem={nowPlaying.game.consoleSystem}
          mode={nowPlaying.mode}
          onStopPresence={() => void clearPresence()}
          onDismiss={() => setNowPlaying(null)}
          onOpenGame={() => openGame(nowPlaying.game)}
        />
      )}

      <ButtonPromptFooter
        screen={promptScreen}
        padFamily={gamepad.padFamily}
        status={hint}
        hidden={Boolean(wizardOpen)}
      />

      <DiscSelectModal
        open={Boolean(discPicker)}
        title={discPicker?.title}
        busy={busy}
        discs={(discPicker?.discs ?? []).map((d) => ({
          id: d.id,
          label: d.label,
          subtitle: d.subtitle,
        }))}
        onClose={() => {
          setDiscPicker(null);
          softFocusBump();
        }}
        onPick={(id) => {
          const pick = discPicker?.discs.find((d) => d.id === id);
          const pending = discPicker?.opts;
          setDiscPicker(null);
          if (!pick) return;
          void playGame(pick.game, { ...pending, discPicked: true });
        }}
      />

      <SettingsScreen
        open={settingsOpen}
        onClose={closeSettings}
        session={session}
        fullscreen={fullscreen}
        onToggleFullscreen={() => {
          void window.retroConsole?.display?.toggleFullscreen();
          awardMedal("sys_fullscreen");
        }}
        onOpenProfile={() => {
          goNav("account");
        }}
        onRerunSetup={() => setWizardOpen(true)}
        initialCategory={settingsCategory}
        onCategoryChange={onSettingsCategoryChange}
        onMedalUnlock={awardMedal}
        onAddGames={() => void addFolder()}
        onRefreshGames={() => void refreshGames()}
        onSwitchProfile={() => void switchProfileFromSystem()}
      />

      {exitTip ? (
        <div className="launch-exit-tip" role="status" aria-live="polite">
          <p className="launch-exit-tip-title">Playing</p>
          <p className="launch-exit-tip-body">{exitTip}</p>
          <button
            type="button"
            className="launch-exit-tip-dismiss console-focusable"
            data-console-focus="launch-exit-tip-dismiss"
            tabIndex={0}
            onClick={() => setExitTip(null)}
          >
            Got it
          </button>
        </div>
      ) : null}

      {oskTarget && (
        <OnScreenKeyboard
          target={oskTarget}
          padFamily={gamepad.padFamily}
          onClose={() => {
            const el = oskTarget.element;
            setOskTarget(null);
            setHint("Keyboard closed");
            window.requestAnimationFrame(() => {
              try {
                el.focus({ preventScroll: true });
              } catch {
                // ignore
              }
            });
          }}
        />
      )}

      {wizardChecked && (
        <SetupWizard
          open={wizardOpen}
          session={session}
          onSessionChange={(s) => onSessionChange(s)}
          onComplete={() => {
            setWizardOpen(false);
            // settings:set(setupComplete) auto-scans libraryFolders + broadcasts.
            void refreshLibrary();
            setHint("Setup complete — pick a game and Play");
          }}
          onLibraryChange={() => void refreshLibrary()}
          onMedalUnlock={awardMedal}
        />
      )}

      <AttractModeOverlay
        open={attract.active}
        userId={session.user.$id}
        games={games}
        clock={clock}
        onDismiss={attract.dismiss}
      />
    </div>
    </ConvexMedalsDataProvider>
  );
}

function formatClock(): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date());
  } catch {
    return "";
  }
}
