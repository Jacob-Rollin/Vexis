import type { AuthSession } from "@retro-gaming/shared";
import FriendsRail from "./FriendsRail";

type Props = {
  open: boolean;
  session: AuthSession;
  /** Title of the active / last game when a session is in play. */
  gameTitle?: string | null;
  /** True while RetroArch (or emulator) process is still alive. */
  emulatorRunning?: boolean;
  /** Presence / now-playing row is set (may outlive the process briefly). */
  hasNowPlaying?: boolean;
  hotkeyHint?: string;
  onClose: () => void;
  onCloseGame: () => void;
  onInviteFriends: () => void;
  onLogOut: () => void;
  onQuitApp: () => void;
  onOpenChat: (peerUserId: string, label: string) => void;
  onFriendsCount?: (count: number) => void;
  onMedalUnlock?: (medalId: string) => void;
  /** When true, show the friends list body under the Guide actions. */
  showFriends?: boolean;
};

/**
 * Console Guide menu — Xbox/PS home-button style.
 * Pad: Guide / PS / Y (fallback). Keyboard while in-game: Ctrl+Shift+G.
 */
export default function GuideOverlay({
  open,
  session,
  gameTitle = null,
  emulatorRunning = false,
  hasNowPlaying = false,
  hotkeyHint = "Ctrl+Shift+G · Hold Select+Start in-game",
  onClose,
  onCloseGame,
  onInviteFriends,
  onLogOut,
  onQuitApp,
  onOpenChat,
  onFriendsCount,
  onMedalUnlock,
  showFriends = false,
}: Props) {
  if (!open) return null;

  const canCloseGame = emulatorRunning || hasNowPlaying;

  return (
    <div
      className="friends-overlay guide-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Guide"
    >
      <button
        type="button"
        className="friends-overlay-backdrop"
        aria-label="Close guide"
        onClick={onClose}
      />
      <div className="friends-overlay-panel guide-overlay-panel">
        <div className="friends-overlay-top">
          <div>
            <p className="friends-overlay-kicker">Guide</p>
            <h2>{showFriends ? "Friends" : "Console"}</h2>
            {gameTitle ? (
              <p className="guide-overlay-game">{gameTitle}</p>
            ) : null}
          </div>
          <button
            type="button"
            className="settings-close"
            data-console-focus="guide-close"
            aria-label="Close"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <nav className="guide-overlay-actions" aria-label="Guide actions">
          {canCloseGame ? (
            <button
              type="button"
              className="guide-action"
              data-console-focus="guide-close-game"
              onClick={onCloseGame}
            >
              <span className="guide-action-label">Close game</span>
              <span className="guide-action-meta">
                {emulatorRunning ? "Quit emulator · return to Vexis" : "Clear presence"}
              </span>
            </button>
          ) : null}

          <button
            type="button"
            className="guide-action"
            data-console-focus="guide-invite"
            onClick={onInviteFriends}
          >
            <span className="guide-action-label">Invite friends</span>
            <span className="guide-action-meta">
              {showFriends ? "Friends list below" : "Open friends"}
            </span>
          </button>

          <button
            type="button"
            className="guide-action"
            data-console-focus="guide-logout"
            onClick={onLogOut}
          >
            <span className="guide-action-label">Log out</span>
            <span className="guide-action-meta">Return to profile picker</span>
          </button>

          <button
            type="button"
            className="guide-action guide-action-danger"
            data-console-focus="guide-quit"
            onClick={onQuitApp}
          >
            <span className="guide-action-label">Quit app</span>
            <span className="guide-action-meta">Close Vexis</span>
          </button>
        </nav>

        <p className="guide-overlay-hint">{hotkeyHint}</p>

        {showFriends ? (
          <FriendsRail
            session={session}
            onOpenChat={onOpenChat}
            onFriendsCount={onFriendsCount}
            onMedalUnlock={onMedalUnlock}
            overlay
          />
        ) : null}
      </div>
    </div>
  );
}
