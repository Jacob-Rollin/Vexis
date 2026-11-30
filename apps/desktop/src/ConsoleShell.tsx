import { useCallback, useEffect, useState } from "react";
import {
  createGameSession,
  searchGamesLibrary,
  updateProfile,
  useGamepadNavigation,
  type AuthSession,
  type GamepadFocusTarget,
} from "@retro-gaming/shared";
import { getAppwrite } from "./lib/appwrite";
import HomeScreen from "./screens/HomeScreen";
import LibraryScreen from "./screens/LibraryScreen";
import GameDetailScreen from "./screens/GameDetailScreen";
import FriendsScreen from "./screens/FriendsScreen";
import ChatScreen from "./screens/ChatScreen";
import AccountScreen from "./screens/AccountScreen";
import SettingsScreen from "./screens/SettingsScreen";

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

type NavId =
  | "home"
  | "library"
  | "friends"
  | "chat"
  | "account"
  | "settings";

type Props = {
  session: AuthSession;
  onSessionChange: (session: AuthSession | null) => void;
};

const NAV: { id: NavId; label: string }[] = [
  { id: "home", label: "Home" },
  { id: "library", label: "Library" },
  { id: "friends", label: "Friends" },
  { id: "chat", label: "Chat" },
  { id: "account", label: "Account" },
  { id: "settings", label: "Settings" },
];

const MARK = "/vexis-1-purple.png";

export default function ConsoleShell({ session, onSessionChange }: Props) {
  const [nav, setNav] = useState<NavId>("home");
  const [games, setGames] = useState<LocalGame[]>([]);
  const [selected, setSelected] = useState<LocalGame | null>(null);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState("F11 fullscreen · Esc windowed · D-pad navigate");
  const [launchStatus, setLaunchStatus] = useState<string | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [chatPeer, setChatPeer] = useState<{
    id: string;
    label: string;
  } | null>(null);
  const [padConnected, setPadConnected] = useState(false);

  const refreshLibrary = useCallback(async () => {
    const list = (await window.retroConsole?.library?.list()) ?? [];
    setGames(list);
  }, []);

  useEffect(() => {
    void refreshLibrary();
  }, [refreshLibrary]);

  useEffect(() => {
    const api = window.retroConsole?.display;
    if (!api) return;
    void api.getFullscreen().then(setFullscreen);
    return api.onFullscreenChanged(setFullscreen);
  }, []);

  // Soft metadata sync: match local titles against read-only games_library.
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

  const navTargets: GamepadFocusTarget[] = NAV.map((n) => ({
    id: `nav-${n.id}`,
    element: document.getElementById(`nav-${n.id}`),
  }));

  const gamepad = useGamepadNavigation({
    targets: navTargets,
    enabled: !selected,
    columns: NAV.length,
    onConfirm: (t) => {
      const id = t.id.replace("nav-", "") as NavId;
      if (NAV.some((n) => n.id === id)) {
        setNav(id);
        setSelected(null);
        setHint(`Opened ${id}`);
      }
    },
    onBack: () => {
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
      if (result.game) {
        setGames((prev) =>
          prev.map((g) => (g.id === result.game!.id ? result.game! : g)),
        );
        setSelected(result.game);
      }

      const clients = getAppwrite();
      const profile = session.profile;
      if (clients && profile && result.ok) {
        try {
          await createGameSession(clients, {
            hostId: session.user.$id,
            title: game.title,
            gameId: game.remoteGameId,
          });
          await updateProfile(clients, profile.id, {
            status: "in_game",
            current_game_title: game.title,
            current_console: game.consoleSystem,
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
          // Session recording is best-effort when Appwrite is up.
        }
      }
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
  }

  const display =
    session.profile?.display_name ||
    session.profile?.username ||
    session.user.name ||
    session.user.email;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="console-topbar">
        <div className="flex items-center gap-3">
          <img
            src={MARK}
            alt=""
            width={36}
            height={36}
            className="h-9 w-9 object-contain"
          />
          <div>
            <p
              className="font-display text-lg font-bold leading-none tracking-wide"
              style={{ color: "#B84DFF" }}
            >
              Vexis
            </p>
            <p className="mt-1 font-mono text-[0.65rem] uppercase tracking-[0.2em] text-console-dim">
              {fullscreen ? "Fullscreen" : "Windowed"} ·{" "}
              {padConnected ? "Pad" : "No pad"}
            </p>
          </div>
        </div>

        <nav className="console-nav" aria-label="Console">
          {NAV.map((item) => (
            <button
              key={item.id}
              type="button"
              id={`nav-${item.id}`}
              className={`console-nav-item console-focusable ${nav === item.id && !selected ? "is-active" : ""} ${gamepad.targets[gamepad.activeIndex]?.id === `nav-${item.id}` ? "is-focused" : ""}`}
              onClick={() => {
                setNav(item.id);
                setSelected(null);
              }}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <button
          type="button"
          className="console-avatar"
          onClick={() => {
            setNav("account");
            setSelected(null);
          }}
          aria-label="Account"
        >
          {session.profile?.avatar_url ? (
            <img src={session.profile.avatar_url} alt="" />
          ) : (
            <span>{(display ?? "?").slice(0, 1).toUpperCase()}</span>
          )}
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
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
        ) : nav === "friends" ? (
          <FriendsScreen session={session} onOpenChat={openChat} />
        ) : nav === "chat" ? (
          <ChatScreen
            session={session}
            initialPeerId={chatPeer?.id}
            initialPeerLabel={chatPeer?.label}
          />
        ) : nav === "account" ? (
          <AccountScreen session={session} onSessionChange={onSessionChange} />
        ) : (
          <SettingsScreen
            fullscreen={fullscreen}
            onToggleFullscreen={() => {
              void window.retroConsole?.display?.toggleFullscreen();
            }}
          />
        )}
      </div>

      <footer className="console-footer">
        <p className="console-legal-stub m-0 max-w-xl">
          BYO ROMs only — never bundled. Emulator path in Settings.
        </p>
        <div className="flex shrink-0 items-center gap-3 font-mono text-xs uppercase tracking-[0.16em] text-console-muted">
          <HintBadge keys="F11" label="Fullscreen" />
          <HintBadge keys="Esc" label="Windowed" />
          <HintBadge keys="↑↓←→" label="Move" />
          <HintBadge keys="A" label="Select" />
          <HintBadge keys="B" label="Back" />
        </div>
        <p className="sr-only" aria-live="polite">
          {hint}
        </p>
      </footer>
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
