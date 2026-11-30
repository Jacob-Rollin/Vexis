import { formatBytes, formatRelative } from "../lib/format";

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

type Props = {
  game: LocalGame;
  onBack: () => void;
  onPlay: () => void;
  onRemove: () => void;
  busy?: boolean;
  status?: string | null;
};

export default function GameDetailScreen({
  game,
  onBack,
  onPlay,
  onRemove,
  busy,
  status,
}: Props) {
  return (
    <div className="game-hero animate-fade-up">
      <div
        className="game-hero-bg"
        aria-hidden
        style={
          game.coverArtUrl
            ? { backgroundImage: `url(${game.coverArtUrl})` }
            : undefined
        }
      />
      <div className="game-hero-scrim" aria-hidden />

      <div className="game-hero-content">
        <button
          type="button"
          className="console-ghost-btn mb-6"
          data-console-focus="detail-back"
          onClick={onBack}
        >
          ← Back
        </button>

        <div className="game-detail">
          <div className="game-detail-art" aria-hidden>
            {game.coverArtUrl ? (
              <img src={game.coverArtUrl} alt="" />
            ) : (
              <div className="game-detail-placeholder">
                <span>{game.extension.toUpperCase()}</span>
                <span>{game.consoleSystem}</span>
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <p className="font-mono text-xs uppercase tracking-[0.22em] text-console-muted">
              {game.consoleSystem}
            </p>
            <h1 className="mt-2 font-display text-4xl font-semibold leading-tight md:text-5xl">
              {game.title}
            </h1>
            <p className="mt-3 max-w-xl text-sm text-console-muted">
              Last played {formatRelative(game.lastPlayedAt)} ·{" "}
              {formatBytes(game.fileSize)} · Added{" "}
              {formatRelative(game.addedAt)}
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <button
                type="button"
                className="console-cta text-lg !px-8 !py-3"
                data-console-focus="detail-play"
                onClick={onPlay}
                disabled={busy}
              >
                Play
              </button>
              <button
                type="button"
                className="console-ghost-btn"
                data-console-focus="detail-remove"
                onClick={onRemove}
                disabled={busy}
              >
                Remove from library
              </button>
            </div>

            {status && (
              <p className="mt-4 text-sm text-console-muted" role="status">
                {status}
              </p>
            )}

            <p className="mt-6 break-all font-mono text-[0.65rem] text-console-dim">
              {game.filePath}
            </p>

            <p className="console-legal-stub mt-8">
              BYO files only — Vexis does not bundle, download, or host ROMs,
              ISOs, or BIOS. Launch uses your emulator path or the OS file
              association.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
