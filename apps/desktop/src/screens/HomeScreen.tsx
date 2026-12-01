import { useEffect, useState, type ReactNode } from "react";
import { isNetplayAllowlistedSystem } from "@retro-gaming/shared";
import { formatRelative } from "../lib/format";
import {
  dedupeBinWhenCueExists,
  displayConsoleSystem,
  gameDisplayTitle,
} from "../lib/libraryDisplay";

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
  bannerArtUrl?: string | null;
};

type Props = {
  games: LocalGame[];
  onOpenGame: (game: LocalGame) => void;
  onAddFolder: () => void;
  onGoLibrary: () => void;
  onOpenSetup?: () => void;
  onOpenEmulatorSettings?: () => void;
  onPlayGame?: (game: LocalGame) => void;
  onHostCoOp?: (game: LocalGame) => void;
  medalsUnlocked?: number;
  medalsTotal?: number;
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
  onHostCoOp,
  medalsUnlocked = 0,
  medalsTotal = 0,
  busy,
}: Props) {
  const visible = dedupeBinWhenCueExists(games);
  const recent = [...visible]
    .filter((g) => g.lastPlayedAt)
    .sort((a, b) => (b.lastPlayedAt ?? "").localeCompare(a.lastPlayedAt ?? ""))
    .slice(0, 8);
  const continueGame = recent[0] ?? visible[0] ?? null;
  const recentRow = (recent.length > 0 ? recent : visible).slice(0, 8);
  const featured = visible
    .filter((g) => !recentRow.some((r) => r.id === g.id))
    .slice(0, 8);
  const featuredRow =
    featured.length > 0 ? featured : visible.slice(0, 6);

  const heroArt =
    continueGame?.bannerArtUrl || continueGame?.coverArtUrl || null;
  const [bgA, setBgA] = useState<string | null>(heroArt);
  const [bgB, setBgB] = useState<string | null>(null);
  const [showA, setShowA] = useState(true);

  useEffect(() => {
    if (!heroArt) {
      setBgA(null);
      setBgB(null);
      return;
    }
    if (showA) {
      if (bgA === heroArt) return;
      setBgB(heroArt);
      setShowA(false);
    } else {
      if (bgB === heroArt) return;
      setBgA(heroArt);
      setShowA(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- crossfade only on art URL
  }, [heroArt]);

  const playtimeLabel = continueGame?.lastPlayedAt
    ? formatRelative(continueGame.lastPlayedAt)
    : "Not played";
  const medalLabel =
    medalsTotal > 0
      ? `${medalsUnlocked}/${medalsTotal} Medals`
      : medalsUnlocked > 0
        ? `${medalsUnlocked} Medals`
        : "Medals";

  return (
    <div className="home-console animate-fade-up">
      <div className="home-console-bg" aria-hidden>
        <div
          className={`home-console-art ${showA ? "is-active" : ""}`}
          style={bgA ? { backgroundImage: `url(${bgA})` } : undefined}
        />
        <div
          className={`home-console-art ${!showA ? "is-active" : ""}`}
          style={bgB ? { backgroundImage: `url(${bgB})` } : undefined}
        />
      </div>
      <div className="home-console-scrim" aria-hidden />

      <div className="home-console-content">
        {visible.length === 0 ? (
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
                <h1 className="home-continue-title">
                  {gameDisplayTitle(continueGame.title)}
                </h1>
                <p className="home-continue-meta">
                  {displayConsoleSystem(continueGame)}
                  {continueGame.lastPlayedAt
                    ? ` · last played ${formatRelative(continueGame.lastPlayedAt)}`
                    : ""}
                </p>
                <div className="home-continue-pills" aria-label="Progress">
                  <span className="home-pill" title="Last played">
                    <span className="home-pill-label">Play</span>
                    {playtimeLabel}
                  </span>
                  <span className="home-pill home-pill-medal" title="Medal progress">
                    <span className="home-pill-label">Medal</span>
                    {medalLabel}
                  </span>
                </div>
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
                  {onHostCoOp &&
                  isNetplayAllowlistedSystem(continueGame.consoleSystem) ? (
                    <button
                      type="button"
                      className="console-ghost-btn"
                      data-console-focus="home-host-coop"
                      disabled={busy}
                      onClick={() => onHostCoOp(continueGame)}
                      title="Launch with RetroArch netplay host so friends can join"
                    >
                      Host Co-Op
                    </button>
                  ) : null}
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
                        : displayConsoleSystem(game)
                    }
                    size="lg"
                    focusId={`home-recent-${game.id}`}
                    preferred={i === 0}
                  />
                ))}
                <button
                  type="button"
                  className="home-tile home-tile-lg home-tile-action console-focusable"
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
                      meta={displayConsoleSystem(game)}
                      size="lg"
                      focusId={`home-feat-${game.id}`}
                    />
                  ))}
                  <button
                    type="button"
                    className="home-tile home-tile-lg home-tile-action console-focusable"
                    data-console-focus="home-add-roms"
                    onClick={onAddFolder}
                    disabled={busy}
                  >
                    <span className="home-tile-glyph" aria-hidden>
                      +
                    </span>
                    <span className="home-tile-title">Add Games</span>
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
  const cover = game.coverArtUrl;
  return (
    <button
      type="button"
      className={`home-tile home-tile-${size} console-focusable ${preferred ? "is-preferred" : ""}`}
      data-console-focus={focusId}
      onClick={() => onOpen(game)}
    >
      <span className="home-tile-art" aria-hidden>
        {cover ? (
          <>
            <span
              className="home-tile-art-blur"
              style={{ backgroundImage: `url(${cover})` }}
            />
            <img src={cover} alt="" />
          </>
        ) : (
          <span className="home-tile-fallback">{game.extension}</span>
        )}
      </span>
      <span className="home-tile-caption">
        <span className="home-tile-title">
          {gameDisplayTitle(game.title)}
        </span>
        <span className="home-tile-meta">{meta}</span>
      </span>
    </button>
  );
}
