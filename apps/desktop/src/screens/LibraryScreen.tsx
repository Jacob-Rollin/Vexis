import { useEffect, useMemo, useState } from "react";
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

type SortMode = "title" | "recent" | "system";

export type LibraryFilterId = "all" | "recent" | string;

type Props = {
  games: LocalGame[];
  onOpenGame: (game: LocalGame) => void;
  /** Rescan watched folders — no Explorer. */
  onRefreshGames: () => void;
  onAddFolder: () => void;
  onAddFiles: () => void;
  busy?: boolean;
  /** Controlled filter (shell LT/RT + X). */
  filterId?: LibraryFilterId;
  onFilterIdChange?: (id: LibraryFilterId) => void;
  /** Controlled sort (shell Y). */
  sortMode?: SortMode;
  onSortModeChange?: (mode: SortMode) => void;
};

const SORT_CYCLE: SortMode[] = ["title", "recent", "system"];

const SORT_LABEL: Record<SortMode, string> = {
  title: "Title A–Z",
  recent: "Recently played",
  system: "System",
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
    bySystem.set(g.consoleSystem, (bySystem.get(g.consoleSystem) ?? 0) + 1);
    if (g.lastPlayedAt) recentCount += 1;
  }
  const systems = [...bySystem.keys()].sort((a, b) => a.localeCompare(b));
  return [
    { id: "all", label: "All games", count: games.length },
    { id: "recent", label: "Recently played", count: recentCount },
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
  onOpenGame,
  onRefreshGames,
  onAddFolder,
  onAddFiles,
  busy,
  filterId: filterIdProp,
  onFilterIdChange,
  sortMode: sortModeProp,
  onSortModeChange,
}: Props) {
  const [filterInternal, setFilterInternal] = useState<LibraryFilterId>("all");
  const [sortInternal, setSortInternal] = useState<SortMode>("title");
  const [query, setQuery] = useState("");
  const [focusedId, setFocusedId] = useState<string | null>(null);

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

  const tabs = useMemo(() => buildLibraryFilterTabs(games), [games]);

  useEffect(() => {
    if (!tabs.some((t) => t.id === filterId)) {
      setFilterId("all");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- heal stale system tab only
  }, [tabs, filterId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = [...games];
    if (filterId === "recent") {
      list = list.filter((g) => g.lastPlayedAt);
    } else if (filterId !== "all") {
      list = list.filter((g) => g.consoleSystem === filterId);
    }
    if (q) {
      list = list.filter(
        (g) =>
          g.title.toLowerCase().includes(q) ||
          g.consoleSystem.toLowerCase().includes(q) ||
          g.extension.toLowerCase().includes(q),
      );
    }
    if (sortMode === "recent" || filterId === "recent") {
      list.sort((a, b) =>
        (b.lastPlayedAt ?? "").localeCompare(a.lastPlayedAt ?? ""),
      );
    } else if (sortMode === "system") {
      list.sort(
        (a, b) =>
          a.consoleSystem.localeCompare(b.consoleSystem) ||
          a.title.localeCompare(b.title),
      );
    } else {
      list.sort((a, b) => a.title.localeCompare(b.title));
    }
    return list;
  }, [games, query, filterId, sortMode]);

  const ambientCover =
    filtered.find((g) => g.id === focusedId)?.coverArtUrl ??
    filtered[0]?.coverArtUrl ??
    null;

  return (
    <div className="library-bpm screen-pad animate-fade-up">
      <div
        className="library-bpm-ambient"
        aria-hidden
        style={
          ambientCover
            ? { backgroundImage: `url(${ambientCover})` }
            : undefined
        }
      />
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
              className="console-ghost-btn console-focusable"
              data-console-focus="library-refresh-games"
              tabIndex={0}
              onClick={onRefreshGames}
              disabled={busy}
              title="Rescan watched folders for new ROMs"
            >
              Refresh games
            </button>
            <button
              type="button"
              className="console-cta console-focusable"
              data-console-focus="library-add-games"
              tabIndex={0}
              onClick={onAddFolder}
              disabled={busy}
            >
              Add games
            </button>
            <button
              type="button"
              className="console-ghost-btn console-focusable"
              data-console-focus="library-add-files"
              tabIndex={0}
              onClick={onAddFiles}
              disabled={busy}
            >
              Add files
            </button>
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

        {filtered.length === 0 ? (
          <div className="console-empty">
            <p className="font-display text-lg">
              {filterId === "recent" ? "Nothing played yet" : "No matches"}
            </p>
            <p className="mt-2 text-sm text-console-muted">
              {games.length === 0
                ? "Drop ROMs into a watched folder, then Refresh games — or Add games here."
                : filterId === "recent"
                  ? "Play a title to populate Recently played."
                  : "Try another search or system filter."}
            </p>
            {games.length === 0 ? (
              <button
                type="button"
                className="console-ghost-btn console-focusable mt-4"
                data-console-focus="library-refresh-empty"
                tabIndex={0}
                onClick={onRefreshGames}
                disabled={busy}
              >
                Refresh games
              </button>
            ) : null}
          </div>
        ) : (
          <div className="library-grid is-bpm is-xbox-covers">
            {filtered.map((game) => (
              <button
                key={game.id}
                type="button"
                className="library-card console-focusable is-cover-first"
                data-console-focus={`library-card-${game.id}`}
                onFocus={() => setFocusedId(game.id)}
                onMouseEnter={() => setFocusedId(game.id)}
                onClick={() => onOpenGame(game)}
              >
                <span className="library-card-art" aria-hidden>
                  {game.coverArtUrl ? (
                    <img src={game.coverArtUrl} alt="" />
                  ) : (
                    <span className="library-card-badge">{game.extension}</span>
                  )}
                </span>
                <span className="library-card-body is-compact">
                  <span className="library-card-title">{game.title}</span>
                  <span className="library-card-meta">
                    {game.consoleSystem}
                    {game.lastPlayedAt
                      ? ` · ${formatRelative(game.lastPlayedAt)}`
                      : ""}
                    {` · ${formatBytes(game.fileSize)}`}
                  </span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
