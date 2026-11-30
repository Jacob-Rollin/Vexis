import { useCallback, useEffect, useRef, useState } from "react";
import {
  createGameSession,
  endGameSession,
  searchGamesLibrary,
  updateProfile,
  useGamepadNavigation,
  type AuthSession,
  type GamepadFocusTarget,
} from "@retro-gaming/shared";
import { getAppwrite } from "./lib/appwrite";
import AccountMenu from "./components/AccountMenu";
import FriendsRail from "./components/FriendsRail";
import NowPlayingOverlay from "./components/NowPlayingOverlay";
import HomeScreen from "./screens/HomeScreen";
import LibraryScreen from "./screens/LibraryScreen";
import GameDetailScreen from "./screens/GameDetailScreen";
import ChatScreen from "./screens/ChatScreen";
import AccountScreen from "./screens/AccountScreen";
import SettingsScreen from "./screens/SettingsScreen";
import SetupWizard from "./screens/SetupWizard";
import ControllersScreen from "./screens/ControllersScreen";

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
};

type NavId = "home" | "library" | "controllers" | "chat" | "account";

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
};

const MARK = "/vexis-1-purple.png";

export default function ConsoleShell({ session, onSessionChange }: Props) {
  const [nav, setNav] = useState<NavId>("home");
  const [games, setGames] = useState<LocalGame[]>([]);
  const [selected, setSelected] = useState<LocalGame | null>(null);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState("F11 fullscreen · Esc windowed");
  const [launchStatus, setLaunchStatus] = useState<string | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [chatPeer, setChatPeer] = useState<{
    id: string;
    label: string;
  } | null>(null);
  const [padConnected, setPadConnected] = useState(false);
  const [search, setSearch] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsCategory, setSettingsCategory] =
    useState<SettingsCategory>("account");
  const [friendsCount, setFriendsCount] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardChecked, setWizardChecked] = useState(false);
  const [nowPlaying, setNowPlaying] = useState<NowPlaying | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const refreshLibrary = useCallback(async () => {
    const list = (await window.retroConsole?.library?.list()) ?? [];
    setGames(list);
  }, []);

  useEffect(() => {
    void refreshLibrary();
  }, [refreshLibrary]);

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
    const clients = getAppwrite();
    if (!clients || games.length === 0) return;
    let cancelled = false;
    (async () => {
      for (const game of games.slice(0, 20)) {
        if (game.remoteGameId || cancelled) continue;
        try {
          const hits = await searchGamesLibrary(clients, game.title);
          const hit = hits[0];
          if (!hit) continue;
          const patched = await window.retroConsole?.library?.patchMeta(game.id, {
            remoteGameId: hit.id,
            coverArtUrl: hit.cover_art_url,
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

  const navTargets: GamepadFocusTarget[] = [
    { id: "nav-home", element: document.getElementById("nav-home") },
    { id: "nav-library", element: document.getElementById("nav-library") },
    {
      id: "nav-controllers",
      element: document.getElementById("nav-controllers"),
    },
  ];

  const gamepad = useGamepadNavigation({
    targets: navTargets,
    enabled: !selected && !settingsOpen && !menuOpen && !wizardOpen,
    columns: 1,
    onConfirm: (t) => {
      const id = t.id.replace("nav-", "") as NavId;
      if (id === "home" || id === "library" || id === "controllers") {
        setNav(id);
        setSelected(null);
        setHint(`Opened ${id}`);
      }
    },
    onBack: () => {
      if (wizardOpen) return;
      if (settingsOpen) {
        setSettingsOpen(false);
        return;
      }
      if (menuOpen) {
        setMenuOpen(false);
        return;
      }
      if (selected) {
        setSelected(null);
        setHint("Back to library");
        return;
      }
      if (fullscreen) {
        void window.retroConsole?.display?.setFullscreen(false);
        setHint("Exited fullscreen");
      }
    },
  });

  useEffect(() => {
    setPadConnected(gamepad.connected);
  }, [gamepad.connected]);

  async function addFolder() {
    setBusy(true);
    try {
      const result = await window.retroConsole?.library?.pickFolder();
      if (result && !result.cancelled) {
        setGames(result.games);
        setHint(`Added ${result.added} from ${result.folder}`);
        setNav("library");
      }
    } finally {
      setBusy(false);
    }
  }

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
      if (result.game) {
        setGames((prev) =>
          prev.map((g) => (g.id === result.game!.id ? result.game! : g)),
        );
        setSelected(result.game);
      }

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
      setHint(`Playing ${game.title}`);
    } finally {
      setBusy(false);
    }
  }

  async function clearPresence() {
    const clients = getAppwrite();
    const profile = session.profile;
    if (clients && profile) {
      try {
        if (nowPlaying?.sessionId) {
          await endGameSession(clients, nowPlaying.sessionId).catch(() => null);
        }
        const next = await updateProfile(clients, profile.id, {
          status: "online",
          current_game_title: null,
          current_console: null,
        });
        onSessionChange({ user: session.user, profile: next });
      } catch {
        // ignore
      }
    }
    setNowPlaying(null);
    setHint("Presence cleared");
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
  }

  function openSettings(category: SettingsCategory = "account") {
    setSettingsCategory(category);
    setSettingsOpen(true);
    setMenuOpen(false);
  }

  const display =
    session.profile?.display_name ||
    session.profile?.username ||
    session.user.name ||
    session.user.email;

  const searchHits = search.trim()
    ? games
        .filter((g) =>
          g.title.toLowerCase().includes(search.trim().toLowerCase()),
        )
        .slice(0, 8)
    : [];

  const presenceTitle =
    nowPlaying?.game.title ||
    session.profile?.current_game_title ||
    null;

  return (
    <div className="xbox-shell">
      <header className="xbox-topbar">
        <button
          type="button"
          className="xbox-brand"
          onClick={() => {
            setNav("home");
            setSelected(null);
          }}
          aria-label="Vexis home"
        >
          <img src={MARK} alt="" width={32} height={32} />
          <span>Vexis</span>
        </button>

        <div className="xbox-search-wrap">
          <label className="xbox-search">
            <span className="xbox-search-icon" aria-hidden>
              ⌕
            </span>
            <input
              ref={searchRef}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search for games, people, and more"
              aria-label="Search for games, people, and more"
            />
          </label>
          {searchHits.length > 0 && (
            <div className="xbox-search-results" role="listbox">
              {searchHits.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  role="option"
                  onClick={() => {
                    setSearch("");
                    openGame(g);
                  }}
                >
                  {g.title}
                  <span>{g.consoleSystem}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="xbox-top-actions">
          {presenceTitle && (
            <button
              type="button"
              className="xbox-presence-chip"
              title="Now playing"
              onClick={() => {
                if (nowPlaying) openGame(nowPlaying.game);
              }}
            >
              <span className="xbox-presence-dot" aria-hidden />
              {presenceTitle}
            </button>
          )}

          <button
            type="button"
            className="xbox-icon-btn"
            aria-label="Friends"
            title="Friends"
            onClick={() => {
              setNotifOpen(false);
              setMenuOpen(false);
              setHint(`${friendsCount} friends`);
            }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path
                d="M16 11a4 4 0 1 0-4-4 4 4 0 0 0 4 4ZM8 13a4 4 0 1 0-4-4 4 4 0 0 0 4 4ZM8 15c-2.67 0-8 1.34-8 4v1h10v-1c0-1.1.45-2.1 1.17-2.9A12.3 12.3 0 0 0 8 15Zm8-2c-2.67 0-8 1.34-8 4v1h16v-1c0-2.66-5.33-4-8-4Z"
                fill="currentColor"
              />
            </svg>
            {friendsCount > 0 && (
              <span className="xbox-badge">{friendsCount}</span>
            )}
          </button>

          <div className="xbox-notif-wrap">
            <button
              type="button"
              className="xbox-icon-btn"
              aria-label="Notifications"
              aria-expanded={notifOpen}
              onClick={() => {
                setNotifOpen((v) => !v);
                setMenuOpen(false);
              }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
                <path
                  d="M12 22a2.2 2.2 0 0 0 2.2-2.2h-4.4A2.2 2.2 0 0 0 12 22Zm7-6.2V11a7 7 0 0 0-5.5-6.8V3.5a1.5 1.5 0 0 0-3 0v.7A7 7 0 0 0 5 11v4.8L3 18v1h18v-1l-2-2.2Z"
                  fill="currentColor"
                />
              </svg>
            </button>
            {notifOpen && (
              <div className="xbox-notif-panel" role="dialog">
                <p className="xbox-notif-title">Notifications</p>
                <p className="xbox-notif-empty">
                  No alerts yet. Friend requests appear in the Friends rail.
                </p>
              </div>
            )}
          </div>

          <div className="xbox-avatar-wrap">
            <button
              type="button"
              className="console-avatar is-circle is-sm xbox-avatar-btn"
              aria-label="Account menu"
              aria-expanded={menuOpen}
              onClick={() => {
                setMenuOpen((v) => !v);
                setNotifOpen(false);
              }}
            >
              {session.profile?.avatar_url ? (
                <img src={session.profile.avatar_url} alt="" />
              ) : (
                <span>{(display ?? "?").slice(0, 1).toUpperCase()}</span>
              )}
            </button>
            <AccountMenu
              open={menuOpen}
              session={session}
              onClose={() => setMenuOpen(false)}
              onSessionChange={onSessionChange}
              onOpenProfile={() => {
                setNav("account");
                setSelected(null);
              }}
              onOpenSettings={() => openSettings("account")}
            />
          </div>
        </div>
      </header>

      <div className="xbox-body">
        <div className="xbox-rail">
          <nav className="xbox-rail-nav" aria-label="Primary">
            <button
              type="button"
              id="nav-home"
              className={`xbox-rail-item ${nav === "home" && !selected ? "is-active" : ""} ${gamepad.targets[gamepad.activeIndex]?.id === "nav-home" ? "is-focused" : ""}`}
              onClick={() => {
                setNav("home");
                setSelected(null);
              }}
            >
              <span className="xbox-rail-glyph" aria-hidden>
                ⌂
              </span>
              Home
            </button>
            <button
              type="button"
              id="nav-library"
              className={`xbox-rail-item ${nav === "library" && !selected ? "is-active" : ""} ${gamepad.targets[gamepad.activeIndex]?.id === "nav-library" ? "is-focused" : ""}`}
              onClick={() => {
                setNav("library");
                setSelected(null);
              }}
            >
              <span className="xbox-rail-glyph" aria-hidden>
                ▦
              </span>
              Library
            </button>
            <button
              type="button"
              id="nav-controllers"
              className={`xbox-rail-item ${nav === "controllers" && !selected ? "is-active" : ""} ${gamepad.targets[gamepad.activeIndex]?.id === "nav-controllers" ? "is-focused" : ""}`}
              onClick={() => {
                setNav("controllers");
                setSelected(null);
              }}
            >
              <span className="xbox-rail-glyph" aria-hidden>
                ⌖
              </span>
              Controllers
            </button>
          </nav>

          <FriendsRail
            session={session}
            onOpenChat={openChat}
            onFriendsCount={setFriendsCount}
          />
        </div>

        <div className="xbox-main">
          {selected ? (
            <GameDetailScreen
              game={selected}
              onBack={() => setSelected(null)}
              onPlay={() => void playGame(selected)}
              onRemove={() => void removeGame(selected)}
              busy={busy}
              status={launchStatus}
            />
          ) : nav === "home" ? (
            <HomeScreen
              games={games}
              onOpenGame={openGame}
              onAddFolder={() => void addFolder()}
              onGoLibrary={() => setNav("library")}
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
          ) : nav === "controllers" ? (
            <ControllersScreen />
          ) : nav === "chat" ? (
            <ChatScreen
              session={session}
              initialPeerId={chatPeer?.id}
              initialPeerLabel={chatPeer?.label}
            />
          ) : (
            <AccountScreen
              session={session}
              onSessionChange={onSessionChange}
              friendsCount={friendsCount}
            />
          )}
        </div>
      </div>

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

      <footer className="console-footer xbox-footer">
        <p className="console-legal-stub m-0 max-w-xl">
          BYO ROMs only — never bundled. Emulator path in Settings or Setup.
        </p>
        <div className="flex shrink-0 items-center gap-3 font-mono text-xs uppercase tracking-[0.16em] text-console-muted">
          <HintBadge keys="F11" label="Fullscreen" />
          <HintBadge keys="Esc" label="Back" />
          <span className="text-console-dim">
            {fullscreen ? "Fullscreen" : "Windowed"}
            {padConnected ? " · Pad" : ""}
          </span>
        </div>
        <p className="sr-only" aria-live="polite">
          {hint}
        </p>
      </footer>

      <SettingsScreen
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        session={session}
        fullscreen={fullscreen}
        onToggleFullscreen={() => {
          void window.retroConsole?.display?.toggleFullscreen();
        }}
        onOpenProfile={() => {
          setNav("account");
          setSelected(null);
        }}
        onRerunSetup={() => setWizardOpen(true)}
        initialCategory={settingsCategory}
      />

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
        />
      )}
    </div>
  );
}

function HintBadge({ keys, label }: { keys: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <kbd className="rounded border border-white/15 bg-console-elevated px-1.5 py-0.5 text-console-accent-bright">
        {keys}
      </kbd>
      <span>{label}</span>
    </span>
  );
}
