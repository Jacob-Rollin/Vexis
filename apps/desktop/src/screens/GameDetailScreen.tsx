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
    <div className="screen-pad animate-fade-up">
      <button type="button" className="console-ghost-btn mb-6" onClick={onBack}>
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
          <p className="font-mono text-xs uppercase tracking-[0.28em] text-console-muted">
            {game.consoleSystem}
          </p>
          <h1 className="mt-2 font-display text-4xl font-semibold leading-tight">
            {game.title}
          </h1>
          <p className="mt-3 break-all font-mono text-xs text-console-dim">
            {game.filePath}
          </p>

          <dl className="mt-6 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
            <Meta label="Size" value={formatBytes(game.fileSize)} />
            <Meta label="Added" value={formatRelative(game.addedAt)} />
            <Meta label="Last played" value={formatRelative(game.lastPlayedAt)} />
          </dl>

          <div className="mt-8 flex flex-wrap gap-3">
            <button
              type="button"
              className="console-cta text-lg"
              onClick={onPlay}
              disabled={busy}
            >
              Play
            </button>
            <button
              type="button"
              className="console-ghost-btn"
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

          <p className="console-legal-stub mt-8">
            BYO files only — Vexis does not bundle, download, or host ROMs, ISOs,
            or BIOS. Launch uses your emulator path or the OS file association.
          </p>
        </div>
      </div>
    </div>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-white/5 bg-console-elevated/60 px-3 py-2">
      <dt className="font-mono text-[0.65rem] uppercase tracking-[0.16em] text-console-dim">
        {label}
      </dt>
      <dd className="mt-1 text-console-text">{value}</dd>
    </div>
  );
}
