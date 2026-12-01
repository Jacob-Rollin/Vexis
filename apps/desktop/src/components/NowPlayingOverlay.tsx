type Props = {
  title: string;
  consoleSystem?: string | null;
  mode?: string | null;
  onStopPresence: () => void;
  onDismiss: () => void;
  onOpenGame?: () => void;
};

/**
 * In-session chrome after Play launches the emulator.
 * Not a true in-emulator HUD — Vexis stays in the background while RetroArch runs.
 */
export default function NowPlayingOverlay({
  title,
  consoleSystem,
  mode,
  onStopPresence,
  onDismiss,
  onOpenGame,
}: Props) {
  return (
    <div className="now-playing" role="status" aria-live="polite">
      <div className="now-playing-pulse" aria-hidden />
      <div className="now-playing-body">
        <p className="now-playing-label">Now playing</p>
        <button
          type="button"
          className="now-playing-title console-focusable"
          data-console-focus="now-playing-title"
          tabIndex={0}
          onClick={onOpenGame}
          disabled={!onOpenGame}
        >
          {title}
        </button>
        <p className="now-playing-meta">
          {consoleSystem || "Local"}
          {mode ? ` · ${mode}` : ""}
          {" · Presence: in game"}
        </p>
      </div>
      <div className="now-playing-actions">
        <button
          type="button"
          className="console-ghost-btn console-focusable"
          data-console-focus="now-playing-clear"
          tabIndex={0}
          onClick={onStopPresence}
        >
          Clear presence
        </button>
        <button
          type="button"
          className="console-ghost-btn console-focusable"
          data-console-focus="now-playing-dismiss"
          tabIndex={0}
          onClick={onDismiss}
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}
