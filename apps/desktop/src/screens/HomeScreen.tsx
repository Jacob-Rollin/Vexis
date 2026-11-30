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
  onPlayGame?: (game: LocalGame) => void;
  busy?: boolean;
};

export default function HomeScreen({
  games,
  onOpenGame,
  onAddFolder,
  onGoLibrary,
  onOpenSetup,
  onOpenEmulatorSettings,
  onPlayGame,
  busy,
}: Props) {
  const recent = [...games]
    .filter((g) => g.lastPlayedAt)
    .sort((a, b) => (b.lastPlayedAt ?? "").localeCompare(a.lastPlayedAt ?? ""))
    .slice(0, 8);
  const continueGame = recent[0] ?? games[0] ?? null;
  const recentRow = (recent.length > 0 ? recent : games).slice(0, 8);
  const featured = games
    .filter((g) => !recentRow.some((r) => r.id === g.id))
    .slice(0, 8);
  const featuredRow =
    featured.length > 0 ? featured : games.slice(0, 6);

  const heroBg = continueGame?.coverArtUrl ?? null;

  return (
    <div className="home-console animate-fade-up">
      <div
        className="home-console-bg"
        aria-hidden
        style={heroBg ? { backgroundImage: `url(${heroBg})` } : undefined}
      />
      <div className="home-console-scrim" aria-hidden />

      <div className="home-console-content">
        {games.length === 0 ? (
          <EmptyLibrary
            onAddFolder={onAddFolder}
            onOpenSetup={onOpenSetup}
            onOpenEmulatorSettings={onOpenEmulatorSettings}
            busy={busy}
          />
        ) : (
          <>
            {continueGame && (
              <section className="home-continue">
                <p className="home-continue-label">Continue</p>
                <h1 className="home-continue-title">{continueGame.title}</h1>
                <p className="home-continue-meta">
                  {continueGame.consoleSystem}
                  {continueGame.lastPlayedAt
                    ? ` · last played ${formatRelative(continueGame.lastPlayedAt)}`
                    : ""}
                </p>
                <div className="home-continue-actions">
                  <button
                    type="button"
                    className="console-cta home-resume"
                    data-console-focus="home-resume"
                    disabled={busy}
                    onClick={() =>
                      onPlayGame
                        ? onPlayGame(continueGame)
                        : onOpenGame(continueGame)
                    }
                  >
                    Resume
                  </button>
                  <button
                    type="button"
                    className="console-ghost-btn"
                    data-console-focus="home-open-detail"
                    onClick={() => onOpenGame(continueGame)}
                  >
                    Details
                  </button>
                </div>
              </section>
            )}

            <div className="home-rows">
              <Row label="Jump back in">
                {recentRow.map((game, i) => (
                  <GameTile
                    key={game.id}
                    game={game}
                    onOpen={onOpenGame}
                    meta={
                      game.lastPlayedAt
                        ? formatRelative(game.lastPlayedAt)
                        : game.consoleSystem
                    }
                    size="lg"
                    focusId={`home-recent-${game.id}`}
                    preferred={i === 0}
                  />
                ))}
                <button
                  type="button"
                  className="home-tile home-tile-action console-focusable"
                  data-console-focus="home-full-library"
                  onClick={onGoLibrary}
                >
                  <span className="home-tile-glyph" aria-hidden>
                    ▦
                  </span>
                  <span className="home-tile-title">Full library</span>
                </button>
              </Row>

              {featuredRow.length > 0 && (
                <Row label="Library" className="mt-6">
                  {featuredRow.map((game) => (
                    <GameTile
                      key={game.id}
                      game={game}
                      onOpen={onOpenGame}
                      meta={game.consoleSystem}
                      size="md"
                      focusId={`home-feat-${game.id}`}
                    />
                  ))}
                  <button
                    type="button"
                    className="home-tile home-tile-md home-tile-action console-focusable"
                    data-console-focus="home-add-roms"
                    onClick={onAddFolder}
                    disabled={busy}
                  >
                    <span className="home-tile-glyph" aria-hidden>
                      +
                    </span>
                    <span className="home-tile-title">Add ROMs</span>
                  </button>
                </Row>
              )}
            </div>
          </>
        )}
      </div>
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
    <div className="home-empty">
      <p className="home-continue-label">Get started</p>
      <h1 className="home-continue-title">No games yet</h1>
      <p className="home-continue-meta max-w-md">
        Vexis never ships ROMs. Run Setup to find RetroArch, then Add games
        (Settings → Library or Library → Add games) for files you own.
      </p>
      <div className="home-continue-actions">
        {onOpenSetup && (
          <button
            type="button"
            className="console-cta home-resume"
            data-console-focus="home-setup"
            onClick={onOpenSetup}
            disabled={busy}
          >
            Open setup
          </button>
        )}
        <button
          type="button"
          className="console-ghost-btn"
          data-console-focus="home-scan"
          onClick={onAddFolder}
          disabled={busy}
        >
          Add games
        </button>
        {onOpenEmulatorSettings && (
          <button
            type="button"
            className="console-ghost-btn"
            data-console-focus="home-emu"
            onClick={onOpenEmulatorSettings}
          >
            Emulator path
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
    <section className={`home-row ${className}`}>
      <h2 className="home-row-label">{label}</h2>
      <div className="home-row-track" data-console-scroll-row>
        {children}
      </div>
    </section>
  );
}

function GameTile({
  game,
  onOpen,
  meta,
  size,
  focusId,
  preferred,
}: {
  game: LocalGame;
  onOpen: (g: LocalGame) => void;
  meta: string;
  size: "lg" | "md";
  focusId: string;
  preferred?: boolean;
}) {
  return (
    <button
      type="button"
      className={`home-tile home-tile-${size} console-focusable ${preferred ? "is-preferred" : ""}`}
      data-console-focus={focusId}
      onClick={() => onOpen(game)}
    >
      <span className="home-tile-art" aria-hidden>
        {game.coverArtUrl ? <img src={game.coverArtUrl} alt="" /> : null}
        {!game.coverArtUrl && (
          <span className="home-tile-fallback">{game.extension}</span>
        )}
      </span>
      <span className="home-tile-caption">
        <span className="home-tile-title">{game.title}</span>
        <span className="home-tile-meta">{meta}</span>
      </span>
    </button>
  );
}
