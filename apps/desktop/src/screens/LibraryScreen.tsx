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
  const [query, setQuery] = useState("");
  const [system, setSystem] = useState<string>("all");

  const systems = useMemo(() => {
    const set = new Set(games.map((g) => g.consoleSystem));
    return ["all", ...[...set].sort()];
  }, [games]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return games.filter((g) => {
      if (system !== "all" && g.consoleSystem !== system) return false;
      if (!q) return true;
      return (
        g.title.toLowerCase().includes(q) ||
        g.consoleSystem.toLowerCase().includes(q) ||
        g.extension.toLowerCase().includes(q)
      );
    });
  }, [games, query, system]);

  return (
    <div className="screen-pad animate-fade-up">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.28em] text-console-muted">
            Library
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold">
            {games.length} title{games.length === 1 ? "" : "s"}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="console-cta" onClick={onAddFolder} disabled={busy}>
            Scan folder
          </button>
          <button type="button" className="console-ghost-btn" onClick={onAddFiles} disabled={busy}>
            Add files
          </button>
        </div>
      </div>

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <label className="console-field min-w-[14rem] flex-1">
          <span>Search</span>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Title, system, extension…"
          />
        </label>
        <label className="console-field w-44">
          <span>System</span>
          <select
            value={system}
            onChange={(e) => setSystem(e.target.value)}
            className="console-select"
          >
            {systems.map((s) => (
              <option key={s} value={s}>
                {s === "all" ? "All systems" : s}
              </option>
            ))}
          </select>
        </label>
      </div>

      {filtered.length === 0 ? (
        <div className="console-empty">
          <p className="font-display text-lg">No matches</p>
          <p className="mt-2 text-sm text-console-muted">
            {games.length === 0
              ? "Scan a folder of files you own to build your library."
              : "Try another search or system filter."}
          </p>
        </div>
      ) : (
        <div className="library-grid">
          {filtered.map((game) => (
            <button
              key={game.id}
              type="button"
              className="library-card console-focusable"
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
                  {game.consoleSystem} · {formatBytes(game.fileSize)}
                </span>
                <span className="library-card-meta">
                  Played {formatRelative(game.lastPlayedAt)}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
