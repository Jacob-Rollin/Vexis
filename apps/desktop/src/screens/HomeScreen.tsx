import { memo, useEffect, useRef, useState, type ReactNode } from "react";
import {
  DEFAULT_GAME_METADATA_WORKER_ORIGIN,
  fetchRaProgressCached,
  isNetplayAllowlistedSystem,
  isSteamGridDbHeroUrl,
  isTitleScreenAssetUrl,
  type RaProgressResponse,
} from "@retro-gaming/shared";
import { formatRelative } from "../lib/format";
import {
  collapseLibraryMultiFileSets,
  displayConsoleSystem,
  gameDisplayTitle,
} from "../lib/libraryDisplay";
import CoverArtImage from "../components/CoverArtImage";
import { displayCoverUrl, displayLocalBannerUrl } from "../lib/gameCover";
import {
  forgetGameBanner,
  writeGameStaticCache,
} from "../lib/gameStaticCache";
import { localCoverForWash } from "../lib/microCoverWash";
import { useMicroCoverWash } from "../lib/useMicroCoverWash";
import { usePaintedLocalBanner } from "../lib/usePaintedLocalBanner";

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
  coverRemoteUrl?: string | null;
  customCoverOverride?: boolean;
  bannerArtUrl?: string | null;
  bannerRemoteUrl?: string | null;
  contentSha1?: string | null;
  contentCrc32?: string | null;
  contentMd5?: string | null;
  raGameId?: number | null;
  metadataSource?: string | null;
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
  /** Launch highlighted game as RetroArch netplay host (allowlisted systems). */
  onHostCoOp?: (game: LocalGame) => void;
  /** Linked RetroAchievements username — enables game-specific hero progress. */
  raUsername?: string | null;
  busy?: boolean;
  /**
   * Keep-alive: when Home pane is hidden, skip wash/heal so large shelves
   * do not decode/scrape off-tab.
   */
  paneActive?: boolean;
};

export default function HomeScreen({
  games,
  onOpenGame,
  onAddFolder,
  onGoLibrary,
  onGoStore,
  onOpenSetup,
  onOpenEmulatorSettings,
  onPlayGame,
  onHostCoOp,
  raUsername = null,
  busy,
  paneActive = true,
}: Props) {
  const visible = collapseLibraryMultiFileSets(games);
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

  /** Focused Jump Back In / Library tile drives hero copy (not only last-played). */
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const highlighted =
    visible.find((g) => g.id === focusedId) ?? continueGame;
  const [raProgress, setRaProgress] = useState<RaProgressResponse | null>(null);

  // Local disk banner only — never https/Worker; single layer (no A/B dual-decode).
  // Soft-reject tiny Named_Titles (KI 256×224) → SGDB replace or cover melt,
  // never object-fit:cover pixelation (RGU-469 / RGU-470).
  const localBanner =
    paneActive && highlighted ? displayLocalBannerUrl(highlighted) : null;
  const paintedBanner = usePaintedLocalBanner(localBanner);
  const coverWashSrc =
    paneActive && paintedBanner.settled && !paintedBanner.url
      ? localCoverForWash(highlighted ?? {})
      : null;
  const coverWash = useMicroCoverWash(coverWashSrc);
  const bannerHealKey = useRef<string | null>(null);

  // Heal on every highlight: stale `*-art://banner/<id>` (missing PNG) used to
  // skip this effect because localBanner was truthy → --photo painted black.
  // Soft-reject: force-replace from SGDB remote once; otherwise queue scrape
  // when remote is still a Named_Titles / missing (Worker already has KI hero).
  useEffect(() => {
    if (!paneActive) return;
    if (!highlighted?.id) return;
    if (!paintedBanner.settled) return;
    if (paintedBanner.url) return;

    const remote = (highlighted.bannerRemoteUrl || "").trim();
    const healKey = `${highlighted.id}|${remote}|${paintedBanner.softRejected ? "soft" : "miss"}`;

    // Soft-reject OR miss (rematch nulled local): heal SGDB disk / scrape.
    // Miss path used to only ensureLocalBanner — Named_Titles/empty remotes
    // never queued scrape after Refresh cleared bannerArtUrl (RGU-472).
    if (paintedBanner.softRejected) {
      forgetGameBanner(highlighted.id);
    }

    if (isSteamGridDbHeroUrl(remote)) {
      if (bannerHealKey.current === healKey) return;
      bannerHealKey.current = healKey;
      void window.retroConsole?.library
        ?.ensureLocalBanner?.(highlighted.id, { replace: true })
        .catch(() => null);
      return;
    }

    if (
      !remote ||
      isTitleScreenAssetUrl(remote) ||
      /Named_Titles/i.test(remote)
    ) {
      if (bannerHealKey.current === healKey) return;
      bannerHealKey.current = healKey;
      void window.retroConsole?.library
        ?.queueScrape?.({
          id: highlighted.id,
          filePath: highlighted.filePath,
          contentSha1: highlighted.contentSha1,
          contentCrc32: highlighted.contentCrc32,
          contentMd5: highlighted.contentMd5,
          consoleSystem: highlighted.consoleSystem,
          title: highlighted.title,
        })
        .catch(() => null);
      return;
    }

    void window.retroConsole?.library
      ?.ensureLocalBanner?.(highlighted.id)
      .catch(() => null);
  }, [
    paneActive,
    highlighted?.id,
    localBanner,
    paintedBanner.settled,
    paintedBanner.url,
    paintedBanner.softRejected,
    highlighted?.bannerArtUrl,
    highlighted?.bannerRemoteUrl,
    highlighted?.filePath,
    highlighted?.contentSha1,
    highlighted?.contentCrc32,
    highlighted?.contentMd5,
    highlighted?.consoleSystem,
    highlighted?.title,
  ]);

  // Durable static snapshot for reopen/scroll — covers + local banner, not RA unlocks.
  // Only persist worthy painted banners (never soft-rejected Named_Titles).
  useEffect(() => {
    if (!paneActive || !highlighted) return;
    writeGameStaticCache({
      gameId: highlighted.id,
      title: highlighted.title,
      coverUrl: displayCoverUrl(highlighted),
      bannerUrl: paintedBanner.url || null,
      raGameId: highlighted.raGameId,
    });
  }, [paneActive, highlighted, paintedBanner.url]);

  // Game-specific RA unlock progress — short client TTL; static metadata is durable.
  useEffect(() => {
    const user = (raUsername || "").trim();
    const raId = highlighted?.raGameId;
    if (!user || raId == null || raId <= 0) {
      setRaProgress(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const data = await fetchRaProgressCached(
          DEFAULT_GAME_METADATA_WORKER_ORIGIN,
          { username: user, raGameId: raId },
        );
        // Soft-fail returns last-good; only clear when nothing usable.
        if (!cancelled) setRaProgress(data);
      } catch {
        // Keep prior paint on flaky RA/Worker.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [raUsername, highlighted?.id, highlighted?.raGameId]);

  const raLinked = Boolean((raUsername || "").trim());
  const totalMedals = raProgress?.numAwarded ?? 0;
  const showMedalPill =
    raLinked && totalMedals > 0 && (raProgress?.numAchievements ?? 0) > 0;
  const consoleLabel = highlighted
    ? displayConsoleSystem(highlighted)
    : "";
  const lastPlayedLabel = highlighted?.lastPlayedAt
    ? `Last played ${formatRelative(highlighted.lastPlayedAt)}`
    : "Not played";
  const canHost =
    Boolean(highlighted) &&
    Boolean(onHostCoOp) &&
    isNetplayAllowlistedSystem(highlighted!.consoleSystem);
  const playLabel = highlighted?.lastPlayedAt ? "Resume" : "Play";

  return (
    <div className="home-console animate-fade-up">
      <div className="home-console-bg" aria-hidden>
        {/* Single layer: <img> for local *-art:// (same path as cover tiles —
            CSS background-image left a black --photo plate when the custom
            protocol 404'd). Wash div when missing. Never https/Worker remote. */}
        {paintedBanner.url ? (
          <img
            className="home-console-art home-console-art--photo is-active"
            src={paintedBanner.url}
            alt=""
            draggable={false}
            decoding="async"
          />
        ) : coverWash ? (
          <img
            className="home-console-art home-console-art--photo home-console-art--cover-melt is-active"
            src={coverWash}
            alt=""
            draggable={false}
            decoding="async"
          />
        ) : (
          <div className="home-console-art home-console-art--cover-glow is-active" />
        )}
      </div>
      <div className="home-console-scrim" aria-hidden />

      <div className="home-console-content">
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
                <h1 className="home-continue-title">
                  {gameDisplayTitle(highlighted.title)}
                </h1>
                <div className="home-continue-pills">
                  {consoleLabel ? (
                    <span className="home-pill home-pill-console">
                      {consoleLabel}
                    </span>
                  ) : null}
                  <span className="home-pill">{lastPlayedLabel}</span>
                  {showMedalPill ? (
                    <span className="home-pill home-pill-medal">
                      {raProgress!.numAwarded}/{raProgress!.numAchievements}{" "}
                      Medals
                    </span>
                  ) : null}
                </div>
                <div className="home-continue-actions">
                  <button
                    type="button"
                    className="console-cta home-hero-pill home-resume"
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
                    className="home-hero-pill home-hero-pill--glass"
                    data-console-focus="home-host-coop"
                    disabled={busy || !canHost}
                    title={
                      canHost
                        ? "Launch with RetroArch netplay host (relay) so friends can join"
                        : "Host Co-Op is available on allowlisted systems"
                    }
                    onClick={() => {
                      if (!canHost || !onHostCoOp) return;
                      onHostCoOp(highlighted);
                    }}
                  >
                    Host Co-Op
                  </button>
                  <button
                    type="button"
                    className="home-hero-pill home-hero-pill--glass"
                    data-console-focus="home-open-detail"
                    onClick={() => onOpenGame(highlighted)}
                  >
                    Details
                  </button>
                </div>
              </section>
            )}

            <div className="home-rows">
              <Row label="Jump Back In">
                {recentRow.map((game) => {
                  const consoleLabel = displayConsoleSystem(game);
                  const ago = game.lastPlayedAt
                    ? formatRelative(game.lastPlayedAt)
                    : null;
                  const meta =
                    consoleLabel && ago
                      ? `${consoleLabel} • ${ago}`
                      : consoleLabel || ago || "";
                  return (
                    <GameTile
                      key={game.id}
                      game={game}
                      onOpen={onOpenGame}
                      onHighlight={setFocusedId}
                      meta={meta}
                      size="xl"
                      focusId={`home-recent-${game.id}`}
                    />
                  );
                })}
                <div className="home-tile-cell">
                  <button
                    type="button"
                    className="home-tile home-tile-xl home-tile-action console-focusable"
                    data-console-focus="home-full-library"
                    onClick={onGoLibrary}
                  >
                    <span className="home-tile-art home-tile-art--action" aria-hidden>
                      <span className="home-tile-action-badge">
                        <span className="home-tile-glyph">▦</span>
                      </span>
                    </span>
                    <span className="home-tile-caption">
                      <span className="home-tile-title">Full library</span>
                    </span>
                  </button>
                </div>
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
                      size="xl"
                      focusId={`home-feat-${game.id}`}
                    />
                  ))}
                  <div className="home-tile-cell">
                    <button
                      type="button"
                      className="home-tile home-tile-xl home-tile-action console-focusable"
                      data-console-focus="home-add-roms"
                      onClick={onAddFolder}
                      disabled={busy}
                    >
                      <span className="home-tile-art home-tile-art--action" aria-hidden>
                        <span className="home-tile-action-badge">
                          <span className="home-tile-glyph">+</span>
                        </span>
                      </span>
                      <span className="home-tile-caption">
                        <span className="home-tile-title">Add Games</span>
                      </span>
                    </button>
                  </div>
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
        {/* Add games first — pad lands here so empty Home never feels like Store. */}
        <button
          type="button"
          className="console-cta home-resume"
          data-console-focus="home-scan"
          onClick={onAddFolder}
          disabled={busy}
        >
          Add games
        </button>
        {onGoStore ? (
          <button
            type="button"
            className="home-hero-pill home-hero-pill--glass"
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
            className="home-hero-pill home-hero-pill--glass"
            data-console-focus="home-setup"
            onClick={onOpenSetup}
            disabled={busy}
          >
            Open setup
          </button>
        )}
        {onOpenEmulatorSettings && (
          <button
            type="button"
            className="home-hero-pill home-hero-pill--glass"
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

const GameTile = memo(
  function GameTile({
    game,
    onOpen,
    onHighlight,
    meta,
    size,
    focusId,
  }: {
    game: LocalGame;
    onOpen: (g: LocalGame) => void;
    onHighlight: (id: string) => void;
    meta: string;
    size: "xl" | "lg" | "md";
    focusId: string;
  }) {
    const cover = displayCoverUrl(game);
    const [coverBroken, setCoverBroken] = useState(false);
    // Broken remote must not hide a later Change Cover local URL.
    useEffect(() => {
      setCoverBroken(false);
    }, [cover]);
    const showCover = Boolean(cover) && !coverBroken;
    const consoleLabel = displayConsoleSystem(game);
    return (
      <div className="home-tile-cell">
        <button
          type="button"
          className={`home-tile home-tile-${size} console-focusable`}
          data-console-focus={focusId}
          onFocus={() => onHighlight(game.id)}
          onMouseEnter={() => onHighlight(game.id)}
          onClick={() => onOpen(game)}
        >
          <span className="home-tile-art" aria-hidden>
            {showCover ? (
              <CoverArtImage
                src={cover!}
                bleedClassName="home-tile-art-blur cover-letterbox-bleed"
                onError={() => setCoverBroken(true)}
              />
            ) : (
              <span className="home-tile-fallback">{game.extension}</span>
            )}
            {consoleLabel ? (
              <span className="home-tile-console-pill">{consoleLabel}</span>
            ) : null}
          </span>
          <span className="home-tile-caption">
            <span className="home-tile-title">
              {gameDisplayTitle(game.title)}
            </span>
            <span className="home-tile-meta">{meta}</span>
          </span>
        </button>
      </div>
    );
  },
  (prev, next) =>
    prev.meta === next.meta &&
    prev.size === next.size &&
    prev.focusId === next.focusId &&
    prev.onOpen === next.onOpen &&
    prev.onHighlight === next.onHighlight &&
    prev.game.id === next.game.id &&
    prev.game.title === next.game.title &&
    prev.game.extension === next.game.extension &&
    prev.game.consoleSystem === next.game.consoleSystem &&
    prev.game.coverArtUrl === next.game.coverArtUrl &&
    prev.game.coverRemoteUrl === next.game.coverRemoteUrl &&
    prev.game.customCoverOverride === next.game.customCoverOverride,
);
