import { useEffect, useState } from "react";
import { formatBytes, formatRelative } from "../lib/format";
import { getAppwrite } from "../lib/appwrite";
import { isFavorite, toggleFavoriteAndSync } from "../lib/favorites";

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
  bannerArtUrl?: string | null;
  bannerRemoteUrl?: string | null;
  raGameId?: number | null;
  contentCrc32?: string | null;
  contentSha1?: string | null;
  contentMd5?: string | null;
  developer?: string | null;
  publisher?: string | null;
  genre?: string | null;
  year?: string | null;
  description?: string | null;
  metadataSource?: string | null;
};

type Props = {
  game: LocalGame;
  userId?: string;
  onBack: () => void;
  onPlay: () => void;
  /** Opt-in RetroArch netplay host (allowlisted systems only). */
  onHostParty?: () => void;
  onRemove: () => void;
  onCoverChange?: (game: LocalGame) => void;
  onMedalUnlock?: (medalId: string) => void;
  busy?: boolean;
  status?: string | null;
  /** Soft 0–100 while a missing libretro core downloads. */
  coreProgress?: number | null;
};

export default function GameDetailScreen({
  game,
  userId = "",
  onBack,
  onPlay,
  onHostParty,
  onRemove,
  onCoverChange,
  onMedalUnlock,
  busy,
  status,
  coreProgress = null,
}: Props) {
  const [coverBusy, setCoverBusy] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [favorited, setFavorited] = useState(() =>
    userId ? isFavorite(userId, game.id) : false,
  );

  useEffect(() => {
    if (!userId) return;
    setFavorited(isFavorite(userId, game.id));
  }, [userId, game.id]);

  // Quiet background: cover / banner / RA / sidecar metadata.
  useEffect(() => {
    const needs =
      !game.coverArtUrl ||
      !game.bannerArtUrl ||
      game.raGameId == null ||
      (!game.developer &&
        !game.publisher &&
        !game.genre &&
        !game.year &&
        !game.description);
    if (!needs) return;
    void window.retroConsole?.library?.queueScrape?.(game.id);
  }, [
    game.id,
    game.coverArtUrl,
    game.bannerArtUrl,
    game.raGameId,
    game.developer,
    game.publisher,
    game.genre,
    game.year,
    game.description,
  ]);

  async function setCover() {
    setCoverBusy(true);
    try {
      const result = await window.retroConsole?.library?.pickCover(game.id);
      if (result && !result.cancelled && result.game) {
        onCoverChange?.(result.game);
      }
    } finally {
      setCoverBusy(false);
    }
  }

  const metaBits = [
    game.developer,
    game.publisher,
    game.genre,
    game.year,
  ].filter(Boolean) as string[];

  return (
    <div className="game-hero animate-fade-up">
      <div
        className="game-hero-bg"
        aria-hidden
        style={
          game.bannerArtUrl || game.coverArtUrl
            ? {
                backgroundImage: `url(${game.bannerArtUrl || game.coverArtUrl})`,
              }
            : undefined
        }
      />
      <div className="game-hero-scrim" aria-hidden />

      <div className="game-hero-content">
        <button
          type="button"
          className="console-ghost-btn mb-6"
          data-console-focus="detail-back"
          onClick={onBack}
        >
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

          <div className="game-detail-copy">
            <p className="game-detail-system">{game.consoleSystem}</p>
            <h1 className="game-detail-title">{game.title}</h1>

            {metaBits.length > 0 ? (
              <ul className="game-detail-meta" aria-label="Game info">
                {game.developer && (
                  <li>
                    <span className="game-detail-meta-label">Developer</span>
                    <span>{game.developer}</span>
                  </li>
                )}
                {game.publisher && (
                  <li>
                    <span className="game-detail-meta-label">Publisher</span>
                    <span>{game.publisher}</span>
                  </li>
                )}
                {game.genre && (
                  <li>
                    <span className="game-detail-meta-label">Genre</span>
                    <span>{game.genre}</span>
                  </li>
                )}
                {game.year && (
                  <li>
                    <span className="game-detail-meta-label">Year</span>
                    <span>{game.year}</span>
                  </li>
                )}
              </ul>
            ) : (
              <p className="game-detail-meta-empty">
                Last played {formatRelative(game.lastPlayedAt)}
              </p>
            )}

            {game.description ? (
              <p className="game-detail-synopsis">{game.description}</p>
            ) : null}

            <div className="game-detail-actions">
              <button
                type="button"
                className="console-cta text-lg !px-10 !py-3.5"
                data-console-focus="detail-play"
                onClick={() => {
                  if (busy) return;
                  onPlay();
                }}
                aria-busy={busy || undefined}
              >
                {busy ? "Starting…" : "Play"}
              </button>
              {onHostParty ? (
                <button
                  type="button"
                  className="console-ghost-btn"
                  data-console-focus="detail-host-party"
                  onClick={() => {
                    if (busy) return;
                    onHostParty();
                  }}
                  aria-busy={busy || undefined}
                  title="Launch with RetroArch netplay host (relay) so friends can join"
                >
                  {busy ? "Starting…" : "Host party"}
                </button>
              ) : null}
              <button
                type="button"
                className={`console-ghost-btn${favorited ? " is-favorited" : ""}`}
                data-console-focus="detail-favorite"
                disabled={!userId}
                onClick={() => {
                  if (!userId) return;
                  void (async () => {
                    const next = await toggleFavoriteAndSync(
                      getAppwrite(),
                      userId,
                      game,
                    );
                    setFavorited(next.includes(game.id));
                    if (next.length >= 5) onMedalUnlock?.("sys_favorites_5");
                  })();
                }}
              >
                {favorited ? "Favorited" : "Favorite"}
              </button>
              <button
                type="button"
                className="console-ghost-btn"
                data-console-focus="detail-cover"
                onClick={() => void setCover()}
                disabled={busy || coverBusy}
              >
                {game.coverArtUrl ? "Change cover…" : "Set cover…"}
              </button>
              <button
                type="button"
                className="console-ghost-btn"
                data-console-focus="detail-remove"
                onClick={onRemove}
                disabled={busy}
              >
                Remove
              </button>
            </div>

            {(status || coreProgress != null) && (
              <div className="mt-4" role="status">
                {status && (
                  <p className="text-sm text-console-muted">{status}</p>
                )}
                {coreProgress != null && (
                  <div
                    className="core-download-bar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={coreProgress}
                    aria-label="Core download progress"
                  >
                    <div
                      className="core-download-bar-fill"
                      style={{ width: `${Math.max(2, coreProgress)}%` }}
                    />
                  </div>
                )}
              </div>
            )}

            <details
              className="game-detail-advanced"
              open={advancedOpen}
              onToggle={(e) =>
                setAdvancedOpen((e.target as HTMLDetailsElement).open)
              }
            >
              <summary
                data-console-focus="detail-advanced"
                className="game-detail-advanced-summary"
              >
                Advanced
              </summary>
              <dl className="game-detail-advanced-body">
                <div>
                  <dt>Path</dt>
                  <dd className="break-all font-mono">{game.filePath}</dd>
                </div>
                <div>
                  <dt>Size</dt>
                  <dd>
                    {formatBytes(game.fileSize)} · Added{" "}
                    {formatRelative(game.addedAt)}
                  </dd>
                </div>
                {game.contentCrc32 && (
                  <div>
                    <dt>CRC32</dt>
                    <dd className="font-mono">{game.contentCrc32}</dd>
                  </div>
                )}
                {game.contentSha1 && (
                  <div>
                    <dt>SHA-1</dt>
                    <dd className="font-mono">{game.contentSha1}</dd>
                  </div>
                )}
                {game.metadataSource && (
                  <div>
                    <dt>Metadata</dt>
                    <dd>{game.metadataSource}</dd>
                  </div>
                )}
              </dl>
            </details>

            <p className="console-legal-stub mt-8">
              BYO files only — Vexis does not bundle, download, or host ROMs,
              ISOs, or BIOS. Cover art: sidecar image beside the ROM, optional
              libretro Named_Boxarts match, or Set cover. Title metadata from
              hash index / sidecar .nfo|.txt when available.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
