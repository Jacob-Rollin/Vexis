import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  createGameSession,
  endGameSession,
  getUiSfxMuted,
  getUiVolume,
  playUiSfx,
  searchGamesLibrary,
  setAmbientPadDucked,
  setUiSfxMuted,
  setUiVolume,
  startAmbientPad,
  stopAmbientPad,
  updateProfile,
  useGamepadNavigation,
  VexisLogo,
  type AuthSession,
  type GamepadFocusTarget,
} from "@retro-gaming/shared";
import { getAppwrite } from "./lib/appwrite";
import { VEXIS_BRAND_BASE } from "./lib/assets";
import { avatarById, getSavedAvatarId } from "./lib/avatars";
import { formatGamertag } from "./lib/identity";
import AccountMenu from "./components/AccountMenu";
import ButtonPromptFooter, {
  type PromptScreen,
} from "./components/ButtonPromptFooter";
import ConsoleAtmosphere from "./components/ConsoleAtmosphere";
import GuideOverlay, { type GuideTab } from "./components/GuideOverlay";
import MedalRuntime from "./components/MedalRuntime";
import NotificationsPanel from "./components/NotificationsPanel";
import NowPlayingOverlay from "./components/NowPlayingOverlay";
import OnScreenKeyboard, {
  isOskField,
  type OskTarget,
} from "./components/OnScreenKeyboard";
import HomeScreen from "./screens/HomeScreen";
import LibraryScreen from "./screens/LibraryScreen";
import GameDetailScreen from "./screens/GameDetailScreen";
import ChatScreen from "./screens/ChatScreen";
import AccountScreen from "./screens/AccountScreen";
import SettingsScreen from "./screens/SettingsScreen";
import SetupWizard from "./screens/SetupWizard";
import { useIdlePresence } from "./hooks/useIdlePresence";
import { useNotifications } from "./hooks/useNotifications";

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
  contentCrc32?: string | null;
  contentSha1?: string | null;
  developer?: string | null;
  publisher?: string | null;
  genre?: string | null;
  year?: string | null;
  description?: string | null;
  metadataSource?: string | null;
};

type NavId = "home" | "library" | "chat" | "account";

type PrimaryMenuId = "home" | "library" | "friends" | "settings";

type NowPlaying = {
  game: LocalGame;
  mode: string;
  sessionId: string | null;
};

type SettingsCategory =
  | "account"
  | "display"
  | "emulator"
  | "library"
  | "controllers";

type Props = {
  session: AuthSession;
  onSessionChange: (session: AuthSession | null) => void;
  /** Soft switch — Who's Playing without deleting the Appwrite session. */
  onSwitchProfile?: () => void;
};

/** BPM-style primary tabs (top center). Add games lives in Settings → Library. */
const PRIMARY_MENU: { id: PrimaryMenuId; label: string }[] = [
  { id: "home", label: "Home" },
  { id: "library", label: "Library" },
  { id: "friends", label: "Friends" },
  { id: "settings", label: "Settings" },
];

export default function ConsoleShell({
  session,
  onSessionChange,
  onSwitchProfile,
}: Props) {
  const [nav, setNav] = useState<NavId>("home");
  const [games, setGames] = useState<LocalGame[]>([]);
  const [selected, setSelected] = useState<LocalGame | null>(null);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState("Confirm · Back · Guide · LB/RB menu");
  const [launchStatus, setLaunchStatus] = useState<string | null>(null);
  /** Short on-screen exit tip after launching a game. */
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
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideTab, setGuideTab] = useState<GuideTab>("system");
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [emulatorRunning, setEmulatorRunning] = useState(false);
  const [guideHotkeyHint, setGuideHotkeyHint] = useState(
    "Ctrl+Shift+G · Hold Select+Start in-game · Guide / Y",
  );
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardChecked, setWizardChecked] = useState(false);
  const [nowPlaying, setNowPlaying] = useState<NowPlaying | null>(null);
  const [oskTarget, setOskTarget] = useState<OskTarget | null>(null);
  const [focusTargets, setFocusTargets] = useState<GamepadFocusTarget[]>([]);
  const [focusTick, setFocusTick] = useState(0);
  const [uiVolume, setUiVolumeState] = useState(1);
  const [uiMuted, setUiMutedState] = useState(false);
  const shellRef = useRef<HTMLDivElement>(null);
  const medalUnlockRef = useRef<((medalId: string) => void) | null>(null);
  const nowPlayingRef = useRef<NowPlaying | null>(null);
  nowPlayingRef.current = nowPlaying;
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

  const notifications = useNotifications({
    session,
    enabled: true,
  });

  const refreshLibrary = useCallback(async () => {
    const list = (await window.retroConsole?.library?.list()) ?? [];
    setGames(list);
  }, []);

  // Share mute + volume with boot Sound A (Display / Guide).
  useEffect(() => {
    let cancelled = false;
    void window.retroConsole?.settings?.get().then((s) => {
      if (cancelled) return;
      const muted = Boolean(s?.muteBootSound);
      const vol = typeof s?.uiVolume === "number" ? s.uiVolume : 1;
      setUiSfxMuted(muted);
      setUiVolume(vol);
      setUiMutedState(muted);
      setUiVolumeState(vol);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Ambient menu pad while in the shell; duck when a game is running.
  useEffect(() => {
    startAmbientPad();
    return () => {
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
    let cancelled = false;
    void window.retroConsole?.emulator?.guideHotkeys?.().then((h) => {
      if (cancelled || !h) return;
      setGuideHotkeyHint(
        `${h.electronLabel} · ${h.controllerComboLabel} in-game · Guide / Y`,
      );
    });
    void window.retroConsole?.emulator?.isRunning?.().then((running) => {
      if (!cancelled) setEmulatorRunning(Boolean(running));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const clients = getAppwrite();
    if (games.length === 0) return;
    let cancelled = false;
    (async () => {
      for (const game of games.slice(0, 24)) {
        if (cancelled) continue;
        // Hash / sidecar metadata (DAT stub offline-safe).
        if (
          !game.developer &&
          !game.publisher &&
          !game.genre &&
          !game.year &&
          !game.description
        ) {
          try {
            const meta = await window.retroConsole?.library?.enrichMetadata(
              game.id,
            );
            if (meta && !cancelled) {
              setGames((prev) =>
                prev.map((g) => (g.id === meta.id ? meta : g)),
              );
            }
          } catch {
            // ignore
          }
        }
        // Local sidecar / libretro Named_Boxarts when still placeholder.
        if (!game.coverArtUrl) {
          try {
            const enriched = await window.retroConsole?.library?.enrichCover(
              game.id,
            );
            if (enriched?.coverArtUrl && !cancelled) {
              setGames((prev) =>
                prev.map((g) => (g.id === enriched.id ? enriched : g)),
              );
            }
          } catch {
            // ignore
          }
        }
        if (!clients || game.remoteGameId || cancelled) continue;
        try {
          const hits = await searchGamesLibrary(clients, game.title);
          const hit = hits[0];
          if (!hit) continue;
          const current =
            (await window.retroConsole?.library?.list())?.find(
              (g) => g.id === game.id,
            ) ?? game;
          const patched = await window.retroConsole?.library?.patchMeta(game.id, {
            remoteGameId: hit.id,
            coverArtUrl: current.coverArtUrl || hit.cover_art_url,
            consoleSystem: hit.console_system || game.consoleSystem,
          });
          if (patched && !cancelled) {
            setGames((prev) =>
              prev.map((g) => (g.id === patched.id ? patched : g)),
            );
          }
        } catch {
          // Offline / empty catalog — ignore.
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [games.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Profile edit / nested modals mount without shell state — refresh pad targets.
  useEffect(() => {
    const root = shellRef.current;
    if (!root) return;
    const mo = new MutationObserver(() => {
      setFocusTick((n) => n + 1);
    });
    mo.observe(root, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, []);

  useLayoutEffect(() => {
    const root = shellRef.current;
    if (!root) {
      setFocusTargets([]);
      return;
    }

    const nodes = Array.from(
      root.querySelectorAll<HTMLElement>("[data-console-focus]"),
    ).filter((el) => {
      if (
        el.hasAttribute("disabled") ||
        el.getAttribute("aria-disabled") === "true"
      ) {
        return false;
      }
      const style = window.getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") return false;
      // OSK owns its own gamepad loop — hide shell targets while open.
      if (oskTarget) return false;
      if (guideOpen) return Boolean(el.closest(".friends-overlay"));
      if (notificationsOpen) {
        return Boolean(el.closest("[data-notifications-panel]"));
      }
      // Account dropdown: trap focus to menu items only.
      if (menuOpen) return Boolean(el.closest("[data-account-menu]"));
      // Settings modal owns pad focus while open (no mouse traps).
      if (settingsOpen) return Boolean(el.closest(".settings-overlay"));
      if (wizardOpen) return false;
      if (document.querySelector("[data-profile-edit]")) {
        return Boolean(el.closest("[data-profile-edit]"));
      }
      return (
        !el.closest(".friends-overlay") &&
        !el.closest("[data-account-menu]") &&
        !el.closest("[data-notifications-panel]")
      );
    });

    setFocusTargets(
      nodes.map((el, i) => ({
        id: el.getAttribute("data-console-focus") || el.id || `focus-${i}`,
        element: el,
      })),
    );
  }, [
    nav,
    selected,
    guideOpen,
    guideTab,
    notificationsOpen,
    emulatorRunning,
    nowPlaying,
    settingsOpen,
    menuOpen,
    wizardOpen,
    oskTarget,
    games,
    busy,
    focusTick,
  ]);

  const menuIndexRef = useRef(0);

  const openSettings = useCallback((category: SettingsCategory = "account") => {
    setSettingsCategory(category);
    setSettingsOpen((wasOpen) => {
      if (!wasOpen) playUiSfx("modalOpen");
      return true;
    });
    setMenuOpen(false);
    setGuideOpen((wasOpen) => {
      if (wasOpen) playUiSfx("guideClose");
      return false;
    });
    setGuideTab("system");
    setNotificationsOpen(false);
  }, []);

  const closeSettings = useCallback(() => {
    setSettingsOpen((wasOpen) => {
      if (wasOpen) playUiSfx("modalClose");
      return false;
    });
  }, []);

  const openGuide = useCallback((opts?: { tab?: GuideTab }) => {
    setSettingsOpen((wasOpen) => {
      if (wasOpen) playUiSfx("modalClose");
      return false;
    });
    setMenuOpen(false);
    setNotificationsOpen(false);
    setSelected(null);
    const tab = opts?.tab ?? "system";
    setGuideTab(tab);
    // Refresh mute/volume in case Display settings changed them.
    setUiMutedState(getUiSfxMuted());
    setUiVolumeState(getUiVolume());
    setGuideOpen((wasOpen) => {
      if (!wasOpen) playUiSfx("guideOpen");
      return true;
    });
    const idx = PRIMARY_MENU.findIndex((item) =>
      tab === "friends" ? item.id === "friends" : item.id === "home",
    );
    if (idx >= 0) menuIndexRef.current = idx;
    setHint(tab === "friends" ? "Friends" : "Quick Access");
  }, []);

  const closeGuide = useCallback(() => {
    setGuideOpen(false);
    setGuideTab("system");
    setHint("Closed Quick Access");
  }, []);

  const clearPresence = useCallback(
    async (opts?: { hint?: string | null }) => {
      const clients = getAppwrite();
      const profile = sessionRef.current.profile;
      const playing = nowPlayingRef.current;
      if (clients && profile) {
        try {
          if (playing?.sessionId) {
            // End the lobby / game session whenever presence clears.
            await endGameSession(clients, playing.sessionId).catch(() => null);
          }
          // Always clear sticky in_game even if local nowPlaying was already null.
          if (
            profile.status === "in_game" ||
            profile.current_game_title ||
            playing
          ) {
            const next = await updateProfile(clients, profile.id, {
              status: "online",
              current_game_title: null,
              current_console: null,
            });
            onSessionChangeRef.current({
              user: sessionRef.current.user,
              profile: next,
            });
          }
        } catch {
          // ignore
        }
      }
      setNowPlaying(null);
      if (opts?.hint !== null) {
        setHint(opts?.hint ?? "Presence cleared");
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
    const unsub = window.retroConsole?.emulator?.onSession?.((payload) => {
      if (payload.type === "started") {
        setEmulatorRunning(true);
        setHint(`Playing ${payload.title}`);
        return;
      }
      if (payload.type === "open-guide") {
        openGuide();
        return;
      }
      if (payload.type === "exited") {
        setEmulatorRunning(false);
        // End lobby + clear in_game; restore Guide hint after clearPresence.
        void (async () => {
          await clearPresenceRef.current({ hint: null });
          setHint(
            payload.reason === "guide"
              ? "Guide — returned from game"
              : `Left ${payload.title}`,
          );
          if (payload.openGuide || payload.reason === "guide") {
            openGuide();
          }
        })();
      }
    });
    return () => {
      unsub?.();
    };
  }, [openGuide]);

  const goNav = useCallback((id: NavId) => {
    if (id === "home" || id === "library") {
      const idx = PRIMARY_MENU.findIndex((item) => item.id === id);
      if (idx >= 0) menuIndexRef.current = idx;
    }
    setNav(id);
    setSelected(null);
    setGuideOpen(false);
    setGuideTab("system");
    setMenuOpen(false);
    setNotificationsOpen(false);
    setSettingsOpen((wasOpen) => {
      if (wasOpen) playUiSfx("modalClose");
      return false;
    });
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
        setGuideOpen(false);
        setGuideTab("system");
        setSettingsOpen(false);
        setMenuOpen(false);
        setNotificationsOpen(false);
      }
    } finally {
      setBusy(false);
    }
  }, []);

  const onPrimaryMenu = useCallback(
    (id: PrimaryMenuId) => {
      const idx = PRIMARY_MENU.findIndex((item) => item.id === id);
      if (idx >= 0) menuIndexRef.current = idx;

      setMenuOpen(false);
      setNotificationsOpen(false);
      if (id === "friends") {
        openGuide({ tab: "friends" });
        return;
      }
      if (id === "settings") {
        setGuideOpen((wasOpen) => {
          if (wasOpen) playUiSfx("guideClose");
          return false;
        });
        setGuideTab("system");
        setSelected(null);
        // openSettings closes Guide + plays modalOpen / guideClose as needed.
        openSettings("account");
        setHint("Settings");
        return;
      }
      goNav(id);
      setHint(id === "home" ? "Home" : "Library");
    },
    [goNav, openGuide, openSettings],
  );

  const activePrimaryId = ((): PrimaryMenuId => {
    if (settingsOpen) return "settings";
    if (guideOpen && guideTab === "friends") return "friends";
    if (nav === "library") return "library";
    return "home";
  })();

  const cyclePrimaryMenu = useCallback(
    (direction: -1 | 1) => {
      if (wizardOpen || menuOpen) return;
      const next =
        (menuIndexRef.current + direction + PRIMARY_MENU.length) %
        PRIMARY_MENU.length;
      const item = PRIMARY_MENU[next];
      if (!item) return;
      onPrimaryMenu(item.id);
    },
    [menuOpen, onPrimaryMenu, wizardOpen],
  );

  // Wizard / OSK block shell pad; settings stays closed via shoulders / B.
  const [updateBlocksPad, setUpdateBlocksPad] = useState(false);
  useEffect(() => {
    const onUpdatePrompt = (e: Event) => {
      const detail = (e as CustomEvent<{ blocking?: boolean }>).detail;
      setUpdateBlocksPad(Boolean(detail?.blocking));
    };
    window.addEventListener("vexis:update-prompt", onUpdatePrompt);
    return () =>
      window.removeEventListener("vexis:update-prompt", onUpdatePrompt);
  }, []);

  const overlaysBlockPad =
    wizardOpen || Boolean(oskTarget) || updateBlocksPad;

  const openOskFor = useCallback((el: HTMLInputElement | HTMLTextAreaElement) => {
    const id =
      el.getAttribute("data-console-focus") ||
      el.getAttribute("data-osk") ||
      el.id ||
      "osk-field";
    setOskTarget({ id, element: el });
    setHint("On-screen keyboard");
  }, []);

  const gamepad = useGamepadNavigation({
    targets: focusTargets,
    enabled: !overlaysBlockPad,
    mode: menuOpen ? "index" : "spatial",
    onConfirm: (t) => {
      if (isOskField(t.element)) {
        openOskFor(t.element);
        return false;
      }
      setHint(`Selected ${t.id}`);
    },
    onBack: () => {
      if (wizardOpen || oskTarget) return;
      // B already plays "back" in useGamepadNavigation — don't stack close cues.
      if (guideOpen) {
        closeGuide();
        return;
      }
      if (notificationsOpen) {
        setNotificationsOpen(false);
        setHint("Closed notifications");
        return;
      }
      if (settingsOpen) {
        setSettingsOpen(false);
        return;
      }
      if (menuOpen) {
        setMenuOpen(false);
        setHint("Closed account menu");
        return;
      }
      if (selected) {
        setSelected(null);
        setHint("Back");
        return;
      }
      if (nav === "chat" || nav === "account") {
        setNav("home");
        setHint("Home");
        return;
      }
      // B / Circle is Back within UI only — never exit fullscreen / windowed.
    },
    onGuide: () => {
      if (wizardOpen || oskTarget) return;
      if (settingsOpen) {
        closeSettings();
      }
      if (notificationsOpen) setNotificationsOpen(false);
      if (guideOpen) {
        playUiSfx("guideClose");
        closeGuide();
        return;
      }
      // openGuide plays guideOpen when transitioning closed → open.
      openGuide();
    },
    onShoulderLeft: () => {
      if (oskTarget) return;
      cyclePrimaryMenu(-1);
    },
    onShoulderRight: () => {
      if (oskTarget) return;
      cyclePrimaryMenu(1);
    },
  });

  const promptScreen = ((): PromptScreen => {
    if (wizardOpen) return "wizard";
    if (oskTarget) return "osk";
    if (emulatorRunning) return "playing";
    if (guideOpen && guideTab === "friends") return "friends";
    if (guideOpen) return "guide";
    if (notificationsOpen) return "guide";
    if (settingsOpen) return "settings";
    if (selected) return "detail";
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

  async function playGame(game: LocalGame) {
    setBusy(true);
    setLaunchStatus(null);
    try {
      const result = await window.retroConsole?.library?.launch(game.id);
      if (!result) {
        setLaunchStatus("Launcher unavailable outside Electron.");
        return;
      }
      setLaunchStatus(result.message);
      if (result.needsSetup) {
        setWizardOpen(true);
        return;
      }
      if (result.needsCore) {
        openSettings("emulator");
        return;
      }
      if (result.game) {
        setGames((prev) =>
          prev.map((g) => (g.id === result.game!.id ? result.game! : g)),
        );
        setSelected(result.game);
      }

      // Never set Now Playing / in_game presence if spawn failed or exited immediately.
      if (!result.ok) return;

      let sessionId: string | null = null;
      const clients = getAppwrite();
      const profile = session.profile;
      if (clients && profile) {
        try {
          const gs = await createGameSession(clients, {
            hostId: session.user.$id,
            title: game.title,
            gameId: game.remoteGameId,
          });
          sessionId = gs.id;
          const nextProfile = await updateProfile(clients, profile.id, {
            status: "in_game",
            current_game_title: game.title,
            current_console: game.consoleSystem,
          });
          onSessionChange({
            user: session.user,
            profile: nextProfile,
          });
        } catch {
          // Session recording is best-effort when Appwrite is up.
        }
      }

      setNowPlaying({
        game: result.game ?? game,
        mode: result.mode,
        sessionId,
      });
      if (result.mode === "emulator") {
        setEmulatorRunning(true);
        playUiSfx("launch");
        setExitTip(
          "Exit to Vexis: Guide → Close game · Ctrl+Shift+G · Hold Select+Start / F12",
        );
      }
      setHint(
        `Playing ${game.title} · Guide → Close game · Ctrl+Shift+G · Select+Start / F12`,
      );
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!exitTip) return;
    const t = window.setTimeout(() => setExitTip(null), 9000);
    return () => window.clearTimeout(t);
  }, [exitTip]);

  async function closeGameFromGuide() {
    setBusy(true);
    try {
      if (emulatorRunning) {
        await window.retroConsole?.emulator?.quit("quit");
        setEmulatorRunning(false);
      }
      setExitTip(null);
      await clearPresence({ hint: "Game closed · back in Vexis" });
    } finally {
      setBusy(false);
    }
  }

  async function switchProfileFromGuide() {
    setBusy(true);
    try {
      if (emulatorRunning) {
        await window.retroConsole?.emulator?.quit("quit");
        setEmulatorRunning(false);
      }
      await clearPresence({ hint: null });
      closeGuide();
      // Keep Appwrite session warm — Who's Playing can re-enter without re-auth.
      onSwitchProfile?.();
    } finally {
      setBusy(false);
    }
  }

  async function quitAppFromGuide() {
    setBusy(true);
    try {
      if (emulatorRunning) {
        await window.retroConsole?.emulator?.quit("quit");
      }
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
      setHint(`Removed ${game.title}`);
    } finally {
      setBusy(false);
    }
  }

  function openGame(game: LocalGame) {
    setSelected(game);
    setLaunchStatus(null);
  }

  function openChat(peerUserId: string, label: string) {
    setChatPeer({ id: peerUserId, label });
    setNav("chat");
    setSelected(null);
    setGuideOpen(false);
    setGuideTab("system");
    setNotificationsOpen(false);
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
  const avatarSrc = session.profile?.avatar_url || poolAvatar?.src || null;
  const vxScore = session.profile?.vx_score ?? 0;
  const syncLevel = session.profile?.sync_level ?? 1;

  function awardMedal(medalId: string) {
    medalUnlockRef.current?.(medalId);
  }

  return (
    <div className="xbox-shell console-home" ref={shellRef}>
      <ConsoleAtmosphere />
      <MedalRuntime
        session={session}
        fullscreen={fullscreen}
        unlockRef={medalUnlockRef}
        onProgress={(vx, sync) => {
          if (!session.profile) return;
          onSessionChange({
            user: session.user,
            profile: {
              ...session.profile,
              vx_score: vx,
              sync_level: sync,
            },
          });
        }}
      />
      <header className="console-topbar">
        <div className="console-topbar-left">
          <button
            type="button"
            className="console-brand-mark"
            data-console-focus="brand-home"
            aria-label="Vexis home"
            onClick={() => goNav("home")}
          >
            <VexisLogo
              variant="dark"
              layout="mark"
              size="sm"
              basePath={VEXIS_BRAND_BASE}
              alt=""
            />
          </button>
          <div className="console-profile-wrap">
            <button
              type="button"
              className="console-profile-chip"
              data-console-focus="profile"
              aria-label="Account"
              aria-expanded={menuOpen}
              onClick={() => {
                setMenuOpen((v) => {
                  const next = !v;
                  playUiSfx(next ? "modalOpen" : "modalClose");
                  return next;
                });
                setGuideOpen((wasOpen) => {
                  if (wasOpen) playUiSfx("guideClose");
                  return false;
                });
                setGuideTab("system");
                setNotificationsOpen(false);
              }}
            >
              <span className="console-avatar is-circle is-sm">
                {avatarSrc ? (
                  <img src={avatarSrc} alt="" />
                ) : (
                  <span>{(display ?? "?").slice(0, 1).toUpperCase()}</span>
                )}
              </span>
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
                setMenuOpen(false);
                playUiSfx("modalClose");
              }}
              onSessionChange={onSessionChange}
              onOpenProfile={() => goNav("account")}
              onOpenSettings={() => openSettings("account")}
              avatarFallbackSrc={poolAvatar?.src ?? null}
              onSwitchProfile={onSwitchProfile}
            />
          </div>
        </div>

        <nav className="console-primary-menu" aria-label="Console navigation">
          {PRIMARY_MENU.map((item) => {
            const active = item.id === activePrimaryId && !selected;
            return (
              <button
                key={item.id}
                type="button"
                className={`console-primary-item ${active ? "is-active" : ""}`}
                data-console-focus={`menu-${item.id}`}
                aria-current={active ? "page" : undefined}
                onClick={() => onPrimaryMenu(item.id)}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="console-topbar-right">
          <div className="console-topbar-avatar-wrap">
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
              aria-expanded={notificationsOpen}
              onClick={() => {
                setMenuOpen(false);
                setGuideOpen(false);
                setNotificationsOpen((v) => {
                  const next = !v;
                  playUiSfx(next ? "modalOpen" : "modalClose");
                  return next;
                });
              }}
            >
              <span aria-hidden>🔔</span>
              {notifications.unread > 0 ? (
                <span className="notifications-bell-dot" aria-hidden />
              ) : null}
            </button>
            <NotificationsPanel
              open={notificationsOpen}
              items={notifications.items}
              onOpened={() => {
                notifications.markAllSeen();
              }}
              onClose={() => {
                setNotificationsOpen(false);
                playUiSfx("modalClose");
              }}
            />
          </div>
          <span className="console-clock" aria-label="Current time">
            {clock}
          </span>
        </div>
      </header>

      <div className="console-body">
        <div className="console-main">
          {selected ? (
            <GameDetailScreen
              game={selected}
              userId={session.user.$id}
              onBack={() => setSelected(null)}
              onPlay={() => void playGame(selected)}
              onRemove={() => void removeGame(selected)}
              onCoverChange={(g) => {
                setSelected(g);
                setGames((prev) => prev.map((x) => (x.id === g.id ? g : x)));
              }}
              onMedalUnlock={awardMedal}
              busy={busy}
              status={launchStatus}
            />
          ) : nav === "home" ? (
            <HomeScreen
              games={games}
              onOpenGame={openGame}
              onPlayGame={(g) => void playGame(g)}
              onAddFolder={() => void addFolder()}
              onGoLibrary={() => goNav("library")}
              onOpenSetup={() => setWizardOpen(true)}
              onOpenEmulatorSettings={() => openSettings("emulator")}
              busy={busy}
            />
          ) : nav === "library" ? (
            <LibraryScreen
              games={games}
              onOpenGame={openGame}
              onAddFolder={() => void addFolder()}
              onAddFiles={() => void addFiles()}
              busy={busy}
            />
          ) : nav === "chat" ? (
            <ChatScreen
              session={session}
              initialPeerId={chatPeer?.id}
              initialPeerLabel={chatPeer?.label}
              onMedalUnlock={awardMedal}
            />
          ) : (
            <AccountScreen
              session={session}
              onSessionChange={onSessionChange}
              friendsCount={friendsCount}
              onMedalUnlock={awardMedal}
              onSwitchProfile={onSwitchProfile}
            />
          )}
        </div>
      </div>

      <GuideOverlay
        open={guideOpen}
        session={session}
        gameTitle={nowPlaying?.game.title ?? null}
        emulatorRunning={emulatorRunning}
        hasNowPlaying={Boolean(nowPlaying)}
        hotkeyHint={guideHotkeyHint}
        activeTab={guideTab}
        onTabChange={setGuideTab}
        uiVolume={uiVolume}
        uiMuted={uiMuted}
        onUiVolumeChange={(v) => {
          setUiVolumeState(v);
          void window.retroConsole?.settings?.set({ uiVolume: v });
        }}
        onUiMutedChange={(m) => {
          setUiMutedState(m);
          void window.retroConsole?.settings?.set({ muteBootSound: m });
        }}
        onClose={() => {
          playUiSfx("guideClose");
          closeGuide();
        }}
        onCloseGame={() => void closeGameFromGuide()}
        onInviteFriends={() => {
          setGuideTab("friends");
          setHint("Invite friends");
        }}
        onSwitchProfile={() => void switchProfileFromGuide()}
        onQuitApp={() => void quitAppFromGuide()}
        onOpenChat={openChat}
        onFriendsCount={setFriendsCount}
        onMedalUnlock={awardMedal}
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
        onMedalUnlock={awardMedal}
        onAddGames={() => void addFolder()}
        onSwitchProfile={() => void switchProfileFromGuide()}
      />

      {exitTip ? (
        <div className="launch-exit-tip" role="status" aria-live="polite">
          <p className="launch-exit-tip-title">Playing</p>
          <p className="launch-exit-tip-body">{exitTip}</p>
          <button
            type="button"
            className="launch-exit-tip-dismiss"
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
            void refreshLibrary();
            setHint("Setup complete — pick a game and Play");
          }}
          onLibraryChange={() => void refreshLibrary()}
          onMedalUnlock={awardMedal}
        />
      )}
    </div>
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
