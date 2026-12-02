import { useEffect, useMemo, useState } from "react";
import {
  DEFAULT_GAME_METADATA_WORKER_ORIGIN,
  MedalBadge,
  emptyRaProgress,
  formatDisplayTitle,
  medalById,
  normalizeMediaUrls,
  raProgressUrl,
  type RaProgressResponse,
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
  /** Linked profiles.ra_username — enables RA progress strip when set. */
  raUsername?: string | null;
  onBack: () => void;
  onPlay: () => void;
  /** Opt-in RetroArch netplay host (allowlisted systems only). */
  onHostParty?: () => void;
  onRemove: () => void;
  onCoverChange?: (game: LocalGame) => void;
  onMedalUnlock?: (medalId: string) => void;
  /** Unlocked medal ids — Game Details only shows game-tied entries. */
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

function hideBrokenImage(el: HTMLImageElement) {
  el.style.display = "none";
  const frame = el.closest(".game-detail-shot-frame, .game-detail-shot-thumb");
  if (frame instanceof HTMLElement) {
    frame.classList.add("is-broken");
  }
}

export default function GameDetailScreen({
  game,
  userId = "",
  raUsername = null,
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
  const [failedShots, setFailedShots] = useState<Set<string>>(() => new Set());
  const [raProgress, setRaProgress] = useState<RaProgressResponse | null>(null);
  const [raBusy, setRaBusy] = useState(false);
  const [raError, setRaError] = useState<string | null>(null);

  const displayTitle = formatDisplayTitle(game.title) || game.title;
  const shots = useMemo(() => {
    const healed = normalizeMediaUrls(game.screenshotUrls, 8);
    return healed.filter((u) => !failedShots.has(u));
  }, [game.screenshotUrls, failedShots]);
  const featureShots = shots.slice(0, 2);
  const railShots = shots;
  const heroUrl = game.bannerArtUrl || game.coverArtUrl || shots[0] || null;

  /** Game-tied medals only — never system OS medals on this hub. */
  const medalIds = useMemo(() => {
    const fromProp = unlockedMedalIds?.filter(Boolean) ?? [];
    const ids = fromProp.length ? fromProp : readUnlockedIds(userId);
    return ids
      .map((id) => medalById(id))
      .filter((m): m is NonNullable<typeof m> => Boolean(m))
      .filter((m) => m.unlock_type === "game")
      .slice(0, 8)
      .map((m) => m.id);
  }, [unlockedMedalIds, userId]);

  useEffect(() => {
    if (!userId) return;
    setFavorited(isFavorite(userId, game.id));
  }, [userId, game.id]);

  useEffect(() => {
    setFailedShots(new Set());
  }, [game.id]);

  // RA user progress — only when linked + raGameId (never into medals_catalog).
  useEffect(() => {
    const user = (raUsername || "").trim();
    const raId = game.raGameId;
    if (!user || raId == null || raId <= 0) {
      setRaProgress(null);
      setRaError(null);
      setRaBusy(false);
      return;
    }
    let cancelled = false;
    setRaBusy(true);
    setRaError(null);
    const url = raProgressUrl(DEFAULT_GAME_METADATA_WORKER_ORIGIN, {
      username: user,
      raGameId: raId,
    });
    void (async () => {
      try {
        const res = await fetch(url, {
          headers: { Accept: "application/json" },
        });
        if (!res.ok) {
          if (!cancelled) {
            setRaProgress(null);
            setRaError("Could not load RA progress.");
          }
          return;
        }
        const data = (await res.json()) as RaProgressResponse & {
          error?: string;
        };
        if (cancelled) return;
        if (!data?.enriched && data?.error) {
          setRaProgress(null);
          setRaError(data.error);
          return;
        }
        setRaProgress({
          ...emptyRaProgress(),
          ...data,
          badges: Array.isArray(data.badges) ? data.badges : [],
        });
      } catch {
        if (!cancelled) {
          setRaProgress(null);
          setRaError("Could not reach RA progress.");
        }
      } finally {
        if (!cancelled) setRaBusy(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [raUsername, game.raGameId, game.id]);

  // Quiet background: cover / banner / RA / Worker metadata.
  useEffect(() => {
    const needsCover = game.customCoverOverride ? false : !game.coverArtUrl;
    const shotCount = normalizeMediaUrls(game.screenshotUrls, 8).length;
    const needs =
      needsCover ||
      !game.bannerArtUrl ||
      game.raGameId == null ||
      (!game.developer &&
        !game.publisher &&
        !game.genre &&
        !game.year &&
        !game.description) ||
      shotCount < 3;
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

  function onShotError(url: string, el: HTMLImageElement) {
    hideBrokenImage(el);
    setFailedShots((prev) => {
      if (prev.has(url)) return prev;
      const next = new Set(prev);
      next.add(url);
      return next;
    });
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

      <div className="game-hero-content game-hero-content--wide">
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
              <>
                <img
                  className="game-detail-art-blur"
                  src={game.coverArtUrl}
                  alt=""
                  aria-hidden
                />
                <img
                  className="game-detail-art-contain"
                  src={game.coverArtUrl}
                  alt=""
                />
              </>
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
            <p className="game-detail-hero-meta">
              {[
                game.year,
                game.publisher || game.developer,
                game.genre,
                game.consoleSystem,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>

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

        <div className="game-detail-body-grid">
          <div className="game-detail-body-main">
            {shots.length > 0 ? (
              <section className="game-detail-shots" aria-label="Screenshots">
                <h2 className="game-detail-section-label">Screenshots</h2>
                <div
                  className={`game-detail-shots-pair${featureShots.length < 2 ? " is-single" : ""}`}
                >
                  {featureShots.map((url, i) => (
                    <div
                      key={`feature-${url}-${i}`}
                      className="game-detail-shot-frame"
                    >
                      <p className="game-detail-shot-caption">
                        {i === 0 ? "In-Game" : "Title Screen"}
                      </p>
                      <img
                        src={url}
                        alt=""
                        onError={(e) => onShotError(url, e.currentTarget)}
                      />
                    </div>
                  ))}
                </div>
                {railShots.length > 2 ? (
                  <ul className="game-detail-shots-rail">
                    {railShots.map((url, i) => (
                      <li key={`${url}-${i}`}>
                        <div
                          className="game-detail-shot-thumb"
                          aria-label={`Screenshot ${i + 1}`}
                        >
                          <img
                            src={url}
                            alt=""
                            onError={(e) => onShotError(url, e.currentTarget)}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </section>
            ) : null}

            <section className="game-detail-overview" aria-label="Overview">
              <h2 className="game-detail-section-label">Overview</h2>
              {game.description ? (
                <p className="game-detail-synopsis game-detail-synopsis--open">
                  {game.description}
                </p>
              ) : (
                <p className="game-detail-meta-empty">No synopsis yet.</p>
              )}
            </section>
          </div>

          <aside className="game-detail-body-side">
            <section className="game-detail-card is-glass" aria-label="Game details">
              <h2 className="game-detail-section-label">Game Details</h2>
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
                    <span className="game-detail-meta-label">Release Year</span>
                    <span>{game.year}</span>
                  </li>
                ) : null}
                <li>
                  <span className="game-detail-meta-label">Playtime</span>
                  <span>{formatRelative(game.lastPlayedAt)}</span>
                </li>
              </ul>
            </section>

            {raUsername?.trim() && game.raGameId ? (
              <section
                className="game-detail-ra is-glass"
                aria-label="RetroAchievements progress"
              >
                <h2 className="game-detail-section-label">
                  RetroAchievements
                </h2>
                {raBusy && !raProgress ? (
                  <p className="game-detail-meta-empty">Loading progress…</p>
                ) : raError && !raProgress ? (
                  <p className="game-detail-meta-empty">{raError}</p>
                ) : raProgress ? (
                  <>
                    <div
                      className="game-detail-ra-progress"
                      aria-label={`${raProgress.numAwarded} of ${raProgress.numAchievements} unlocked`}
                    >
                      <p className="game-detail-ra-progress-label">
                        {raProgress.numAwarded}/{raProgress.numAchievements} ·{" "}
                        {raProgress.userCompletion ||
                          `${Math.round(raProgress.completionPercent)}%`}
                      </p>
                      <div
                        className="game-detail-ra-progress-track"
                        role="progressbar"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(raProgress.completionPercent)}
                      >
                        <div
                          className="game-detail-ra-progress-fill"
                          style={{
                            width: `${Math.max(
                              0,
                              Math.min(100, raProgress.completionPercent),
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                    {raProgress.badges.length > 0 ? (
                      <ul className="game-detail-ra-badges">
                        {raProgress.badges.slice(0, 48).map((badge) => (
                          <li
                            key={badge.id}
                            title={
                              badge.earned
                                ? `${badge.title} (+${badge.points})`
                                : `${badge.title} — locked`
                            }
                            className={
                              badge.earned
                                ? "is-earned"
                                : "is-locked"
                            }
                          >
                            <img
                              src={badge.badgeUrl}
                              alt=""
                              loading="lazy"
                              width={40}
                              height={40}
                            />
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="game-detail-meta-empty">
                        No RA badges listed for this game yet.
                      </p>
                    )}
                  </>
                ) : (
                  <p className="game-detail-meta-empty">
                    Progress unavailable.
                  </p>
                )}
              </section>
            ) : raUsername?.trim() && !game.raGameId ? (
              <section
                className="game-detail-ra is-glass"
                aria-label="RetroAchievements"
              >
                <h2 className="game-detail-section-label">
                  RetroAchievements
                </h2>
                <p className="game-detail-meta-empty">
                  No RA game id yet — metadata scan still running.
                </p>
              </section>
            ) : null}

            <section
              className="game-detail-medals is-glass"
              aria-label="Game Medals"
            >
              <h2 className="game-detail-section-label">Game Medals</h2>
              <div
                className="game-detail-medals-progress"
                aria-label={`${medalIds.length} medals earned`}
              >
                <p className="game-detail-medals-progress-label">
                  {medalIds.length} Medals Earned
                </p>
                <div
                  className="game-detail-medals-progress-track"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={Math.max(medalIds.length, 1)}
                  aria-valuenow={medalIds.length}
                >
                  <div
                    className="game-detail-medals-progress-fill"
                    style={{
                      width: medalIds.length > 0 ? "100%" : "0%",
                    }}
                  />
                </div>
              </div>
              {medalIds.length > 0 ? (
                <ul className="game-detail-medals-row">
                  {medalIds.map((id) => {
                    const medal = medalById(id);
                    if (!medal) return null;
                    return (
                      <li key={id} title={medal.title}>
                        <MedalBadge
                          medalId={medal.id}
                          iconName={medal.icon_name}
                          tier={medal.tier}
                          size={22}
                        />
                        <span className="game-detail-medal-title">
                          {medal.title}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="game-detail-meta-empty">
                  No game Medals unlocked yet
                </p>
              )}
            </section>
          </aside>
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
