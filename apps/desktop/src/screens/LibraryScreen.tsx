import { memo, useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_GAME_METADATA_WORKER_ORIGIN,
  fetchRaProgressCached,
  isSteamGridDbHeroUrl,
  isTitleScreenAssetUrl,
  type RaProgressResponse,
} from "@retro-gaming/shared";
import { formatBytes, formatRelative } from "../lib/format";
import { isFavorite } from "../lib/favorites";
import {
  collapseLibraryMultiFileSets,
  displayConsoleSystem,
  gameDisplayTitle,
} from "../lib/libraryDisplay";
import {
  computeLibraryGridWindow,
  expandLibraryGridWindowToIndex,
  libraryGridColumnsForWidth,
} from "../lib/libraryGridWindow";
import CoverArtImage from "../components/CoverArtImage";
import { displayCoverUrl, displayLocalBannerUrl } from "../lib/gameCover";
import {
  forgetGameBanner,
  writeGameStaticCache,
} from "../lib/gameStaticCache";
import { localCoverForWash } from "../lib/microCoverWash";
import { useMicroCoverWash } from "../lib/useMicroCoverWash";
import { usePaintedLocalBanner } from "../lib/usePaintedLocalBanner";
import { StoreCoverFallback } from "../components/StoreCoverArt";

/** Fallback row height until the first card cell measures (art 3:4 + title + gap). */
const LIBRARY_ROW_HEIGHT_FALLBACK = 280;
/** Rows above/below viewport kept mounted for pad spatial neighbors. */
const LIBRARY_COVER_OVERSCAN_ROWS = 3;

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

type SortMode = "title" | "recent" | "system";

export type LibraryFilterId = "all" | "recent" | string;

type Props = {
  games: LocalGame[];
  userId?: string;
  /** Linked profiles.ra_username — enables game-specific medal progress. */
  raUsername?: string | null;
  onOpenGame: (game: LocalGame) => void;
  /** Rescan watched folders — no Explorer. */
  onRefreshGames: () => void;
  onAddFolder: () => void;
  onAddFiles: () => void;
  /** Empty library → Store Phase 1 free homebrew. */
  onGoStore?: () => void;
  busy?: boolean;
  /** Ids added by the latest Refresh — light art placeholders until cover ready. */
  freshGameIds?: ReadonlySet<string>;
  onFreshGameReady?: (gameId: string) => void;
  /** Controlled filter (shell LT/RT + X). */
  filterId?: LibraryFilterId;
  onFilterIdChange?: (id: LibraryFilterId) => void;
  /** Controlled sort (shell Y). */
  sortMode?: SortMode;
  onSortModeChange?: (mode: SortMode) => void;
  /**
   * Keep-alive: when Library pane is hidden, skip cover mounts / banner heal
   * so large shelves do not decode+encode off-tab.
   */
  paneActive?: boolean;
};

const SORT_CYCLE: SortMode[] = ["title", "recent", "system"];

const SORT_LABEL: Record<SortMode, string> = {
  title: "Title A-Z",
  recent: "Recently Played",
  system: "Console System",
};

export function nextLibrarySort(mode: SortMode): SortMode {
  const idx = SORT_CYCLE.indexOf(mode);
  return SORT_CYCLE[(idx + 1) % SORT_CYCLE.length] ?? "title";
}

export function buildLibraryFilterTabs(
  games: LocalGame[],
): { id: LibraryFilterId; label: string; count: number }[] {
  const bySystem = new Map<string, number>();
  let recentCount = 0;
  for (const g of games) {
    const system = displayConsoleSystem(g);
    bySystem.set(system, (bySystem.get(system) ?? 0) + 1);
    if (g.lastPlayedAt) recentCount += 1;
  }
  const systems = [...bySystem.keys()].sort((a, b) => a.localeCompare(b));
  return [
    { id: "all", label: "All", count: games.length },
    { id: "recent", label: "Recent", count: recentCount },
    ...systems.map((s) => ({
      id: s,
      label: s,
      count: bySystem.get(s) ?? 0,
    })),
  ];
}

export function cycleLibraryFilter(
  tabs: { id: LibraryFilterId }[],
  current: LibraryFilterId,
  direction: -1 | 1,
): LibraryFilterId {
  if (tabs.length === 0) return current;
  const idx = Math.max(
    0,
    tabs.findIndex((t) => t.id === current),
  );
  const next = (idx + direction + tabs.length) % tabs.length;
  return tabs[next]?.id ?? current;
}

export default function LibraryScreen({
  games,
  userId = "",
  raUsername = null,
  onOpenGame,
  onRefreshGames,
  onAddFolder,
  onAddFiles,
  onGoStore,
  busy,
  freshGameIds,
  onFreshGameReady,
  filterId: filterIdProp,
  onFilterIdChange,
  sortMode: sortModeProp,
  onSortModeChange,
  paneActive = true,
}: Props) {
  const [filterInternal, setFilterInternal] = useState<LibraryFilterId>("all");
  const [sortInternal, setSortInternal] = useState<SortMode>("title");
  const [query, setQuery] = useState("");
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [raProgress, setRaProgress] = useState<RaProgressResponse | null>(null);
  const addWrapRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  /** Mount window — only these card shells exist in the DOM (spacers fill the rest). */
  const [mountWindow, setMountWindow] = useState({
    start: 0,
    end: 24,
    topRows: 0,
    bottomRows: 0,
  });
  const coverMetricsRef = useRef({
    columns: 6,
    rowHeight: LIBRARY_ROW_HEIGHT_FALLBACK,
    viewportHeight: 600,
  });
  const coverRafRef = useRef(0);

  const filterId = filterIdProp ?? filterInternal;
  const sortMode = sortModeProp ?? sortInternal;

  function setFilterId(id: LibraryFilterId) {
    if (onFilterIdChange) onFilterIdChange(id);
    else setFilterInternal(id);
  }

  function setSortMode(mode: SortMode) {
    if (onSortModeChange) onSortModeChange(mode);
    else setSortInternal(mode);
  }

  const visibleGames = useMemo(
    () => collapseLibraryMultiFileSets(games),
    [games],
  );

  const tabs = useMemo(
    () => buildLibraryFilterTabs(visibleGames),
    [visibleGames],
  );

  useEffect(() => {
    if (!tabs.some((t) => t.id === filterId)) {
      setFilterId("all");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- heal stale system tab only
  }, [tabs, filterId]);

  useEffect(() => {
    if (!addMenuOpen) return;
    function onDocPointer(e: MouseEvent) {
      if (!addWrapRef.current?.contains(e.target as Node)) {
        setAddMenuOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setAddMenuOpen(false);
    }
    document.addEventListener("mousedown", onDocPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [addMenuOpen]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = [...visibleGames];
    if (filterId === "recent") {
      list = list.filter((g) => g.lastPlayedAt);
    } else if (filterId !== "all") {
      list = list.filter((g) => displayConsoleSystem(g) === filterId);
    }
    if (q) {
      list = list.filter((g) => {
        const title = gameDisplayTitle(g.title).toLowerCase();
        const system = displayConsoleSystem(g).toLowerCase();
        return (
          title.includes(q) ||
          system.includes(q) ||
          g.extension.toLowerCase().includes(q)
        );
      });
    }
    if (sortMode === "recent" || filterId === "recent") {
      list.sort((a, b) =>
        (b.lastPlayedAt ?? "").localeCompare(a.lastPlayedAt ?? ""),
      );
    } else if (sortMode === "system") {
      list.sort(
        (a, b) =>
          displayConsoleSystem(a).localeCompare(displayConsoleSystem(b)) ||
          gameDisplayTitle(a.title).localeCompare(gameDisplayTitle(b.title)),
      );
    } else {
      list.sort((a, b) =>
        gameDisplayTitle(a.title).localeCompare(gameDisplayTitle(b.title)),
      );
    }
    return list;
  }, [visibleGames, query, filterId, sortMode]);

  const highlighted =
    filtered.find((g) => g.id === focusedId) ?? filtered[0] ?? null;

  const focusedCoverIndex = useMemo(() => {
    if (!focusedId) return -1;
    return filtered.findIndex((g) => g.id === focusedId);
  }, [filtered, focusedId]);

  const recomputeMountWindow = () => {
    const el = scrollRef.current;
    const metrics = coverMetricsRef.current;
    if (!el) return;
    const viewportHeight = el.clientHeight || metrics.viewportHeight;
    metrics.viewportHeight = viewportHeight;
    let win = computeLibraryGridWindow({
      total: filtered.length,
      columns: metrics.columns,
      scrollTop: el.scrollTop,
      viewportHeight,
      rowHeight: metrics.rowHeight,
      overscanRows: LIBRARY_COVER_OVERSCAN_ROWS,
    });
    // Pad leave-off / focused tile must stay mounted even if scrolled away.
    if (focusedCoverIndex >= 0) {
      win = expandLibraryGridWindowToIndex(win, focusedCoverIndex, {
        total: filtered.length,
        columns: metrics.columns,
        overscanRows: LIBRARY_COVER_OVERSCAN_ROWS,
      });
    }
    setMountWindow((prev) =>
      prev.start === win.start &&
      prev.end === win.end &&
      prev.topRows === win.topRows &&
      prev.bottomRows === win.bottomRows
        ? prev
        : {
            start: win.start,
            end: win.end,
            topRows: win.topRows,
            bottomRows: win.bottomRows,
          },
    );
  };

  // True card windowing — only visible+overscan shells mount; spacers keep
  // scroll height. Small shelves (Jacob ~8) still mount everything.
  useEffect(() => {
    const scrollEl = scrollRef.current;
    const gridEl = gridRef.current;
    if (!scrollEl) return;

    const measure = () => {
      const width = gridEl?.clientWidth || scrollEl.clientWidth;
      coverMetricsRef.current.columns = libraryGridColumnsForWidth(width);
      const sample = gridEl?.querySelector(
        ".library-card-cell",
      ) as HTMLElement | null;
      if (sample) {
        const gap = 20; // 1.25rem xbox-covers gap
        const h = sample.getBoundingClientRect().height;
        if (h > 40) coverMetricsRef.current.rowHeight = h + gap;
      }
      coverMetricsRef.current.viewportHeight = scrollEl.clientHeight;
      recomputeMountWindow();
    };

    measure();
    const onScroll = () => {
      if (coverRafRef.current) return;
      coverRafRef.current = window.requestAnimationFrame(() => {
        coverRafRef.current = 0;
        recomputeMountWindow();
      });
    };
    scrollEl.addEventListener("scroll", onScroll, { passive: true });
    const ro = new ResizeObserver(() => measure());
    ro.observe(scrollEl);
    if (gridEl) ro.observe(gridEl);
    return () => {
      scrollEl.removeEventListener("scroll", onScroll);
      ro.disconnect();
      if (coverRafRef.current) {
        window.cancelAnimationFrame(coverRafRef.current);
        coverRafRef.current = 0;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- measure closes over latest
  }, [filtered.length, focusedCoverIndex, filterId, sortMode, query, paneActive]);

  // Local disk banner only — never cover+blur or https/Worker dual-decode.
  // Soft-reject → SGDB replace or cover melt (same path as Home, RGU-470).
  // Keep-alive: skip wash/heal while pane hidden (large shelves off-tab).
  const localBanner =
    paneActive && highlighted ? displayLocalBannerUrl(highlighted) : null;
  const paintedBanner = usePaintedLocalBanner(localBanner);
  const coverWashSrc =
    paneActive && paintedBanner.settled && !paintedBanner.url
      ? localCoverForWash(highlighted ?? {})
      : null;
  const coverWash = useMicroCoverWash(coverWashSrc);
  const bannerHealKey = useRef<string | null>(null);

  // Heal even when bannerArtUrl looks local — stale protocol URLs 404 black.
  // Soft-reject: force-replace SGDB once, or queue scrape for Named_Titles remotes.
  useEffect(() => {
    if (!paneActive) return;
    if (!highlighted?.id) return;
    if (!paintedBanner.settled) return;
    if (paintedBanner.url) return;

    const remote = (highlighted.bannerRemoteUrl || "").trim();
    const healKey = `${highlighted.id}|${remote}|${paintedBanner.softRejected ? "soft" : "miss"}`;

    // Soft-reject OR miss — same heal as Home (RGU-472).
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

  // Durable static snapshot — only worthy painted banners (never Named_Titles).
  useEffect(() => {
    if (!highlighted) return;
    writeGameStaticCache({
      gameId: highlighted.id,
      title: highlighted.title,
      coverUrl: displayCoverUrl(highlighted),
      bannerUrl: paintedBanner.url || null,
      raGameId: highlighted.raGameId,
    });
  }, [highlighted, paintedBanner.url]);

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

  const gameMedalLabel =
    raProgress && raProgress.numAchievements > 0
      ? `${raProgress.numAwarded}/${raProgress.numAchievements}`
      : "—";

  return (
    <div className="library-bpm screen-pad animate-fade-up">
      {/* Single local <img> when cached; else CSS wash. Never url()+blur. */}
      {paintedBanner.url ? (
        <img
          className="library-bpm-ambient library-bpm-ambient--photo"
          src={paintedBanner.url}
          alt=""
          aria-hidden
          draggable={false}
          decoding="async"
        />
      ) : coverWash ? (
        <img
          className="library-bpm-ambient library-bpm-ambient--photo library-bpm-ambient--cover-melt"
          src={coverWash}
          alt=""
          aria-hidden
          draggable={false}
          decoding="async"
        />
      ) : (
        <div className="library-bpm-ambient" aria-hidden />
      )}
      <div className="library-bpm-scrim" aria-hidden />

      <div className="library-bpm-content">
        <div className="library-xbox-head">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.22em] text-console-muted">
              Library
            </p>
            <h1 className="mt-1 font-display text-3xl font-semibold">
              My games
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="library-search is-xbox">
              <span className="sr-only">Search</span>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search for games…"
                aria-label="Filter library"
                data-console-focus="library-filter"
                data-osk="library-filter"
                tabIndex={0}
              />
            </label>
            <button
              type="button"
              className="library-icon-btn console-focusable"
              data-console-focus="library-refresh-games"
              tabIndex={0}
              onClick={onRefreshGames}
              disabled={busy}
              title="Rescan watched folders for new ROMs"
              aria-label="Refresh games"
            >
              <RefreshIcon />
            </button>
            <div className="library-add-wrap" ref={addWrapRef}>
              <button
                type="button"
                className="console-cta console-focusable"
                data-console-focus="library-add-games"
                tabIndex={0}
                aria-haspopup="menu"
                aria-expanded={addMenuOpen}
                onClick={() => setAddMenuOpen((o) => !o)}
                disabled={busy}
              >
                Add Games
              </button>
              {addMenuOpen ? (
                <div
                  className="library-add-menu"
                  role="menu"
                  aria-label="Add games options"
                >
                  <button
                    type="button"
                    role="menuitem"
                    className="library-add-menu-item console-focusable"
                    data-console-focus="library-add-folder"
                    tabIndex={0}
                    disabled={busy}
                    onClick={() => {
                      setAddMenuOpen(false);
                      onAddFolder();
                    }}
                  >
                    Add folder
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="library-add-menu-item console-focusable"
                    data-console-focus="library-add-files"
                    tabIndex={0}
                    disabled={busy}
                    onClick={() => {
                      setAddMenuOpen(false);
                      onAddFiles();
                    }}
                  >
                    Add files
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>

        <div
          className="library-lb-tabs"
          role="tablist"
          aria-label="Library filters"
        >
          <span className="library-lb-hint" aria-hidden>
            LT
          </span>
          <div className="library-lb-tabs-scroll" data-console-scroll-row>
            {tabs.map((tab) => {
              const active = tab.id === filterId;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`library-lb-tab ${active ? "is-active" : ""}`}
                  data-console-focus={`library-tab-${tab.id}`}
                  onClick={() => setFilterId(tab.id)}
                >
                  <span className="library-lb-tab-label">{tab.label}</span>
                  <span className="library-lb-tab-count">{tab.count}</span>
                </button>
              );
            })}
          </div>
          <span className="library-lb-hint" aria-hidden>
            RT
          </span>
        </div>

        <div className="library-sort-row">
          <button
            type="button"
            className="library-sort-chip"
            data-console-focus="library-sort"
            onClick={() => setSortMode(nextLibrarySort(sortMode))}
          >
            Sort · {SORT_LABEL[sortMode]}
          </button>
          <p className="library-sort-meta">
            {filtered.length} title{filtered.length === 1 ? "" : "s"}
          </p>
        </div>

        <div
          ref={scrollRef}
          className="library-grid-scroll"
          data-console-scroll-y
        >
          {filtered.length === 0 ? (
            <div className="console-empty">
              <p className="font-display text-lg">
                {visibleGames.length === 0
                  ? "No games yet"
                  : filterId === "recent"
                    ? "Nothing played yet"
                    : "No matches"}
              </p>
              <p className="mt-2 text-sm text-console-muted">
                {visibleGames.length === 0
                  ? "Browse free starter homebrew in Store, or Add Games for files you own."
                  : filterId === "recent"
                    ? "Play a title to populate Recently Played."
                    : "Try another search or system filter."}
              </p>
              {visibleGames.length === 0 ? (
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  {onGoStore ? (
                    <button
                      type="button"
                      className="console-cta console-focusable"
                      data-console-focus="library-browse-store"
                      tabIndex={0}
                      onClick={onGoStore}
                      disabled={busy}
                    >
                      Browse Free Starter Games
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="console-ghost-btn console-focusable"
                    data-console-focus="library-refresh-empty"
                    tabIndex={0}
                    onClick={onRefreshGames}
                    disabled={busy}
                  >
                    Refresh
                  </button>
                </div>
              ) : null}
            </div>
          ) : (
            <div
              ref={gridRef}
              className="library-grid is-bpm is-xbox-covers"
            >
              {mountWindow.topRows > 0 ? (
                <div
                  className="library-grid-spacer"
                  style={{
                    gridColumn: "1 / -1",
                    height: mountWindow.topRows * coverMetricsRef.current.rowHeight,
                  }}
                  aria-hidden
                />
              ) : null}
              {filtered
                .slice(mountWindow.start, mountWindow.end)
                .map((game) => (
                  <div key={game.id} className="library-card-cell">
                    <LibraryCard
                      game={game}
                      coversEnabled={paneActive}
                      favorited={Boolean(userId && isFavorite(userId, game.id))}
                      fresh={Boolean(freshGameIds?.has(game.id))}
                      onFreshReady={onFreshGameReady}
                      onOpenGame={onOpenGame}
                      onFocusGame={setFocusedId}
                    />
                  </div>
                ))}
              {mountWindow.bottomRows > 0 ? (
                <div
                  className="library-grid-spacer"
                  style={{
                    gridColumn: "1 / -1",
                    height:
                      mountWindow.bottomRows * coverMetricsRef.current.rowHeight,
                  }}
                  aria-hidden
                />
              ) : null}
            </div>
          )}
        </div>

        {highlighted ? (
          <aside className="library-meta-strip is-glass is-docked" aria-live="polite">
            <div className="library-meta-strip-copy is-status-bar">
              <p className="library-meta-strip-title">
                {displayConsoleSystem(highlighted)}
                {" · "}
                {gameDisplayTitle(highlighted.title)}
              </p>
              <dl className="library-meta-strip-facts">
                <div>
                  <dt>Last Played</dt>
                  <dd>{formatRelative(highlighted.lastPlayedAt)}</dd>
                </div>
                <div>
                  <dt>Medals</dt>
                  <dd>{gameMedalLabel}</dd>
                </div>
              </dl>
            </div>
          </aside>
        ) : null}
      </div>
    </div>
  );
}

function RefreshIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M21 12a9 9 0 1 1-2.64-6.36" />
      <polyline points="21 3 21 9 15 9" />
    </svg>
  );
}

const LibraryCard = memo(
  function LibraryCard({
    game,
    coversEnabled,
    favorited,
    fresh,
    onFreshReady,
    onOpenGame,
    onFocusGame,
  }: {
    game: LocalGame;
    /** Near scrollport — mount CoverArtImage; offscreen keeps focus shell only. */
    coversEnabled: boolean;
    favorited: boolean;
    fresh?: boolean;
    onFreshReady?: (gameId: string) => void;
    onOpenGame: (game: LocalGame) => void;
    onFocusGame: (id: string) => void;
  }) {
    const [coverBroken, setCoverBroken] = useState(false);
    const [coverReady, setCoverReady] = useState(false);
    const cover = displayCoverUrl(game);
    // Broken remote must not hide a later Change Cover local URL.
    useEffect(() => {
      setCoverBroken(false);
      setCoverReady(false);
    }, [cover]);
    // Fresh tile without a cover URL — clear placeholder after a short beat
    // so Refresh never leaves a permanent shimmer on title-only rows.
    useEffect(() => {
      if (!fresh || cover) return;
      const tid = window.setTimeout(() => {
        onFreshReady?.(game.id);
      }, 480);
      return () => window.clearTimeout(tid);
    }, [fresh, cover, game.id, onFreshReady]);
    const showCover = coversEnabled && Boolean(cover) && !coverBroken;
    const showFreshSkeleton =
      Boolean(fresh) && coversEnabled && (!showCover || !coverReady);
    // Offscreen: cheap empty art frame (no decode). Near: real cover or fallback.
    const showDeferredPlaceholder = !coversEnabled && Boolean(cover);
    const title = gameDisplayTitle(game.title);
    const consoleLabel = displayConsoleSystem(game);
    return (
      <button
        type="button"
        className={`library-card console-focusable is-cover-first${
          showFreshSkeleton ? " is-fresh" : ""
        }`}
        data-console-focus={`library-card-${game.id}`}
        onFocus={() => onFocusGame(game.id)}
        onMouseEnter={() => onFocusGame(game.id)}
        onClick={() => onOpenGame(game)}
      >
        <span
          className={`library-card-art${
            showFreshSkeleton
              ? " is-skeleton"
              : showDeferredPlaceholder
                ? " is-cover-deferred"
                : ""
          }`}
          aria-hidden
        >
          {showCover ? (
            <CoverArtImage
              src={cover!}
              bleedClassName="library-card-art-blur cover-letterbox-bleed"
              onError={() => {
                setCoverBroken(true);
                onFreshReady?.(game.id);
              }}
              onLoad={() => {
                setCoverReady(true);
                if (fresh) onFreshReady?.(game.id);
              }}
            />
          ) : showFreshSkeleton || showDeferredPlaceholder ? null : (
            <StoreCoverFallback title={title} consoleLabel={consoleLabel} />
          )}
          {consoleLabel && showCover && !showFreshSkeleton ? (
            <span className="library-card-console-pill">{consoleLabel}</span>
          ) : null}
          {favorited ? (
            <span className="library-card-favorite" title="Favorite">
              ★
            </span>
          ) : null}
        </span>
        <span className="library-card-body is-compact">
          <span
            className={`library-card-title${
              showFreshSkeleton ? " is-skeleton-text" : ""
            }`}
          >
            {title}
          </span>
          <span className="library-card-meta">
            {consoleLabel}
            {game.lastPlayedAt
              ? ` · ${formatRelative(game.lastPlayedAt)}`
              : ""}
            {` · ${formatBytes(game.fileSize)}`}
          </span>
        </span>
      </button>
    );
  },
  (prev, next) =>
    prev.coversEnabled === next.coversEnabled &&
    prev.favorited === next.favorited &&
    prev.fresh === next.fresh &&
    prev.onFreshReady === next.onFreshReady &&
    prev.onOpenGame === next.onOpenGame &&
    prev.onFocusGame === next.onFocusGame &&
    prev.game.id === next.game.id &&
    prev.game.title === next.game.title &&
    prev.game.coverArtUrl === next.game.coverArtUrl &&
    prev.game.coverRemoteUrl === next.game.coverRemoteUrl &&
    prev.game.customCoverOverride === next.game.customCoverOverride &&
    prev.game.consoleSystem === next.game.consoleSystem &&
    prev.game.extension === next.game.extension &&
    prev.game.fileSize === next.game.fileSize &&
    prev.game.lastPlayedAt === next.game.lastPlayedAt &&
    prev.game.metadataSource === next.game.metadataSource,
);
