import { useEffect, useMemo, useState } from "react";
import {
  MedalBadge,
  SYSTEM_MEDALS_SEED,
  formatDisplayTitle,
  medalById,
} from "@retro-gaming/shared";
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
  customCoverOverride?: boolean;
  screenshotUrls?: string[];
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
  /** Unlocked system medal ids for the hub strip. */
  unlockedMedalIds?: string[];
  busy?: boolean;
  status?: string | null;
  /** Soft 0–100 while a missing libretro core downloads. */
  coreProgress?: number | null;
};

function readUnlockedIds(userId: string): string[] {
  if (!userId || typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(`vexis.medals.unlocked.${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === "string");
  } catch {
    return [];
  }
}

export default function GameDetailScreen({
  game,
  userId = "",
  onBack,
  onPlay,
  onHostParty,
  onRemove,
  onCoverChange,
  onMedalUnlock,
  unlockedMedalIds,
  busy,
  status,
  coreProgress = null,
}: Props) {
  const [coverBusy, setCoverBusy] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [favorited, setFavorited] = useState(() =>
    userId ? isFavorite(userId, game.id) : false,
  );
  const [activeShot, setActiveShot] = useState(0);

  const displayTitle = formatDisplayTitle(game.title) || game.title;
  const shots = (game.screenshotUrls || []).filter((u) =>
    /^https?:\/\//i.test(u),
  );
  const heroUrl = game.bannerArtUrl || game.coverArtUrl || shots[0] || null;

  const medalIds = useMemo(() => {
    const fromProp = unlockedMedalIds?.filter(Boolean) ?? [];
    const ids = fromProp.length ? fromProp : readUnlockedIds(userId);
    // Prefer play-adjacent medals first, then fill from catalog order.
    const prefer = [
      "sys_favorites_5",
      "sys_party_host",
      "sys_emulator_path",
      "sys_ra_linked",
      "sys_dual_pads",
      "sys_fullscreen",
      "sys_first_boot",
    ];
    const ordered = [
      ...prefer.filter((id) => ids.includes(id)),
      ...ids.filter((id) => !prefer.includes(id)),
    ];
    return ordered.slice(0, 6);
  }, [unlockedMedalIds, userId]);

  useEffect(() => {
    if (!userId) return;
    setFavorited(isFavorite(userId, game.id));
  }, [userId, game.id]);

  useEffect(() => {
    setActiveShot(0);
  }, [game.id]);

  // Quiet background: cover / banner / RA / Worker metadata.
  useEffect(() => {
    const needsCover = game.customCoverOverride
      ? false
      : !game.coverArtUrl;
    const needs =
      needsCover ||
      !game.bannerArtUrl ||
      game.raGameId == null ||
      (!game.developer &&
        !game.publisher &&
        !game.genre &&
        !game.year &&
        !game.description) ||
      !(game.screenshotUrls && game.screenshotUrls.length);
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
    game.customCoverOverride,
    game.screenshotUrls,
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

  return (
    <div className="game-hero game-hero--cinematic animate-fade-up">
      <div
        className="game-hero-bg"
        aria-hidden
        style={heroUrl ? { backgroundImage: `url(${heroUrl})` } : undefined}
      />
      <div className="game-hero-scrim" aria-hidden />
      <div className="game-hero-vignette" aria-hidden />

      <div className="game-hero-content">
        <button
          type="button"
          className="console-ghost-btn mb-5"
          data-console-focus="detail-back"
          onClick={onBack}
        >
          ← Back
        </button>

        <div className="game-detail game-detail--hub">
          <div className="game-detail-art" aria-hidden>
            {game.coverArtUrl ? (
              <img src={game.coverArtUrl} alt="" />
            ) : (
              <div className="game-detail-placeholder">
                <span>{game.extension.toUpperCase()}</span>
                <span>{game.consoleSystem}</span>
              </div>
            )}
            {game.customCoverOverride ? (
              <span className="game-detail-art-badge">Custom cover</span>
            ) : null}
          </div>

          <div className="game-detail-copy">
            <p className="game-detail-system">{game.consoleSystem}</p>
            <h1 className="game-detail-title">{displayTitle}</h1>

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
                  {busy ? "Starting…" : "Host Party"}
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
                {game.coverArtUrl ? "Change Cover" : "Set Cover"}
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
          </div>
        </div>

        {shots.length > 0 ? (
          <section className="game-detail-shots" aria-label="Screenshots">
            <h2 className="game-detail-section-label">Screenshots</h2>
            <div className="game-detail-shots-feature">
              <img src={shots[activeShot] || shots[0]} alt="" />
            </div>
            {shots.length > 1 ? (
              <ul className="game-detail-shots-rail">
                {shots.map((url, i) => (
                  <li key={`${url}-${i}`}>
                    <button
                      type="button"
                      className={`game-detail-shot-thumb${i === activeShot ? " is-active" : ""}`}
                      data-console-focus={`detail-shot-${i}`}
                      onClick={() => setActiveShot(i)}
                      aria-label={`Screenshot ${i + 1}`}
                      aria-pressed={i === activeShot}
                    >
                      <img src={url} alt="" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        ) : null}

        <div className="game-detail-lower">
          <section className="game-detail-card" aria-label="Game details">
            <h2 className="game-detail-section-label">Details</h2>
            <ul className="game-detail-meta" aria-label="Game info">
              {game.developer ? (
                <li>
                  <span className="game-detail-meta-label">Developer</span>
                  <span>{game.developer}</span>
                </li>
              ) : null}
              {game.publisher ? (
                <li>
                  <span className="game-detail-meta-label">Publisher</span>
                  <span>{game.publisher}</span>
                </li>
              ) : null}
              {game.genre ? (
                <li>
                  <span className="game-detail-meta-label">Genre</span>
                  <span>{game.genre}</span>
                </li>
              ) : null}
              {game.year ? (
                <li>
                  <span className="game-detail-meta-label">Year</span>
                  <span>{game.year}</span>
                </li>
              ) : null}
              <li>
                <span className="game-detail-meta-label">Last played</span>
                <span>{formatRelative(game.lastPlayedAt)}</span>
              </li>
              {game.raGameId != null ? (
                <li>
                  <span className="game-detail-meta-label">RA</span>
                  <span className="font-mono">{game.raGameId}</span>
                </li>
              ) : null}
            </ul>
            {game.description ? (
              <p className="game-detail-synopsis">{game.description}</p>
            ) : (
              <p className="game-detail-meta-empty">
                Synopsis fills in when metadata is available offline or from the
                shared Worker.
              </p>
            )}
          </section>

          <section className="game-detail-medals" aria-label="Medals">
            <h2 className="game-detail-section-label">Medals</h2>
            {medalIds.length > 0 ? (
              <ul className="game-detail-medals-row">
                {medalIds.map((id) => {
                  const medal = medalById(id) ?? SYSTEM_MEDALS_SEED.find((m) => m.id === id);
                  if (!medal) return null;
                  return (
                    <li key={id} title={medal.title}>
                      <MedalBadge
                        medalId={medal.id}
                        iconName={medal.icon_name}
                        tier={medal.tier}
                        size={22}
                      />
                      <span className="game-detail-medal-title">{medal.title}</span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="game-detail-meta-empty">
                Unlock system Medals as you play, host parties, and build your
                library.
              </p>
            )}
          </section>
        </div>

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
            {game.contentMd5 && (
              <div>
                <dt>MD5</dt>
                <dd className="font-mono">{game.contentMd5}</dd>
              </div>
            )}
            {game.metadataSource && (
              <div>
                <dt>Metadata</dt>
                <dd>{game.metadataSource}</dd>
              </div>
            )}
            <div>
              <dt>Cover</dt>
              <dd>
                {game.customCoverOverride
                  ? "Custom override (auto-scan locked)"
                  : "Auto / Libretro / Worker"}
              </dd>
            </div>
          </dl>
          <div className="game-detail-advanced-actions">
            <button
              type="button"
              className="console-ghost-btn"
              data-console-focus="detail-remove"
              onClick={onRemove}
              disabled={busy}
            >
              Remove from library
            </button>
          </div>
        </details>

        <p className="console-legal-stub mt-8">
          BYO files only — Vexis does not bundle, download, or host ROMs, ISOs,
          or BIOS. Cover art: sidecar, Worker (RA / SteamGridDB / Libretro), or
          Change Cover. Manual covers are never overwritten by auto-scan.
        </p>
      </div>
    </div>
  );
}
