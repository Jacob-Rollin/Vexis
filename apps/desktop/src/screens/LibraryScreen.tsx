import { useMemo, useState } from "react";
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

type Tab = "recent" | "all";
type View = "grid" | "list";

type Props = {
  games: LocalGame[];
  onOpenGame: (game: LocalGame) => void;
  onAddFolder: () => void;
  onAddFiles: () => void;
  busy?: boolean;
};

export default function LibraryScreen({
  games,
  onOpenGame,
  onAddFolder,
  onAddFiles,
  busy,
}: Props) {
  const [tab, setTab] = useState<Tab>("all");
  const [view, setView] = useState<View>("grid");
  const [query, setQuery] = useState("");
  const [system, setSystem] = useState<string>("all");

  const systems = useMemo(() => {
    const set = new Set(games.map((g) => g.consoleSystem));
    return ["all", ...[...set].sort()];
  }, [games]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = [...games];
    if (tab === "recent") {
      list = list
        .filter((g) => g.lastPlayedAt)
        .sort((a, b) =>
          (b.lastPlayedAt ?? "").localeCompare(a.lastPlayedAt ?? ""),
        );
    } else {
      list.sort((a, b) => a.title.localeCompare(b.title));
    }
    return list.filter((g) => {
      if (system !== "all" && g.consoleSystem !== system) return false;
      if (!q) return true;
      return (
        g.title.toLowerCase().includes(q) ||
        g.consoleSystem.toLowerCase().includes(q) ||
        g.extension.toLowerCase().includes(q)
      );
    });
  }, [games, query, system, tab]);

  return (
    <div className="screen-pad animate-fade-up">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.22em] text-console-muted">
            Library
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold">
            My games
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="console-cta"
            data-console-focus="library-scan"
            onClick={onAddFolder}
            disabled={busy}
          >
            Scan folder
          </button>
          <button
            type="button"
            className="console-ghost-btn"
            data-console-focus="library-add-files"
            onClick={onAddFiles}
            disabled={busy}
          >
            Add files
          </button>
        </div>
      </div>

      <div className="library-toolbar">
        <div className="library-tabs" role="tablist" aria-label="Library views">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "recent"}
            className={`library-tab ${tab === "recent" ? "is-active" : ""}`}
            onClick={() => setTab("recent")}
          >
            Recently played
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "all"}
            className={`library-tab ${tab === "all" ? "is-active" : ""}`}
            onClick={() => setTab("all")}
          >
            My games
          </button>
        </div>

        <div className="library-filters">
          <label className="library-search">
            <span className="sr-only">Filter</span>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter titles…"
              aria-label="Filter library"
              data-console-focus="library-filter"
              data-osk="library-filter"
            />
          </label>
          <select
            value={system}
            onChange={(e) => setSystem(e.target.value)}
            className="console-select library-system"
            aria-label="System"
          >
            {systems.map((s) => (
              <option key={s} value={s}>
                {s === "all" ? "All systems" : s}
              </option>
            ))}
          </select>
          <div className="library-view-toggle" role="group" aria-label="Layout">
            <button
              type="button"
              className={view === "grid" ? "is-active" : ""}
              onClick={() => setView("grid")}
              aria-label="Grid"
            >
              ▦
            </button>
            <button
              type="button"
              className={view === "list" ? "is-active" : ""}
              onClick={() => setView("list")}
              aria-label="List"
            >
              ☰
            </button>
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="console-empty">
          <p className="font-display text-lg">
            {tab === "recent" ? "Nothing played yet" : "No matches"}
          </p>
          <p className="mt-2 text-sm text-console-muted">
            {games.length === 0
              ? "Scan a folder of files you own to build your library."
              : tab === "recent"
                ? "Play a title to populate Recently played."
                : "Try another search or system filter."}
          </p>
        </div>
      ) : view === "grid" ? (
        <div className="library-grid is-dense">
          {filtered.map((game) => (
            <button
              key={game.id}
              type="button"
              className="library-card console-focusable"
              data-console-focus={`library-card-${game.id}`}
              onClick={() => onOpenGame(game)}
            >
              <span className="library-card-art" aria-hidden>
                {game.coverArtUrl ? (
                  <img src={game.coverArtUrl} alt="" />
                ) : (
                  <span className="library-card-badge">{game.extension}</span>
                )}
              </span>
              <span className="library-card-body">
                <span className="library-card-title">{game.title}</span>
                <span className="library-card-meta">
                  {game.consoleSystem}
                  {game.lastPlayedAt
                    ? ` · ${formatRelative(game.lastPlayedAt)}`
                    : ""}
                </span>
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className="library-list">
          {filtered.map((game) => (
            <button
              key={game.id}
              type="button"
              className="library-list-row console-focusable"
              data-console-focus={`library-row-${game.id}`}
              onClick={() => onOpenGame(game)}
            >
              <span className="library-list-art" aria-hidden>
                {game.coverArtUrl ? (
                  <img src={game.coverArtUrl} alt="" />
                ) : (
                  <span>{game.extension}</span>
                )}
              </span>
              <span className="library-list-body">
                <span className="library-list-title">{game.title}</span>
                <span className="library-list-meta">
                  {game.consoleSystem} · {formatBytes(game.fileSize)} · Played{" "}
                  {formatRelative(game.lastPlayedAt)}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
