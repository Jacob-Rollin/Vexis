import { useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_GAME_METADATA_WORKER_ORIGIN,
  readDurableJson,
  writeDurableJson,
} from "@retro-gaming/shared";
import StoreCoverArt from "../components/StoreCoverArt";
import {
  storeSummary,
  type StoreCatalogEntry,
  type StoreDownloadKind,
} from "./StoreGameDetailScreen";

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
  developer?: string | null;
  publisher?: string | null;
  metadataSource?: string | null;
  customCoverOverride?: boolean;
};

type StoreCatalog = {
  version: number;
  phase: number;
  disclaimer?: string;
  games: StoreCatalogEntry[];
};

type InstallProgress = {
  catalogId: string;
  phase: string;
  percent?: number;
  message: string;
};

type InstallToast = {
  id: string;
  title: string;
  message: string;
};

export type StoreConsoleFilter = "all" | "nes" | "gbc" | "gba";

export const STORE_FILTERS: { id: StoreConsoleFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "nes", label: "NES" },
  { id: "gbc", label: "GB / GBC" },
  { id: "gba", label: "GBA" },
];

type Props = {
  games: LocalGame[];
  onGamesChange: (games: LocalGame[]) => void;
  onOpenDetails: (entry: StoreCatalogEntry) => void;
  onLaunchGame: (game: LocalGame) => void;
  onHint?: (text: string) => void;
  busy?: boolean;
  filterId?: StoreConsoleFilter;
  onFilterIdChange?: (id: StoreConsoleFilter) => void;
  /** Shell increments to trigger X quick Install/Play on focused card / hero. */
  quickInstallNonce?: number;
  /** Shell increments to open Details for the focused card / hero (A / Select). */
  openDetailsNonce?: number;
};

const CONSOLE_LABEL: Record<string, string> = {
  nes: "NES",
  gb: "GB",
  gbc: "GBC",
  gba: "GBA",
};

const HERO_ROTATE_MS = 8000;

function consoleLabel(id: string): string {
  return CONSOLE_LABEL[id] || id.toUpperCase();
}

/** Short creator line for cards / hero — drop parenthetical aliases. */
function creatorLabel(developer: string): string {
  return developer.replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
}

/** Player-facing featured meta: `NES • Arcade Action • Developer Damian Yerrick`. */
function featuredMetaLine(entry: StoreCatalogEntry): string {
  const system = consoleLabel(entry.console);
  const genre = (entry.genre || "Homebrew").trim();
  const developer = creatorLabel(entry.developer);
  return developer
    ? `${system} • ${genre} • Developer ${developer}`
    : `${system} • ${genre}`;
}

export function matchStoreInstalled(
  entry: StoreCatalogEntry,
  games: LocalGame[],
): LocalGame | null {
  const want = entry.romFilename.toLowerCase();
  const titleWant = entry.title.toLowerCase();
  return (
    games.find((g) =>
      g.filePath.replace(/\\/g, "/").toLowerCase().endsWith("/" + want),
    ) ||
    games.find((g) => g.filePath.split(/[/\\]/).pop()?.toLowerCase() === want) ||
    games.find((g) => g.title.toLowerCase() === titleWant) ||
    null
  );
}

function canOneClick(entry: StoreCatalogEntry): boolean {
  return (
    entry.redistributionAllowed &&
    entry.confidence === "high" &&
    Boolean(entry.downloadUrl) &&
    entry.downloadKind !== "itch_click"
  );
}

/**
 * Prefer Store catalog cover so Library / Store / details stay aligned.
 * Custom library overrides still win when present as https art.
 */
function resolveCoverUrl(
  entry: StoreCatalogEntry,
  installed: LocalGame | null,
): string | null {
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

function progressWidth(p: InstallProgress | null): number {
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

const STORE_CATALOG_NS = "storeCatalog";

function normalizeCatalog(data: StoreCatalog): StoreCatalog {
  return {
    ...data,
    games: data.games.map((g) => ({
      ...g,
      downloadKind: (g.downloadKind || "direct_rom") as StoreDownloadKind,
    })),
  };
}

function readCachedCatalog(): StoreCatalog | null {
  const cached = readDurableJson<StoreCatalog>(STORE_CATALOG_NS);
  if (cached && Array.isArray(cached.games) && cached.games.length) {
    return normalizeCatalog(cached);
  }
  return null;
}

async function fetchCatalogNetwork(): Promise<StoreCatalog> {
  const origins = [
    DEFAULT_GAME_METADATA_WORKER_ORIGIN,
    "", // bundled desktop public/
  ];
  for (const origin of origins) {
    const url = origin
      ? `${origin.replace(/\/$/, "")}/store-catalog.json`
      : "/store-catalog.json";
    try {
      const res = await fetch(url, { headers: { Accept: "application/json" } });
      if (!res.ok) continue;
      const data = (await res.json()) as StoreCatalog;
      if (data && Array.isArray(data.games)) {
        return normalizeCatalog(data);
      }
    } catch {
      /* try next */
    }
  }
  throw new Error("Could not load Store catalog.");
}

export function cycleStoreFilter(
  current: StoreConsoleFilter,
  direction: -1 | 1,
): StoreConsoleFilter {
  const idx = STORE_FILTERS.findIndex((f) => f.id === current);
  const i = idx >= 0 ? idx : 0;
  const next =
    (i + direction + STORE_FILTERS.length) % STORE_FILTERS.length;
  return STORE_FILTERS[next]!.id;
}

export default function StoreScreen({
  games,
  onGamesChange,
  onOpenDetails,
  onLaunchGame,
  onHint,
  busy,
  filterId,
  onFilterIdChange,
  quickInstallNonce = 0,
  openDetailsNonce = 0,
}: Props) {
  const [catalog, setCatalog] = useState<StoreCatalog | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [localFilter, setLocalFilter] = useState<StoreConsoleFilter>("all");
  const filter = filterId ?? localFilter;
  const setFilter = (id: StoreConsoleFilter) => {
    onFilterIdChange?.(id);
    if (filterId == null) setLocalFilter(id);
  };
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [heroIndex, setHeroIndex] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [pinnedHeroId, setPinnedHeroId] = useState<string | null>(null);
  const [installingId, setInstallingId] = useState<string | null>(null);
  const [progress, setProgress] = useState<InstallProgress | null>(null);
  const [toast, setToast] = useState<InstallToast | null>(null);
  const toastTimer = useRef<number | null>(null);
  const lastQuickNonce = useRef(0);
  const lastDetailsNonce = useRef(0);

  useEffect(() => {
    let cancelled = false;
    const focusFirst = (data: StoreCatalog) => {
      const first =
        data.games.find((g) => g.featured && canOneClick(g)) ??
        data.games.find((g) => canOneClick(g)) ??
        data.games[0] ??
        null;
      if (first) setFocusedId((prev) => prev ?? first.id);
    };
    // Durable first paint — Store entries are static legal catalog blobs.
    const cached = readCachedCatalog();
    if (cached) {
      setCatalog(cached);
      setError(null);
      focusFirst(cached);
    }
    void (async () => {
      try {
        const data = await fetchCatalogNetwork();
        writeDurableJson(STORE_CATALOG_NS, data);
        if (!cancelled) {
          setCatalog(data);
          setError(null);
          focusFirst(data);
        }
      } catch (err) {
        if (!cancelled && !cached) {
          setError(
            err instanceof Error ? err.message : "Store catalog unavailable.",
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const unsub = window.retroConsole?.store?.onInstallProgress((payload) => {
      setProgress(payload);
    });
    return () => {
      unsub?.();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimer.current != null) window.clearTimeout(toastTimer.current);
    };
  }, []);

  function showInstalledToast(title: string) {
    if (toastTimer.current != null) window.clearTimeout(toastTimer.current);
    setToast({
      id: `store-installed-${Date.now()}`,
      title,
      message: "Installed — now in Library",
    });
    toastTimer.current = window.setTimeout(() => {
      setToast(null);
      toastTimer.current = null;
    }, 10000);
  }

  const phase1 = useMemo(
    () =>
      (catalog?.games ?? []).filter(
        (g) =>
          g.phase === 1 &&
          g.redistributionAllowed &&
          g.confidence === "high" &&
          canOneClick(g),
      ),
    [catalog],
  );

  const featuredPool = useMemo(() => {
    const marked = phase1.filter((g) => g.featured);
    return marked.length > 0 ? marked : phase1;
  }, [phase1]);

  const filtered = useMemo(() => {
    if (filter === "all") return phase1;
    if (filter === "gbc") {
      return phase1.filter((g) => g.console === "gbc" || g.console === "gb");
    }
    return phase1.filter((g) => g.console === filter);
  }, [phase1, filter]);

  // Auto-rotate featured installable titles (pause while installing / user pin).
  useEffect(() => {
    if (heroPaused || installingId || featuredPool.length < 2) return;
    const id = window.setInterval(() => {
      setHeroIndex((i) => (i + 1) % featuredPool.length);
    }, HERO_ROTATE_MS);
    return () => window.clearInterval(id);
  }, [heroPaused, installingId, featuredPool.length]);

  // Keep heroIndex in range when catalog / pool changes.
  useEffect(() => {
    if (featuredPool.length === 0) return;
    setHeroIndex((i) => i % featuredPool.length);
  }, [featuredPool.length]);

  const rotated =
    featuredPool.length > 0
      ? featuredPool[heroIndex % featuredPool.length]
      : null;

  // Grid/CTA focus pins the hero; otherwise show the rotator.
  const featured =
    (pinnedHeroId ? phase1.find((g) => g.id === pinnedHeroId) : null) ||
    rotated ||
    filtered[0] ||
    null;

  const featuredInstalled = featured
    ? matchStoreInstalled(featured, games)
    : null;
  const featuredCover = featured
    ? resolveCoverUrl(featured, featuredInstalled)
    : null;
  /** Cinematic backdrop: SGDB hero / screenshot first, then box art. */
  const featuredBackdrop =
    (featured?.bannerUrl || "").trim() ||
    (featured?.screenshotUrls?.[0] || "").trim() ||
    (featured?.screenshotUrl || "").trim() ||
    featuredCover;
  const featuredSummary = featured ? storeSummary(featured) : "";

  function pinHero(entryId: string) {
    setFocusedId(entryId);
    setPinnedHeroId(entryId);
    setHeroPaused(true);
    const idx = featuredPool.findIndex((g) => g.id === entryId);
    if (idx >= 0) setHeroIndex(idx);
  }

  function resumeHeroRotation() {
    setPinnedHeroId(null);
    setHeroPaused(false);
  }

  async function quickInstall(entry: StoreCatalogEntry) {
    const installed = matchStoreInstalled(entry, games);
    if (installed) {
      onLaunchGame(installed);
      return;
    }

    setInstallingId(entry.id);
    pinHero(entry.id);
    setProgress({
      catalogId: entry.id,
      phase: "downloading",
      percent: 0,
      message: `Downloading ${entry.title}…`,
    });
    try {
      const result = await window.retroConsole?.store?.installGame(entry);
      if (!result) {
        onHint?.("Store install unavailable.");
        return;
      }
      if (result.ok) {
        onGamesChange(result.games);
        onHint?.(`${entry.title} installed`);
        setProgress({
          catalogId: entry.id,
          phase: "ready",
          percent: 100,
          message: `${entry.title} installed`,
        });
        showInstalledToast(entry.title);
        window.setTimeout(() => {
          setProgress((cur) =>
            cur?.catalogId === entry.id && cur.phase === "ready" ? null : cur,
          );
        }, 1600);
      } else {
        onHint?.(result.message || "Install failed.");
        setProgress({
          catalogId: entry.id,
          phase: "error",
          message: result.message,
        });
      }
    } finally {
      setInstallingId(null);
      resumeHeroRotation();
    }
  }

  function resolveFocusedStoreEntry(): StoreCatalogEntry | null {
    const focused = document.querySelector<HTMLElement>(
      '.store-bpm [data-console-focus].is-focused, .store-bpm [data-console-focus]:focus-visible',
    );
    const focusId = focused?.getAttribute("data-console-focus") || "";
    let entryId: string | null = null;
    if (focusId.startsWith("store-card-")) {
      entryId = focusId.slice("store-card-".length);
    } else if (
      focusId === "store-hero-primary" ||
      focusId === "store-hero-details"
    ) {
      entryId = featured?.id ?? null;
    } else if (focusedId) {
      entryId = focusedId;
    } else {
      entryId = featured?.id ?? null;
    }
    if (!entryId) return null;
    return phase1.find((g) => g.id === entryId) ?? null;
  }

  // X Install/Play — shell bumps nonce when Store owns the pad.
  useEffect(() => {
    if (!quickInstallNonce || quickInstallNonce === lastQuickNonce.current) {
      return;
    }
    lastQuickNonce.current = quickInstallNonce;
    if (busy || installingId) return;
    const entry = resolveFocusedStoreEntry();
    if (!entry) return;
    void quickInstall(entry);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional nonce trigger
  }, [quickInstallNonce]);

  // A / Select Details — shell bumps nonce when Store owns the pad.
  useEffect(() => {
    if (!openDetailsNonce || openDetailsNonce === lastDetailsNonce.current) {
      return;
    }
    lastDetailsNonce.current = openDetailsNonce;
    const entry = resolveFocusedStoreEntry();
    if (!entry) return;
    onOpenDetails(entry);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional nonce trigger
  }, [openDetailsNonce]);

  const heroProgress =
    featured && progress?.catalogId === featured.id ? progress : null;
  const heroInstalling = featured != null && installingId === featured.id;
  const heroShowProgress =
    heroProgress != null &&
    (heroInstalling ||
      heroProgress.phase === "ready" ||
      heroProgress.phase === "error" ||
      heroProgress.phase === "downloading" ||
      heroProgress.phase === "extracting" ||
      heroProgress.phase === "registering");

  return (
    <div className="store-bpm screen-pad animate-fade-up">
      <div className="store-bpm-ambient" aria-hidden />
      <div className="store-bpm-scrim" aria-hidden />

      <div className="store-bpm-content">
        <div className="store-xbox-head">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.22em] text-console-muted">
              Store
            </p>
            <h1 className="mt-1 font-display text-3xl font-semibold">
              Free starter games
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-console-muted">
              Curated indie &amp; classic homebrew titles — 100% free.
            </p>
          </div>
        </div>

        {error ? (
          <div className="console-empty mt-8">
            <p className="font-display text-lg">Store unavailable</p>
            <p className="mt-2 text-sm text-console-muted">{error}</p>
          </div>
        ) : (
          <div className="store-scroll" data-console-scroll-y>
            {featured ? (
              <section
                className="store-hero store-hero--cinematic"
                onMouseEnter={() => setHeroPaused(true)}
                onMouseLeave={() => {
                  if (!installingId) resumeHeroRotation();
                }}
              >
                <div className="store-hero-bg" aria-hidden>
                  {/* Single painted art layer — never dual-decode + filter:blur. */}
                  {featuredBackdrop ? (
                    <img
                      key={featuredBackdrop}
                      className="store-hero-backdrop"
                      src={featuredBackdrop}
                      alt=""
                      decoding="async"
                    />
                  ) : (
                    <div className="store-hero-art-wash is-active store-hero-art-wash--empty" />
                  )}
                  <div className="store-hero-scrim" />
                </div>

                <div className="store-hero-copy">
                  <p className="store-hero-kicker">Featured · Free</p>
                  <h2 className="store-hero-title">{featured.title}</h2>
                  <p className="store-hero-meta">
                    {featuredMetaLine(featured)}
                  </p>
                  {featuredSummary ? (
                    <p className="store-hero-blurb">{featuredSummary}</p>
                  ) : null}
                  {heroShowProgress && heroProgress ? (
                    <div className="store-progress" aria-live="polite">
                      <div className="store-progress-bar">
                        <span
                          style={{
                            width: `${progressWidth(heroProgress)}%`,
                          }}
                        />
                      </div>
                      <p className="store-progress-label">
                        {heroProgress.phase === "ready"
                          ? `${featured.title} installed`
                          : heroProgress.percent != null
                            ? `${heroProgress.message}`.includes("%")
                              ? heroProgress.message
                              : `${heroProgress.message} ${heroProgress.percent}%`
                            : heroProgress.message}
                      </p>
                    </div>
                  ) : null}
                  <div className="store-hero-actions">
                    <button
                      type="button"
                      className="console-cta home-hero-pill console-focusable"
                      data-console-focus="store-hero-primary"
                      disabled={busy || installingId === featured.id}
                      onFocus={() => {
                        pinHero(featured.id);
                      }}
                      onClick={() => void quickInstall(featured)}
                    >
                      {featuredInstalled
                        ? "Play"
                        : installingId === featured.id
                          ? heroProgress?.percent != null
                            ? `Installing ${heroProgress.percent}%`
                            : "Installing…"
                          : "Install"}
                    </button>
                    <button
                      type="button"
                      className="home-hero-pill home-hero-pill--glass console-focusable"
                      data-console-focus="store-hero-details"
                      onFocus={() => pinHero(featured.id)}
                      onClick={() => onOpenDetails(featured)}
                    >
                      Details
                    </button>
                    {featuredInstalled ? (
                      <span className="store-badge is-installed">
                        Installed ✓
                      </span>
                    ) : (
                      <span className="store-badge is-free">Free</span>
                    )}
                  </div>
                  {featuredPool.length > 1 ? (
                    <div
                      className="store-hero-dots"
                      role="tablist"
                      aria-label="Featured rotation"
                    >
                      {featuredPool.map((g, i) => (
                        <button
                          key={g.id}
                          type="button"
                          role="tab"
                          aria-selected={
                            (pinnedHeroId
                              ? pinnedHeroId === g.id
                              : heroIndex % featuredPool.length === i)
                          }
                          className={`store-hero-dot ${
                            (pinnedHeroId
                              ? pinnedHeroId === g.id
                              : heroIndex % featuredPool.length === i)
                              ? "is-active"
                              : ""
                          }`}
                          onClick={() => {
                            setHeroIndex(i);
                            pinHero(g.id);
                          }}
                          aria-label={`Feature ${g.title}`}
                        />
                      ))}
                    </div>
                  ) : null}
                </div>
              </section>
            ) : null}

            <div
              className="store-filters"
              role="tablist"
              aria-label="Console filters"
            >
              <span className="store-filter-hint" aria-hidden>
                LT
              </span>
              {STORE_FILTERS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={filter === tab.id}
                  className={`store-filter-chip${
                    filter === tab.id ? " is-active" : ""
                  }`}
                  data-console-focus={`store-filter-${tab.id}`}
                  tabIndex={-1}
                  onClick={() => setFilter(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
              <span className="store-filter-hint" aria-hidden>
                RT
              </span>
            </div>

            <div className="store-grid">
              {filtered.map((entry) => {
                const installed = matchStoreInstalled(entry, games);
                const installing = installingId === entry.id;
                const cardProgress =
                  progress?.catalogId === entry.id ? progress : null;
                const cover = resolveCoverUrl(entry, installed);
                const showCardProgress =
                  cardProgress != null &&
                  (installing ||
                    cardProgress.phase === "ready" ||
                    cardProgress.phase === "downloading" ||
                    cardProgress.phase === "extracting" ||
                    cardProgress.phase === "registering");
                const isInstalled =
                  Boolean(installed) || cardProgress?.phase === "ready";
                return (
                  <div key={entry.id} className="store-card-cell">
                    <button
                      type="button"
                      className={`store-card console-focusable ${
                        focusedId === entry.id ? "is-focused" : ""
                      }`}
                      data-console-focus={`store-card-${entry.id}`}
                      data-store-entry-id={entry.id}
                      onFocus={() => {
                        setFocusedId(entry.id);
                        pinHero(entry.id);
                      }}
                      onMouseEnter={() => {
                        setFocusedId(entry.id);
                        pinHero(entry.id);
                      }}
                      onMouseLeave={() => {
                        if (!installingId) resumeHeroRotation();
                      }}
                      onClick={() => onOpenDetails(entry)}
                      disabled={busy || installing}
                    >
                      <span className="store-card-art" aria-hidden>
                        <StoreCoverArt
                          title={entry.title}
                          consoleId={entry.console}
                          consoleLabel={consoleLabel(entry.console)}
                          coverUrl={cover}
                        />
                        <span className="store-card-sheen" aria-hidden />
                        <span className="store-card-console">
                          {consoleLabel(entry.console)}
                        </span>
                        <span
                          className={`store-card-status ${
                            isInstalled ? "is-installed" : "is-free"
                          }`}
                        >
                          {isInstalled ? "Installed ✓" : "FREE"}
                        </span>
                        {showCardProgress && cardProgress ? (
                          <span className="store-card-progress-overlay">
                            <span className="store-card-progress-bar">
                              <span
                                style={{
                                  width: `${progressWidth(cardProgress)}%`,
                                }}
                              />
                            </span>
                            <span className="store-card-progress">
                              {cardProgress.phase === "ready"
                                ? "Done"
                                : cardProgress.percent != null
                                  ? `${cardProgress.percent}%`
                                  : "…"}
                            </span>
                          </span>
                        ) : null}
                      </span>
                      <span className="store-card-caption">
                        <span className="store-card-title">{entry.title}</span>
                        <span className="store-card-creator">
                          {creatorLabel(entry.developer)}
                        </span>
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {toast ? (
        <div className="store-install-toast" role="status" aria-live="polite">
          <p className="store-install-toast-kicker">Installed</p>
          <p className="store-install-toast-title">{toast.title}</p>
          <p className="store-install-toast-body">{toast.message}</p>
        </div>
      ) : null}
    </div>
  );
}
