import { useEffect, useRef } from "react";
import { setUiSfxMuted } from "@retro-gaming/shared";

type Props = {
  open: boolean;
  gameTitle?: string | null;
  canCloseGame?: boolean;
  uiMuted: boolean;
  onUiMutedChange: (muted: boolean) => void;
  onClose: () => void;
  onCloseGame: () => void;
  onSwitchProfile: () => void;
  onQuitApp: () => void;
};

/**
 * BPM-style centered System / Power menu.
 * Close game (when playing), UI mute, Switch profile, Quit app, Cancel.
 * Invite friends lives under Friends & Chat — not here.
 */
export default function SystemPowerMenu({
  open,
  gameTitle = null,
  canCloseGame = false,
  uiMuted,
  onUiMutedChange,
  onClose,
  onCloseGame,
  onSwitchProfile,
  onQuitApp,
}: Props) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const id = window.requestAnimationFrame(() => {
      panelRef.current
        ?.querySelector<HTMLElement>("[data-console-focus]")
        ?.focus();
    });
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => {
      window.cancelAnimationFrame(id);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="system-power-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="System"
      data-system-power="true"
    >
      <button
        type="button"
        className="system-power-backdrop"
        aria-label="Cancel"
        onClick={onClose}
      />
      <div className="system-power-panel" ref={panelRef}>
        <h2 className="system-power-title">System</h2>
        <nav className="system-power-list" aria-label="System actions">
          {canCloseGame ? (
            <button
              type="button"
              className="system-power-item"
              data-console-focus="system-close-game"
              onClick={onCloseGame}
            >
              <span className="system-power-item-label">Close game</span>
              {gameTitle ? (
                <span className="system-power-item-meta">{gameTitle}</span>
              ) : null}
            </button>
          ) : null}

          <button
            type="button"
            className="system-power-item"
            data-console-focus="system-mute"
            onClick={() => {
              const next = !uiMuted;
              setUiSfxMuted(next);
              onUiMutedChange(next);
            }}
          >
            <span className="system-power-item-label">
              {uiMuted ? "Unmute UI sounds" : "Mute UI sounds"}
            </span>
            <span className="system-power-item-meta">
              {uiMuted ? "Sounds are muted" : "SFX + ambient pad"}
            </span>
          </button>

          <div className="system-power-rule" aria-hidden />

          <button
            type="button"
            className="system-power-item"
            data-console-focus="system-switch-profile"
            onClick={onSwitchProfile}
          >
            <span className="system-power-item-label">Switch profile</span>
            <span className="system-power-item-meta">
              Who&apos;s playing — keep this session warm
            </span>
          </button>

          <button
            type="button"
            className="system-power-item is-danger"
            data-console-focus="system-quit"
            onClick={onQuitApp}
          >
            <span className="system-power-item-label">Quit app</span>
            <span className="system-power-item-meta">Close Vexis</span>
          </button>

          <div className="system-power-rule" aria-hidden />

          <button
            type="button"
            className="system-power-item"
            data-console-focus="system-cancel"
            onClick={onClose}
          >
            <span className="system-power-item-label">Cancel</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
