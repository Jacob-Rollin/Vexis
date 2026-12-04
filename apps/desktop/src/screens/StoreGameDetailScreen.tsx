import { useEffect, useMemo, useState } from "react";
import {
  isNetplayAllowlistedSystem,
  isTitleScreenAssetUrl,
  orderGameDetailShots,
} from "@retro-gaming/shared";
import StoreCoverArt, {
  StoreCoverFallback,
} from "../components/StoreCoverArt";
import { formatBytes } from "../lib/format";

export type StoreDownloadKind =
  | "github_release"
  | "direct_zip"
  | "direct_rom"
  | "itch_click"
  | "build_from_source";

export type StoreCatalogEntry = {
  id: string;
  title: string;
  console: string;
  developer: string;
  publisher?: string;
  license: string;
  licenseUrl?: string | null;
  attribution?: string | null;
  projectUrl?: string | null;
  downloadUrl: string | null;
  downloadKind: StoreDownloadKind;
  romFilename: string;
  extractRomPath?: string | null;
  redistributionAllowed: boolean;
  coverUrl?: string | null;
  featured?: boolean;
  genre?: string | null;
  blurb?: string | null;
  summary?: string | null;
  screenshotUrl?: string | null;
  screenshotUrls?: string[] | null;
  fileSize?: number | null;
  confidence: string;
  phase: number;
};

type LocalGame = {
  id: string;
  title: string;
  filePath: string;
  extension: string;
  consoleSystem: string;
  fileSize: number;
  coverArtUrl: string | null;
  coverRemoteUrl?: string | null;
  bannerArtUrl?: string | null;
  bannerRemoteUrl?: string | null;
  screenshotUrls?: string[];
  customCoverOverride?: boolean;
  metadataSource?: string | null;
};

export type StoreInstallProgress = {
  catalogId: string;
  phase: string;
  percent?: number;
  message: string;
};

type Props = {
  entry: StoreCatalogEntry;
  installed: LocalGame | null;
  onBack: () => void;
  onInstall: () => void;
  onPlay: () => void;
  onHostParty?: () => void;
  onUninstall?: () => void;
  installing?: boolean;
  progress?: StoreInstallProgress | null;
  busy?: boolean;
  status?: string | null;
};

const CONSOLE_LABEL: Record<string, string> = {
  nes: "NES",
  gb: "GB",
  gbc: "GBC",
  gba: "GBA",
};

function consoleLabel(id: string): string {
  return CONSOLE_LABEL[id] || id.toUpperCase();
}

function metaValue(value: string | null | undefined): string {
  const v = (value || "").trim();
  return v || "—";
}

/** Player-facing summary — never raw license / attribution strings. */
export function storeSummary(entry: StoreCatalogEntry): string {
  let raw = (entry.summary || entry.blurb || "").trim();
  if (!raw) return "";
  // Drop trailing license tags (e.g. "… — MIT." / "… (GPL-3.0)").
  raw = raw
    .replace(
      /\s*[—–-]\s*(AGPL|GPL|LGPL|MIT|MPL|CC0|CC BY|zlib|Public Domain|Author-binary)[^\s.]*\.?\s*$/i,
      "",
    )
    .trim();
  // Drop lines that are basically a license SPDX / attribution dump.
  if (
    /^(AGPL|GPL|LGPL|MIT|MPL|CC0|CC BY|zlib|Public Domain|Author-binary)/i.test(
      raw,
    ) &&
    raw.length < 48
  ) {
    return "";
  }
  return raw;
}

function progressWidth(p: StoreInstallProgress | null | undefined): number {
  if (!p) return 8;
  if (p.phase === "ready") return 100;
  if (p.phase === "extracting" || p.phase === "registering") {
    return Math.max(88, p.percent ?? 90);
  }
  if (typeof p.percent === "number" && Number.isFinite(p.percent)) {
    return Math.max(4, Math.min(99, p.percent));
  }
  return 12;
}

function resolveCover(
  entry: StoreCatalogEntry,
  installed: LocalGame | null,
): string | null {
  // Catalog cover is the source of truth for Store titles (unless custom).
  if (installed?.customCoverOverride) {
    return (
      installed.coverRemoteUrl ||
      installed.coverArtUrl ||
      entry.coverUrl ||
      null
    );
  }
  return (
    entry.coverUrl ||
    installed?.coverRemoteUrl ||
    installed?.coverArtUrl ||
    null
  );
}

export default function StoreGameDetailScreen({
  entry,
  installed,
  onBack,
  onInstall,
  onPlay,
  onHostParty,
  onUninstall,
  installing = false,
  progress = null,
  busy,
  status,
}: Props) {
  const [heroFailed, setHeroFailed] = useState(false);
  const [shotFailed, setShotFailed] = useState<Set<string>>(() => new Set());

  const systemLabel = consoleLabel(entry.console);
  const coverUrl = resolveCover(entry, installed);
  const summary = storeSummary(entry);

  const gallery = useMemo(() => {
    const fromEntry = [
      ...(entry.screenshotUrls || []),
      entry.screenshotUrl || "",
    ].filter(Boolean) as string[];
    const fromInstalled = installed?.screenshotUrls || [];
    const merged = [...fromEntry, ...fromInstalled].filter(Boolean) as string[];
    const titleHints = merged.filter((u) => isTitleScreenAssetUrl(u));
    const ordered = orderGameDetailShots(merged, titleHints, 4);
    const alive = (u: string) => !shotFailed.has(u);
    const feature = ordered.feature.filter(alive);
    const rail = ordered.rail.filter(alive);
    return {
      shots: [...feature, ...rail],
      featureShots: feature,
      titleUrl:
        ordered.titleUrl && alive(ordered.titleUrl) ? ordered.titleUrl : null,
    };
  }, [
    entry.screenshotUrl,
    entry.screenshotUrls,
    installed?.screenshotUrls,
    shotFailed,
  ]);
  const { shots, featureShots } = gallery;

  const heroUrl =
    (!heroFailed &&
      (shots[0] ||
        installed?.bannerArtUrl ||
        installed?.bannerRemoteUrl ||
        coverUrl)) ||
    null;

  useEffect(() => {
    setHeroFailed(false);
    setShotFailed(new Set());
  }, [entry.id]);

  const showProgress =
    progress != null &&
    progress.catalogId === entry.id &&
    (installing ||
      progress.phase === "ready" ||
      progress.phase === "error" ||
      progress.phase === "downloading" ||
      progress.phase === "extracting" ||
      progress.phase === "registering");

  const canHost =
    Boolean(installed) &&
    Boolean(onHostParty) &&
    isNetplayAllowlistedSystem(installed!.consoleSystem || entry.console);

  const fileSizeLabel = installed
    ? formatBytes(installed.fileSize)
    : entry.fileSize != null
      ? formatBytes(entry.fileSize)
      : "—";

  const detailFields = [
    { label: "Developer", value: metaValue(entry.developer) },
    { label: "Console", value: systemLabel },
    { label: "Genre", value: metaValue(entry.genre) },
    { label: "File Size", value: fileSizeLabel },
  ] as const;

  return (
    <div className="game-hero game-hero--cinematic animate-fade-up store-game-detail">
      {heroUrl ? (
        <img
          className="game-hero-bg absolute inset-x-0 top-0 h-[440px] w-full object-cover object-center opacity-45"
          src={heroUrl}
          alt=""
          aria-hidden
          decoding="async"
          onError={() => setHeroFailed(true)}
        />
      ) : (
        <div
          className="game-hero-bg absolute inset-x-0 top-0 h-[440px] w-full store-game-detail-hero-fallback"
          aria-hidden
        />
      )}
      <div
        className="game-hero-scrim absolute inset-x-0 top-0 h-[440px] bg-gradient-to-t from-[#09090B] via-[#09090B]/60 to-[#09090B]/25"
        aria-hidden
      />
      <div className="game-hero-vignette" aria-hidden />

      <div className="game-hero-content game-hero-content--wide">
        <button
          type="button"
          className="console-ghost-btn mb-5"
          data-console-focus="store-detail-back"
          onClick={onBack}
        >
          ← Back
        </button>

        <div className="game-detail game-detail--hub">
          <div className="game-detail-art" aria-hidden>
            {coverUrl ? (
              <StoreCoverArt
                title={entry.title}
                consoleId={entry.console}
                consoleLabel={systemLabel}
                coverUrl={coverUrl}
                blurClassName="game-detail-art-blur"
                imgClassName="game-detail-art-contain"
              />
            ) : (
              <StoreCoverFallback
                title={entry.title}
                consoleLabel={systemLabel}
                className="store-cover-fallback--detail"
              />
            )}
          </div>

          <div className="game-detail-copy">
            <p className="game-detail-system">{systemLabel}</p>
            <h1 className="game-detail-title">{entry.title}</h1>
            <p className="game-detail-hero-meta">
              {[
                entry.genre,
                entry.developer
                  ? `Developer ${entry.developer}`
                  : null,
                systemLabel,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {summary ? (
              <p className="store-game-detail-summary">{summary}</p>
            ) : null}

            <div className="game-detail-actions">
              {!installed ? (
                <button
                  type="button"
                  className="console-cta game-detail-cta"
                  data-console-focus="store-detail-primary"
                  disabled={busy || installing}
                  onClick={() => {
                    if (busy || installing) return;
                    onInstall();
                  }}
                  aria-busy={installing || undefined}
                >
                  {installing
                    ? progress?.percent != null
                      ? `Installing ${progress.percent}%`
                      : "Installing…"
                    : "Install Free"}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="console-cta game-detail-cta"
                    data-console-focus="store-detail-primary"
                    disabled={busy}
                    onClick={() => {
                      if (busy) return;
                      onPlay();
                    }}
                    aria-busy={busy || undefined}
                  >
                    {busy ? "Starting…" : "Play"}
                  </button>
                  {canHost ? (
                    <button
                      type="button"
                      className="game-detail-cta game-detail-cta-pill h-11 px-5 rounded-xl bg-[#16161D]/90 border border-white/15 text-xs font-semibold text-slate-200"
                      data-console-focus="store-detail-host"
                      disabled={busy}
                      onClick={() => {
                        if (busy || !onHostParty) return;
                        onHostParty();
                      }}
                      title="Launch with RetroArch netplay host (relay) so friends can join"
                    >
                      {busy ? "Starting…" : "Host Co-Op"}
                    </button>
                  ) : null}
                  {onUninstall ? (
                    <button
                      type="button"
                      className="game-detail-cta game-detail-cta-pill h-11 px-5 rounded-xl bg-[#16161D]/90 border border-white/15 text-xs font-semibold text-slate-200"
                      data-console-focus="store-detail-uninstall"
                      disabled={busy || installing}
                      onClick={onUninstall}
                    >
                      Uninstall
                    </button>
                  ) : null}
                </>
              )}
            </div>

            {showProgress && progress ? (
              <div className="store-progress mt-3" aria-live="polite">
                <div className="store-progress-bar">
                  <span style={{ width: `${progressWidth(progress)}%` }} />
                </div>
                <p className="store-progress-label">
                  {progress.phase === "ready"
                    ? `${entry.title} installed`
                    : progress.message}
                </p>
              </div>
            ) : busy || status?.trim() || installed ? (
              <p className="game-detail-ready" aria-live="polite">
                {(() => {
                  const raw = status?.trim() || "";
                  const isLaunchSpam = /^launched\b/i.test(raw);
                  if (busy && (!raw || isLaunchSpam)) return "Starting…";
                  if (raw && !isLaunchSpam) return raw;
                  return `${systemLabel} • Ready to Launch`;
                })()}
              </p>
            ) : null}
          </div>
        </div>

        <div className="game-detail-body-grid">
          <div className="game-detail-body-main">
            {shots.length > 0 ? (
              <section className="game-detail-shots" aria-label="Highlights">
                <h2 className="game-detail-section-label">Highlights</h2>
                <div
                  className={`game-detail-shots-pair${featureShots.length < 2 ? " is-single" : ""}`}
                >
                  {featureShots.map((url, i) => {
                    const label =
                      gallery.titleUrl && url === gallery.titleUrl
                        ? "Title"
                        : "Gameplay";
                    return (
                      <div
                        key={`store-shot-${url}-${i}`}
                        className="game-detail-shot-frame"
                      >
                        <span className="game-detail-shot-caption">
                          {label}
                        </span>
                        <img
                          src={url}
                          alt=""
                          decoding="async"
                          loading="lazy"
                          onError={() =>
                            setShotFailed((prev) => {
                              if (prev.has(url)) return prev;
                              const next = new Set(prev);
                              next.add(url);
                              return next;
                            })
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              </section>
            ) : (
              <section
                className="game-detail-console-banner"
                aria-label="Artwork"
              >
                <div className="game-detail-console-banner-art store-game-detail-banner-empty">
                  <StoreCoverFallback
                    title={entry.title}
                    consoleLabel={systemLabel}
                  />
                </div>
                <div className="game-detail-console-banner-scrim" aria-hidden />
                <div className="game-detail-console-banner-copy">
                  <p className="game-detail-console-banner-kicker">Store</p>
                  <p className="game-detail-console-banner-system">
                    {systemLabel}
                  </p>
                  <p className="game-detail-console-banner-meta">
                    Cover art unavailable — using console box-art fallback
                  </p>
                </div>
              </section>
            )}
          </div>

          <aside className="game-detail-body-side">
            <section
              className="game-detail-card is-glass"
              aria-label="Game details"
            >
              <h2 className="game-detail-section-label">Details</h2>
              <ul
                className="game-detail-meta game-detail-meta--grid"
                aria-label="Game info"
              >
                {detailFields.map((field) => (
                  <li key={field.label}>
                    <span className="game-detail-meta-label">{field.label}</span>
                    <span>{field.value}</span>
                  </li>
                ))}
                <li>
                  <span className="game-detail-meta-label">License</span>
                  <span
                    className="store-license-badge store-license-badge--inline"
                    title={entry.license}
                  >
                    {metaValue(entry.license)}
                  </span>
                </li>
              </ul>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
