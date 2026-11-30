import type { ReactNode } from "react";
import { formatRelative } from "../lib/format";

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
  games: LocalGame[];
  onOpenGame: (game: LocalGame) => void;
  onAddFolder: () => void;
  onGoLibrary: () => void;
  onOpenSetup?: () => void;
  onOpenEmulatorSettings?: () => void;
  busy?: boolean;
};

export default function HomeScreen({
  games,
  onOpenGame,
  onAddFolder,
  onGoLibrary,
  onOpenSetup,
  onOpenEmulatorSettings,
  busy,
}: Props) {
  const recent = [...games]
    .filter((g) => g.lastPlayedAt)
    .sort((a, b) => (b.lastPlayedAt ?? "").localeCompare(a.lastPlayedAt ?? ""))
    .slice(0, 8);
  const libraryPreview = games.slice(0, 12);

  return (
    <div className="screen-pad animate-fade-up">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.22em] text-console-muted">
            Home
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight">
            Jump back in
          </h1>
          <p className="mt-2 max-w-xl text-sm text-console-muted">
            Bring-your-own ROMs. Scan a folder, pick a title, launch with your
            emulator.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="console-cta"
            onClick={onAddFolder}
            disabled={busy}
          >
            Add ROM folder
          </button>
          {onOpenEmulatorSettings && (
            <button
              type="button"
              className="console-ghost-btn"
              onClick={onOpenEmulatorSettings}
            >
              Emulator settings
            </button>
          )}
          <button type="button" className="console-ghost-btn" onClick={onGoLibrary}>
            Full library
          </button>
        </div>
      </div>

      {games.length === 0 ? (
        <EmptyLibrary
          onAddFolder={onAddFolder}
          onOpenSetup={onOpenSetup}
          onOpenEmulatorSettings={onOpenEmulatorSettings}
          busy={busy}
        />
      ) : (
        <>
          {recent.length > 0 && (
            <Row label="Continue">
              {recent.map((game) => (
                <GameTile key={game.id} game={game} onOpen={onOpenGame} meta={formatRelative(game.lastPlayedAt)} />
              ))}
            </Row>
          )}
          <Row label="Library" className={recent.length > 0 ? "mt-10" : undefined}>
            {libraryPreview.map((game) => (
              <GameTile key={game.id} game={game} onOpen={onOpenGame} meta={game.consoleSystem} />
            ))}
          </Row>
        </>
      )}
    </div>
  );
}

function EmptyLibrary({
  onAddFolder,
  onOpenSetup,
  onOpenEmulatorSettings,
  busy,
}: {
  onAddFolder: () => void;
  onOpenSetup?: () => void;
  onOpenEmulatorSettings?: () => void;
  busy?: boolean;
}) {
  return (
    <div className="console-empty">
      <p className="font-display text-xl text-console-text">No games yet</p>
      <p className="mt-2 max-w-md text-sm text-console-muted">
        Vexis never ships ROMs. Run Setup to find RetroArch and scan a folder of
        files you own — or jump straight to Browse in Settings.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        {onOpenSetup && (
          <button
            type="button"
            className="console-cta"
            onClick={onOpenSetup}
            disabled={busy}
          >
            Open setup wizard
          </button>
        )}
        <button
          type="button"
          className="console-ghost-btn"
          onClick={onAddFolder}
          disabled={busy}
        >
          Scan ROM folder
        </button>
        {onOpenEmulatorSettings && (
          <button
            type="button"
            className="console-ghost-btn"
            onClick={onOpenEmulatorSettings}
          >
            Set emulator path
          </button>
        )}
      </div>
    </div>
  );
}

function Row({
  label,
  children,
  className = "",
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={className}>
      <h2 className="mb-4 font-mono text-xs uppercase tracking-[0.28em] text-console-muted">
        {label}
      </h2>
      <div className="flex gap-4 overflow-x-auto pb-2">{children}</div>
    </section>
  );
}

function GameTile({
  game,
  onOpen,
  meta,
}: {
  game: LocalGame;
  onOpen: (g: LocalGame) => void;
  meta: string;
}) {
  return (
    <button
      type="button"
      className="console-tile console-focusable"
      onClick={() => onOpen(game)}
    >
      <span className="console-tile-art" aria-hidden>
        {game.coverArtUrl ? <img src={game.coverArtUrl} alt="" /> : null}
      </span>
      <span className="console-tile-title">{game.title}</span>
      <span className="console-tile-meta">{meta}</span>
    </button>
  );
}
