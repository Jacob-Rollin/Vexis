import { useEffect, useState, type ReactNode } from "react";
import {
  DEFAULT_GAME_METADATA_WORKER_ORIGIN,
  raProgressUrl,
  type RaProgressResponse,
} from "@retro-gaming/shared";
import { formatRelative } from "../lib/format";
import {
  dedupeBinWhenCueExists,
  displayConsoleSystem,
  gameDisplayTitle,
} from "../lib/libraryDisplay";
import OnThisDayPill from "../components/OnThisDayPill";
import WeeklyBountiesStrip from "../components/WeeklyBountiesStrip";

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
  bannerRemoteUrl?: string | null;
  raGameId?: number | null;
};

type Props = {
  games: LocalGame[];
  onOpenGame: (game: LocalGame) => void;
  onAddFolder: () => void;
  onGoLibrary: () => void;
  /** Jump to Store (Phase 1 free homebrew). */
  onGoStore?: () => void;
  onOpenSetup?: () => void;
  onOpenEmulatorSettings?: () => void;
  onPlayGame?: (game: LocalGame) => void;
  /** Linked RetroAchievements username — enables game-specific hero progress. */
  raUsername?: string | null;
  busy?: boolean;
  /** Auth user id for weekly bounty local progress. */
  userId?: string | null;
  /** Toast-only celebrate after bounty claim (FIFO MedalToast). */
  onCelebrateMedal?: (medalId: string) => void;
};

/** Prefer RA Named_Titles / banner URLs; cover is last-resort wash. */
function heroArtFor(game: LocalGame | null): string | null {
  if (!game) return null;
  return (
    game.bannerArtUrl ||
    game.bannerRemoteUrl ||
    game.coverArtUrl ||
    null
  );
}

export default function HomeScreen({
  games,
  onOpenGame,
  onAddFolder,
  onGoLibrary,
  onGoStore,
  onOpenSetup,
  onOpenEmulatorSettings,
  onPlayGame,
  raUsername = null,
  busy,
  userId = null,
  onCelebrateMedal,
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

  /** Focused Jump Back In / Library tile drives cinematic hero (not only last-played). */
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const highlighted =
    visible.find((g) => g.id === focusedId) ?? continueGame;

  const heroArt = heroArtFor(highlighted);
  const [bgA, setBgA] = useState<string | null>(heroArt);
  const [bgB, setBgB] = useState<string | null>(null);
  const [showA, setShowA] = useState(true);
  const [raProgress, setRaProgress] = useState<RaProgressResponse | null>(null);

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

  // Game-specific RA progress for focused/continue hero — never OS medal totals.
  useEffect(() => {
    const user = (raUsername || "").trim();
    const raId = highlighted?.raGameId;
    if (!user || raId == null || raId <= 0) {
      setRaProgress(null);
      return;
    }
    let cancelled = false;
    const url = raProgressUrl(DEFAULT_GAME_METADATA_WORKER_ORIGIN, {
      username: user,
      raGameId: raId,
    });
    void (async () => {
      try {
        const res = await fetch(url, { headers: { Accept: "application/json" } });
        if (!res.ok) {
          if (!cancelled) setRaProgress(null);
          return;
        }
        const data = (await res.json()) as RaProgressResponse;
        if (!cancelled) setRaProgress(data);
      } catch {
        if (!cancelled) setRaProgress(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [raUsername, highlighted?.id, highlighted?.raGameId]);

  const playtimeLabel = highlighted?.lastPlayedAt
    ? formatRelative(highlighted.lastPlayedAt)
    : "Not played";
  const consoleLabel = highlighted
    ? displayConsoleSystem(highlighted)
    : "";
  const gameProgressLabel =
    raProgress && raProgress.numAchievements > 0
      ? `${raProgress.numAwarded}/${raProgress.numAchievements} Medals`
      : null;
  const continueMeta = gameProgressLabel
    ? `${consoleLabel} · ${playtimeLabel} · ${gameProgressLabel}`
    : `${consoleLabel} · ${playtimeLabel}`;
  const heroLabel =
    highlighted && continueGame && highlighted.id === continueGame.id
      ? "Continue"
      : "Selected";
  const playLabel =
    highlighted?.lastPlayedAt ? "Resume" : "Play";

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
        <OnThisDayPill />
        {visible.length === 0 ? (
          <EmptyLibrary
            onAddFolder={onAddFolder}
            onGoStore={onGoStore}
            onOpenSetup={onOpenSetup}
            onOpenEmulatorSettings={onOpenEmulatorSettings}
            busy={busy}
          />
        ) : (
          <>
            {highlighted && (
              <section className="home-continue home-continue--glass">
                <p className="home-continue-label">{heroLabel}</p>
                <h1 className="home-continue-title">
                  {gameDisplayTitle(highlighted.title)}
                </h1>
                <p className="home-continue-meta">{continueMeta}</p>
                <div className="home-continue-actions">
                  <button
                    type="button"
                    className="console-cta home-resume"
                    data-console-focus="home-resume"
                    disabled={busy}
                    onClick={() =>
                      onPlayGame
                        ? onPlayGame(highlighted)
                        : onOpenGame(highlighted)
                    }
                  >
                    {playLabel}
                  </button>
                  <button
                    type="button"
                    className="console-ghost-btn"
                    data-console-focus="home-open-detail"
                    onClick={() => onOpenGame(highlighted)}
                  >
                    Details
                  </button>
                </div>
              </section>
            )}

            {userId ? (
              <WeeklyBountiesStrip
                userId={userId}
                onCelebrateMedal={onCelebrateMedal}
              />
            ) : null}

            <div className="home-rows">
              <Row label="Jump Back In">
                {recentRow.map((game, i) => (
                  <GameTile
                    key={game.id}
                    game={game}
                    onOpen={onOpenGame}
                    onHighlight={setFocusedId}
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
                      onHighlight={setFocusedId}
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
  onGoStore,
  onOpenSetup,
  onOpenEmulatorSettings,
  busy,
}: {
  onAddFolder: () => void;
  onGoStore?: () => void;
  onOpenSetup?: () => void;
  onOpenEmulatorSettings?: () => void;
  busy?: boolean;
}) {
  return (
    <div className="home-empty">
      <p className="home-continue-label">Get started</p>
      <h1 className="home-continue-title">No games yet</h1>
      <p className="home-continue-meta max-w-md">
        Browse free legal homebrew in Store, or Add games for files you own.
        Vexis never ships copyrighted commercial ROMs.
      </p>
      <div className="home-continue-actions">
        {onGoStore ? (
          <button
            type="button"
            className="console-cta home-resume"
            data-console-focus="home-browse-store"
            onClick={onGoStore}
            disabled={busy}
          >
            Browse Free Starter Games
          </button>
        ) : null}
        {onOpenSetup && (
          <button
            type="button"
            className="console-ghost-btn"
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
  onHighlight,
  meta,
  size,
  focusId,
  preferred,
}: {
  game: LocalGame;
  onOpen: (g: LocalGame) => void;
  onHighlight: (id: string) => void;
  meta: string;
  size: "lg" | "md";
  focusId: string;
  preferred?: boolean;
}) {
  const cover = game.coverArtUrl;
  const [coverBroken, setCoverBroken] = useState(false);
  const showCover = Boolean(cover) && !coverBroken;
  return (
    <button
      type="button"
      className={`home-tile home-tile-${size} console-focusable ${preferred ? "is-preferred" : ""}`}
      data-console-focus={focusId}
      onFocus={() => onHighlight(game.id)}
      onMouseEnter={() => onHighlight(game.id)}
      onClick={() => onOpen(game)}
    >
      <span className="home-tile-art" aria-hidden>
        {showCover ? (
          <>
            <span
              className="home-tile-art-blur"
              style={{ backgroundImage: `url(${cover})` }}
            />
            <img
              src={cover!}
              alt=""
              onError={() => setCoverBroken(true)}
            />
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
