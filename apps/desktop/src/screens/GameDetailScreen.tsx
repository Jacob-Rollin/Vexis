import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation } from "convex/react";
import {
  DEFAULT_GAME_METADATA_WORKER_ORIGIN,
  MedalBadge,
  displayConsoleSystem,
  formatDisplayTitle,
  markAwardedThisSession,
  medalById,
  normalizeMediaUrls,
  orderGameDetailShots,
  persistLocalUnlockedMedal,
  fetchRaProgressCached,
  getProgressSnapshot,
  inferRaHashCompatibilityFromMd5,
  readRaProgressLastGood,
  GAME_DETAIL_RA_MEDALS_EVENT,
  raAwardKeyForAchievement,
  raMedalIdForAchievement,
  type RaProgressResponse,
} from "@retro-gaming/shared";
import { api } from "../../../../convex/_generated/api";
import CoverArtImage from "../components/CoverArtImage";
import { formatBytes, formatRelative } from "../lib/format";
import { getAppwrite } from "../lib/appwrite";
import { isFavorite, toggleFavoriteAndSync } from "../lib/favorites";
import {
  displayCoverUrl,
  displayLocalBannerUrl,
  isLocalCachedArtUrl,
  isStoreLibraryGame,
} from "../lib/gameCover";
import {
  formatGamePlayHours,
  getGamePlaySeconds,
} from "../lib/gamePlaytimeLocal";
import {
  forgetGameCover,
  readGameStaticCache,
  writeGameStaticCache,
} from "../lib/gameStaticCache";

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
  /** True title-screen asset for Highlights TITLE badges (not SGDB heroes). */
  titleScreenUrl?: string | null;
  raGameId?: number | null;
  raHashCompatibility?:
    | "compatible"
    | "incompatible"
    | "untested"
    | "patch-required"
    | null;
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
  /** Resume into Guide save slot 0–2 (A on Save States tile). */
  onResumeSlot?: (slot: number) => void;
  /** Opt-in RetroArch netplay host (allowlisted systems only). */
  onHostParty?: () => void;
  onRemove: () => void;
  /** Store/homebrew installed titles — primary Uninstall (same as Store details). */
  onUninstall?: () => void;
  onCoverChange?: (game: LocalGame) => void;
  onMedalUnlock?: (medalId: string) => void;
  /** Jump to Profile to link RetroAchievements. */
  onOpenProfile?: () => void;
  /** Unlocked medal ids — Game Details only shows game-tied entries. */
  unlockedMedalIds?: string[];
  busy?: boolean;
  status?: string | null;
  /** Soft 0–100 while a missing libretro core downloads. */
  coreProgress?: number | null;
  /**
   * Highlights fullscreen open/close — shell re-harvests (MO off) and stamps
   * shot leave-off so B returns pad to the thumb, not a dead lightbox target.
   */
  onShotLightboxChange?: (open: boolean, shotFocusId: string | null) => void;
  /** Hardcore resume warn open/close — shell snaps pad to Yes. */
  onHardcoreWarnChange?: (open: boolean) => void;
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

function metaValue(value: string | null | undefined): string {
  const v = (value || "").trim();
  return v || "—";
}

export default function GameDetailScreen({
  game,
  userId = "",
  raUsername = null,
  onBack,
  onPlay,
  onResumeSlot,
  onHostParty,
  onRemove,
  onUninstall,
  onCoverChange,
  onMedalUnlock,
  onOpenProfile,
  unlockedMedalIds,
  busy,
  status,
  coreProgress = null,
  onShotLightboxChange,
  onHardcoreWarnChange,
}: Props) {
  const [coverBusy, setCoverBusy] = useState(false);
  const coverUrl = displayCoverUrl(game);
  const storeTitle = Boolean(onUninstall) || isStoreLibraryGame(game);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [favorited, setFavorited] = useState(() =>
    userId ? isFavorite(userId, game.id) : false,
  );
  const [saveSlots, setSaveSlots] = useState<
    Array<{
      slot: number;
      exists: boolean;
      mtimeMs: number | null;
      thumbDataUrl?: string | null;
    }>
  >([]);
  const [pendingResumeSlot, setPendingResumeSlot] = useState<number | null>(
    null,
  );
  const [hardcoreArmed, setHardcoreArmed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const slots = await window.retroConsole?.library?.listStateSlots?.(
        game.filePath,
      );
      if (!cancelled && slots) setSaveSlots(slots);
      try {
        // SoT: DesktopSettings.hardcoreMode (not ra-credentials alone).
        const settings = await window.retroConsole?.settings?.get?.();
        if (!cancelled) {
          setHardcoreArmed(settings?.hardcoreMode !== false);
        }
      } catch {
        if (!cancelled) setHardcoreArmed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [game.filePath, game.id, game.lastPlayedAt]);

  async function setHardcoreMode(next: boolean) {
    try {
      const settings = await window.retroConsole?.settings?.set?.({
        hardcoreMode: next,
      });
      setHardcoreArmed(settings?.hardcoreMode !== false);
    } catch {
      setHardcoreArmed(next);
    }
  }

  function formatSlotStamp(mtimeMs: number | null): string {
    if (mtimeMs == null) return "Ready";
    try {
      return new Date(mtimeMs).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      });
    } catch {
      return "Saved";
    }
  }

  function requestResume(slot: number) {
    if (busy || !onResumeSlot) return;
    const info = saveSlots.find((s) => s.slot === slot);
    if (!info?.exists) return;
    if (hardcoreArmed) {
      setPendingResumeSlot(slot);
      onHardcoreWarnChange?.(true);
      return;
    }
    onResumeSlot(slot);
  }

  function clearPendingResume() {
    setPendingResumeSlot(null);
    onHardcoreWarnChange?.(false);
  }
  const [failedShots, setFailedShots] = useState<Set<string>>(() => new Set());
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [raProgress, setRaProgress] = useState<RaProgressResponse | null>(null);
  const [raBusy, setRaBusy] = useState(false);
  const [focusedBadgeId, setFocusedBadgeId] = useState<number | null>(null);
  const importRaBatch = useMutation(api.medals.importRaHardcoreBatch);
  // Stable mutation handle — identity churn must not re-fire the progress effect.
  const importRaBatchRef = useRef(importRaBatch);
  importRaBatchRef.current = importRaBatch;
  /** One Convex heal per Details open (raGameId+user); blocks import storms. */
  const raHealKeyRef = useRef<string | null>(null);

  const displayTitle = formatDisplayTitle(game.title) || game.title;
  const systemLabel = displayConsoleSystem(game);
  // Merge durable client cache so cold scrapes that landed on disk/cache still
  // paint DETAILS / screenshots when the in-memory row is briefly thin.
  const cachedStatic = readGameStaticCache(game.id);
  const effectiveDeveloper =
    game.developer || cachedStatic?.developer || null;
  const effectivePublisher =
    game.publisher || cachedStatic?.publisher || null;
  const effectiveGenre = game.genre || cachedStatic?.genre || null;
  const effectiveYear = game.year || cachedStatic?.year || null;
  const effectiveShots =
    game.screenshotUrls?.length
      ? game.screenshotUrls
      : cachedStatic?.screenshotUrls ?? undefined;
  const gallery = useMemo(() => {
    // Only pass real title-screen URLs as hints — never SGDB heroes/banners.
    const ordered = orderGameDetailShots(
      effectiveShots,
      [game.titleScreenUrl],
      8,
    );
    const alive = (u: string) => !failedShots.has(u);
    const feature = ordered.feature.filter(alive);
    const rail = ordered.rail.filter(alive);
    const titleUrl =
      ordered.titleUrl && alive(ordered.titleUrl) ? ordered.titleUrl : null;
    const gameplayUrl =
      ordered.gameplayUrl && alive(ordered.gameplayUrl)
        ? ordered.gameplayUrl
        : null;
    return {
      shots: [...feature, ...rail],
      featureShots: feature,
      railShots: rail,
      titleUrl,
      gameplayUrl,
    };
  }, [effectiveShots, game.titleScreenUrl, failedShots]);
  const { shots, featureShots, railShots } = gallery;

  // Header hero — prefer local banner/title/cover (single layer, no blur).
  // Details open is intentional; still avoid https dual-decode thrash.
  // Pre-0.2.95 banner path — not micro-cover wash (RGU-458).
  const heroUrl = useMemo(() => {
    const localBanner = displayLocalBannerUrl(game);
    if (localBanner) return localBanner;
    const titleCandidate =
      gallery.titleUrl || game.titleScreenUrl || null;
    if (titleCandidate && isLocalCachedArtUrl(titleCandidate)) {
      return titleCandidate;
    }
    const banner = (game.bannerArtUrl || "").trim();
    if (banner && isLocalCachedArtUrl(banner)) return banner;
    if (coverUrl && isLocalCachedArtUrl(coverUrl)) return coverUrl;
    // Soft fallbacks already decoded elsewhere on this screen (cover / shots).
    if (titleCandidate) return titleCandidate;
    if (coverUrl) return coverUrl;
    return null;
  }, [game.id, game.bannerArtUrl, game.titleScreenUrl, gallery.titleUrl, coverUrl]);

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

  const raLinked = Boolean(raUsername?.trim());
  const raHashCompatibility =
    game.raHashCompatibility ??
    inferRaHashCompatibilityFromMd5(game.contentMd5 ?? null);
  const raUnlocked = raProgress?.numAwarded ?? 0;
  const raTotal = raProgress?.numAchievements ?? 0;
  const raPercent =
    raProgress != null
      ? Math.max(0, Math.min(100, raProgress.completionPercent))
      : 0;

  useEffect(() => {
    if (!userId) return;
    setFavorited(isFavorite(userId, game.id));
  }, [userId, game.id]);

  useEffect(() => {
    setFailedShots(new Set());
    setLightboxIndex(null);
    setFocusedBadgeId(null);
  }, [game.id]);

  useEffect(() => {
    const badges = raProgress?.badges ?? [];
    const first = badges[0];
    if (!first) {
      setFocusedBadgeId(null);
      return;
    }
    setFocusedBadgeId((prev) =>
      prev != null && badges.some((b) => b.id === prev) ? prev : first.id,
    );
  }, [raProgress]);

  // RA unlock progress — stale-while-revalidate: paint durable last-good
  // immediately (icons + unlock state), then revalidate. Soft-fail / rate-limit
  // keeps last-good — never flip to Progress unavailable after a good paint.
  // Do NOT depend on the mutation identity — that re-fired fetch+import storms.
  useEffect(() => {
    const user = (raUsername || "").trim();
    const raIdRaw = game.raGameId;
    const raId =
      typeof raIdRaw === "number" ? raIdRaw : Number(raIdRaw);
    if (!user || !Number.isFinite(raId) || raId <= 0) {
      setRaProgress(null);
      setRaBusy(false);
      raHealKeyRef.current = null;
      return;
    }
    const req = { username: user, raGameId: raId };
    const seed = readRaProgressLastGood(req);
    if (seed) setRaProgress(seed);

    const playedRecently = (() => {
      const raw = game.lastPlayedAt;
      if (!raw) return false;
      const t = Date.parse(raw);
      if (!Number.isFinite(t)) return false;
      return Date.now() - t < 30 * 60 * 1000;
    })();
    // Fresh after recent play so hardcore unlocks (e.g. Zach / MMPR) land in
    // Convex; otherwise prefer last-good to avoid Worker storms.
    const wantFresh = !seed || playedRecently;
    const healKey = `${user}:${raId}:${game.id}:${wantFresh ? "fresh" : "swr"}`;
    let cancelled = false;
    setRaBusy(!seed);
    void (async () => {
      try {
        const data = await fetchRaProgressCached(
          DEFAULT_GAME_METADATA_WORKER_ORIGIN,
          {
            username: user,
            raGameId: raId,
            fresh: wantFresh || undefined,
          },
        );
        if (cancelled) return;
        if (data) setRaProgress(data);
        // Soft-fail with no seed → stay null (Progress unavailable). With seed,
        // fetchRaProgressCached already returned last-good.

        // Heal Convex medals from progress payload — prior hardcore unlocks
        // import without re-play (award_key dedupes alreadyHad).
        // Free-tier: skip the mutation entirely when every hardcore row is
        // already in the local progress / unlocked snapshot (#272 server noop
        // still billed a function call + N reads).
        const healFrom = data ?? seed;
        if (!healFrom || !userId) return;
        if (raHealKeyRef.current === healKey) return;
        raHealKeyRef.current = healKey;
        const known = new Set(getProgressSnapshot()?.unlockedIds ?? []);
        const items = (healFrom.badges || [])
          .filter((b) => b.earnedHardcore && Number(b.id) > 0)
          .filter((b) => !known.has(raMedalIdForAchievement(b.id)))
          .slice(0, 40)
          .map((b) => ({
            achievementId: Math.floor(Number(b.id)),
            title: b.title || `Achievement ${b.id}`,
            description: b.description || undefined,
            points: b.points || 0,
            badgeUrl: b.badgeUrl || null,
            gameId: game.remoteGameId ?? game.id,
            hardcore: true as const,
          }));
        if (!items.length) return;
        const sync = await importRaBatchRef.current({ items }).catch(() => null);
        if (cancelled || !sync) {
          // Allow retry on next open if this attempt failed.
          if (!cancelled) raHealKeyRef.current = null;
          return;
        }
        for (const item of items) {
          const medalId = raMedalIdForAchievement(item.achievementId);
          markAwardedThisSession(
            userId,
            medalId,
            raAwardKeyForAchievement(item.achievementId, true),
          );
          persistLocalUnlockedMedal(userId, medalId);
        }
      } catch {
        // Keep last-good paint — do not wipe on flaky RA/Worker.
      } finally {
        if (!cancelled) setRaBusy(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // remoteGameId / title only feed the import payload — read from render
    // closure; do not re-fetch when scrape patches those fields.
  }, [raUsername, game.raGameId, game.id, game.lastPlayedAt, userId]);

  // Mid-play RA awards (MedalRuntime) — refresh badge grid while Details is open.
  const [raRefreshNonce, setRaRefreshNonce] = useState(0);
  useEffect(() => {
    const onAward = (ev: Event) => {
      const detail = (ev as CustomEvent<{ harvestOnly?: boolean }>).detail;
      if (detail?.harvestOnly) return;
      setRaRefreshNonce((n) => n + 1);
    };
    window.addEventListener(GAME_DETAIL_RA_MEDALS_EVENT, onAward);
    return () =>
      window.removeEventListener(GAME_DETAIL_RA_MEDALS_EVENT, onAward);
  }, []);

  // Re-fetch when mid-play awards bump the refresh nonce (keep last-good paint).
  useEffect(() => {
    if (!raRefreshNonce) return;
    const user = (raUsername || "").trim();
    const raIdRaw = game.raGameId;
    const raId =
      typeof raIdRaw === "number" ? raIdRaw : Number(raIdRaw);
    if (!user || !Number.isFinite(raId) || raId <= 0) return;
    let cancelled = false;
    void (async () => {
      const data = await fetchRaProgressCached(
        DEFAULT_GAME_METADATA_WORKER_ORIGIN,
        { username: user, raGameId: raId, fresh: true },
      ).catch(() => null);
      if (!cancelled && data) setRaProgress(data);
    })();
    return () => {
      cancelled = true;
    };
  }, [raRefreshNonce, raUsername, game.raGameId]);

  // Async RA badge grid — force pad/mouse harvest (shell MO is off).
  useEffect(() => {
    if (!raProgress?.badges?.length) return;
    let cancelled = false;
    const kick = () => {
      if (cancelled) return;
      // Harvest-only — avoid re-entering the refresh listener loop.
      window.dispatchEvent(
        new CustomEvent(GAME_DETAIL_RA_MEDALS_EVENT, {
          detail: { harvestOnly: true },
        }),
      );
    };
    requestAnimationFrame(() => requestAnimationFrame(kick));
    return () => {
      cancelled = true;
    };
  }, [raProgress?.badges?.length, game.id]);

  // Persist static details locally so Home/Library/Details reopen without scrape.
  useEffect(() => {
    writeGameStaticCache({
      gameId: game.id,
      title: game.title,
      coverUrl,
      bannerUrl: game.bannerArtUrl || game.bannerRemoteUrl || null,
      developer: game.developer,
      publisher: game.publisher,
      genre: game.genre,
      year: game.year,
      description: game.description,
      raGameId: game.raGameId,
      screenshotUrls: game.screenshotUrls ?? null,
    });
  }, [
    game.id,
    game.title,
    coverUrl,
    game.bannerArtUrl,
    game.bannerRemoteUrl,
    game.developer,
    game.publisher,
    game.genre,
    game.year,
    game.description,
    game.raGameId,
    game.screenshotUrls,
  ]);

  // Quiet background scrape only when static fields are still missing after
  // durable client cache — never re-eat Worker for known games.
  useEffect(() => {
    const cached = readGameStaticCache(game.id);
    const effectiveCover =
      coverUrl || cached?.coverUrl || null;
    const effectiveBanner =
      game.bannerArtUrl || cached?.bannerUrl || null;
    const effectiveRa =
      game.raGameId != null && game.raGameId > 0
        ? game.raGameId
        : cached?.raGameId ?? null;
    const hasMeta = Boolean(
      game.developer ||
        game.publisher ||
        game.genre ||
        game.year ||
        game.description ||
        cached?.developer ||
        cached?.publisher ||
        cached?.genre ||
        cached?.year ||
        cached?.description,
    );
    const shotCount = normalizeMediaUrls(
      game.screenshotUrls?.length
        ? game.screenshotUrls
        : cached?.screenshotUrls,
      8,
    ).length;
    const needsCover = game.customCoverOverride ? false : !effectiveCover;
    const needs =
      needsCover ||
      !effectiveBanner ||
      effectiveRa == null ||
      !hasMeta ||
      shotCount < 3;
    if (!needs) return;
    void window.retroConsole?.library?.queueScrape?.({
      id: game.id,
      filePath: game.filePath,
      contentSha1: game.contentSha1,
      contentCrc32: game.contentCrc32,
      contentMd5: game.contentMd5,
      consoleSystem: game.consoleSystem,
      title: game.title,
    });
  }, [
    game.id,
    game.filePath,
    game.contentSha1,
    game.contentCrc32,
    game.contentMd5,
    game.consoleSystem,
    game.title,
    coverUrl,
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

  async function resetCover() {
    if (!game.customCoverOverride) return;
    setCoverBusy(true);
    try {
      const result =
        await window.retroConsole?.library?.clearCustomCover?.(game.id);
      if (result?.ok && result.game) {
        forgetGameCover(game.id);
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

  function focusIdForShotIndex(index: number): string {
    const url = shots[index];
    if (url) {
      const featureIdx = featureShots.indexOf(url);
      if (featureIdx >= 0) return `detail-shot-${featureIdx}`;
    }
    return `detail-shot-rail-${index}`;
  }

  function openShot(index: number) {
    if (index < 0 || index >= shots.length) return;
    const shotFocusId = focusIdForShotIndex(index);
    onShotLightboxChange?.(true, shotFocusId);
    setLightboxIndex(index);
  }

  function closeLightbox() {
    onShotLightboxChange?.(false, null);
    setLightboxIndex(null);
  }

  function stepLightbox(delta: number) {
    if (lightboxIndex == null || shots.length === 0) return;
    const next = (lightboxIndex + delta + shots.length) % shots.length;
    setLightboxIndex(next);
  }

  const focusWhenOpen = (id: string) =>
    lightboxIndex == null ? { "data-console-focus": id } : {};

  const detailFields = [
    { label: "Developer", value: metaValue(effectiveDeveloper) },
    { label: "Publisher", value: metaValue(effectivePublisher) },
    { label: "Release", value: metaValue(effectiveYear) },
    { label: "Genre", value: metaValue(effectiveGenre) },
  ] as const;

  const focusedBadge =
    focusedBadgeId != null
      ? (raProgress?.badges.find((b) => b.id === focusedBadgeId) ?? null)
      : null;

  return (
    // Cinematic enter only — do not also apply animate-fade-up (double paint tax
    // on every Home/Library Details open → back → next game cycle).
    <div className="game-hero game-hero--cinematic">
      {heroUrl ? (
        <img
          className="game-hero-bg absolute inset-x-0 top-0 h-[440px] w-full object-cover object-center opacity-45"
          src={heroUrl}
          alt=""
          aria-hidden
          decoding="async"
        />
      ) : (
        <div
          className="game-hero-bg game-hero-bg--wash absolute inset-x-0 top-0 h-[440px] w-full"
          aria-hidden
        />
      )}
      <div
        className="game-hero-scrim absolute inset-x-0 top-0 h-[440px] bg-gradient-to-t from-[#09090B] via-[#09090B]/60 to-[#09090B]/25"
        aria-hidden
      />
      <div className="game-hero-vignette" aria-hidden />

      <div className="game-hero-content game-hero-content--wide">
        <header className="game-detail-page-head">
          <button
            type="button"
            className="game-detail-back console-focusable"
            {...focusWhenOpen("detail-back")}
            onClick={onBack}
          >
            ← Back
          </button>
          <p className="game-detail-eyebrow">Game Details</p>
        </header>

        <div className="game-detail game-detail--hub">
          <div className="game-detail-art" aria-hidden>
            {coverUrl ? (
              <CoverArtImage
                src={coverUrl}
                bleedClassName="game-detail-art-blur cover-letterbox-bleed"
                imgClassName="game-detail-art-contain"
              />
            ) : (
              <div className="game-detail-placeholder">
                <span>{game.extension.toUpperCase()}</span>
                <span>{systemLabel}</span>
              </div>
            )}
            {game.customCoverOverride ? (
              <span className="game-detail-art-badge">Custom cover</span>
            ) : null}
          </div>

          <div className="game-detail-copy">
            <p className="game-detail-system">{systemLabel}</p>
            <h1 className="game-detail-title">{displayTitle}</h1>
            <p className="game-detail-hero-meta">
              {[
                effectiveYear,
                effectivePublisher || effectiveDeveloper,
                effectiveGenre,
                systemLabel,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>

            <div className="game-detail-actions">
              <button
                type="button"
                className="console-cta game-detail-cta"
                {...focusWhenOpen("detail-play")}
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
                  className="game-detail-cta game-detail-cta-pill h-11 px-5 rounded-xl bg-[#16161D]/90 border border-white/15 text-xs font-semibold text-slate-200"
                  {...focusWhenOpen("detail-host-party")}
                  onClick={() => {
                    if (busy) return;
                    onHostParty();
                  }}
                  aria-busy={busy || undefined}
                  title="Launch with RetroArch netplay host (relay) so friends can join"
                >
                  {busy ? "Starting…" : "Host Co-Op"}
                </button>
              ) : null}
              {storeTitle && onUninstall ? (
                <button
                  type="button"
                  className="game-detail-cta game-detail-cta-pill h-11 px-5 rounded-xl bg-[#16161D]/90 border border-white/15 text-xs font-semibold text-slate-200"
                  {...focusWhenOpen("detail-uninstall")}
                  onClick={() => {
                    if (busy) return;
                    onUninstall();
                  }}
                  disabled={busy}
                >
                  Uninstall
                </button>
              ) : null}
              <button
                type="button"
                className={`game-detail-cta game-detail-cta-pill h-11 px-5 rounded-xl bg-[#16161D]/90 border border-white/15 text-xs font-semibold text-slate-200${favorited ? " is-favorited" : ""}`}
                {...focusWhenOpen("detail-favorite")}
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
                className="game-detail-cta game-detail-cta-pill h-11 px-5 rounded-xl bg-[#16161D]/90 border border-white/15 text-xs font-semibold text-slate-200"
                {...focusWhenOpen("detail-cover")}
                onClick={() => {
                  if (game.customCoverOverride) void resetCover();
                  else void setCover();
                }}
                disabled={busy || coverBusy}
                title={
                  game.customCoverOverride
                    ? "Clear custom cover and restore scrape / Store art"
                    : undefined
                }
              >
                {game.customCoverOverride
                  ? "Clear Cover"
                  : coverUrl
                    ? "Change Cover"
                    : "Set Cover"}
              </button>
            </div>

            <div className="game-detail-save-states" aria-label="Quick-Resume">
              <div className="game-detail-save-states-head">
                <div>
                  <p className="game-detail-save-states-title">Quick-Resume</p>
                  <p className="game-detail-save-states-hint">
                    A loads that slot · Guide Save stays available in both modes
                  </p>
                </div>
                <button
                  type="button"
                  className={`game-detail-mode-pill${hardcoreArmed ? " is-hardcore" : " is-casual"}`}
                  {...focusWhenOpen("detail-hardcore-mode-pill")}
                  aria-pressed={hardcoreArmed}
                  disabled={busy}
                  onClick={() => void setHardcoreMode(!hardcoreArmed)}
                  title="Toggle RetroAchievements Hardcore Mode"
                >
                  {hardcoreArmed
                    ? "Hardcore Mode: ON"
                    : "Casual Mode: Save States Active"}
                </button>
              </div>
              <div className="game-detail-save-states-row">
                {([0, 1, 2] as const).map((slot) => {
                  const info = saveSlots.find((s) => s.slot === slot);
                  const filled = Boolean(info?.exists);
                  return (
                    <button
                      key={`save-slot-${slot}`}
                      type="button"
                      className={`game-detail-save-slot${filled ? " is-filled" : " is-empty"}${
                        filled && hardcoreArmed ? " is-hardcore-locked" : ""
                      }`}
                      {...focusWhenOpen(`detail-save-slot-${slot}`)}
                      disabled={busy || !filled || !onResumeSlot}
                      onClick={() => requestResume(slot)}
                      title={
                        filled
                          ? hardcoreArmed
                            ? `Slot ${slot + 1} · Hardcore Locked — confirm to load`
                            : `Resume slot ${slot + 1}`
                          : `Slot ${slot + 1} empty`
                      }
                    >
                      <span className="game-detail-save-slot-thumb" aria-hidden>
                        {filled && info?.thumbDataUrl ? (
                          <img src={info.thumbDataUrl} alt="" />
                        ) : (
                          <span>{filled ? "Save" : "Empty"}</span>
                        )}
                        {filled && hardcoreArmed ? (
                          <span className="game-detail-save-slot-lock">
                            Hardcore Locked
                          </span>
                        ) : null}
                      </span>
                      <span className="game-detail-save-slot-label">
                        Slot {slot + 1}
                      </span>
                      <span className="game-detail-save-slot-meta">
                        {filled
                          ? formatSlotStamp(info?.mtimeMs ?? null)
                          : "No save"}
                      </span>
                    </button>
                  );
                })}
              </div>
              {pendingResumeSlot != null ? (
                <div
                  className="game-detail-hardcore-warn"
                  role="alertdialog"
                  aria-label="Switch to Casual and load?"
                >
                  <p>
                    Loading a Save State disables Hardcore Mode for this session
                    (standard achievements still unlock). Switch to Casual &amp;
                    Load?
                  </p>
                  <div className="game-detail-hardcore-warn-actions">
                    <button
                      type="button"
                      className="console-cta"
                      {...focusWhenOpen("detail-hardcore-yes")}
                      onClick={() => {
                        const slot = pendingResumeSlot;
                        clearPendingResume();
                        void (async () => {
                          // Persist Casual globally + force this Play softcore
                          // (session override) so appendconfig cannot race.
                          await setHardcoreMode(false);
                          if (slot != null) onResumeSlot?.(slot);
                        })();
                      }}
                    >
                      Switch &amp; Load
                    </button>
                    <button
                      type="button"
                      className="console-ghost-btn"
                      {...focusWhenOpen("detail-hardcore-no")}
                      onClick={() => clearPendingResume()}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : null}
            </div>


            <p className="game-detail-ready" aria-live="polite">
              {(() => {
                const raw = status?.trim() || "";
                // Never show RetroArch argv success spam under Play.
                const isLaunchSpam = /^launched\b/i.test(raw);
                if (busy && (!raw || isLaunchSpam)) return "Starting…";
                if (raw && !isLaunchSpam) return raw;
                return `${systemLabel} • Ready to Launch`;
              })()}
            </p>

            {(busy || coreProgress != null) && coreProgress != null ? (
              <div className="mt-3" role="status">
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
              </div>
            ) : null}
          </div>

          <aside className="game-detail-hub-side">
            <section
              className="game-detail-card is-glass"
              aria-label="Game details"
            >
              <h2 className="game-detail-section-label">Details</h2>
              <ul
                className="game-detail-meta game-detail-meta--stack"
                aria-label="Game info"
              >
                {detailFields.map((field) => (
                  <li key={field.label}>
                    <span className="game-detail-meta-label">
                      {field.label}
                    </span>
                    <span className="game-detail-meta-value">{field.value}</span>
                  </li>
                ))}
                <li>
                  <span className="game-detail-meta-label">System</span>
                  <span className="game-detail-meta-value">{systemLabel}</span>
                </li>
                <li>
                  <span className="game-detail-meta-label">Last Played</span>
                  <span className="game-detail-meta-value">
                    {formatRelative(game.lastPlayedAt)}
                  </span>
                </li>
                {userId
                  ? (() => {
                      const hoursLabel = formatGamePlayHours(
                        getGamePlaySeconds(userId, game),
                      );
                      if (!hoursLabel) return null;
                      return (
                        <li>
                          <span className="game-detail-meta-label">
                            Time Played
                          </span>
                          <span className="game-detail-meta-value">
                            {hoursLabel}
                          </span>
                        </li>
                      );
                    })()
                  : null}
              </ul>
            </section>
          </aside>
        </div>

        <div className="game-detail-body-grid">
          <div className="game-detail-body-main">
            {shots.length > 0 ? (
              <section className="game-detail-shots" aria-label="Media">
                <h2 className="game-detail-section-label">Media</h2>
                <div
                  className={`game-detail-shots-pair${featureShots.length < 2 ? " is-single" : ""}`}
                >
                  {featureShots.map((url, i) => {
                    const label =
                      gallery.titleUrl && url === gallery.titleUrl
                        ? "Title"
                        : "Gameplay";
                    const shotIndex = shots.indexOf(url);
                    return (
                      <button
                        key={`feature-${url}-${i}`}
                        type="button"
                        className="game-detail-shot-frame"
                        {...focusWhenOpen(`detail-shot-${i}`)}
                        onClick={() =>
                          openShot(shotIndex >= 0 ? shotIndex : i)
                        }
                        aria-label={`${label} screenshot — open fullscreen`}
                      >
                        <span className="game-detail-shot-caption">
                          {label}
                        </span>
                        <img
                          src={url}
                          alt=""
                          decoding="async"
                          onError={(e) => onShotError(url, e.currentTarget)}
                        />
                      </button>
                    );
                  })}
                </div>
                {railShots.length > 0 ? (
                  <ul className="game-detail-shots-rail">
                    {railShots.map((url) => {
                      const shotIndex = shots.indexOf(url);
                      return (
                        <li key={`rail-${url}`}>
                          <button
                            type="button"
                            className="game-detail-shot-thumb"
                            {...focusWhenOpen(
                              `detail-shot-rail-${shotIndex}`,
                            )}
                            onClick={() => openShot(shotIndex)}
                            aria-label={`Screenshot ${shotIndex + 1} — open fullscreen`}
                          >
                            <img
                              src={url}
                              alt=""
                              decoding="async"
                              loading="lazy"
                              onError={(e) =>
                                onShotError(url, e.currentTarget)
                              }
                            />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
                <p className="game-detail-shot-hint">
                  D-pad to browse · A fullscreen
                </p>
              </section>
            ) : (
              <section
                className="game-detail-console-banner"
                aria-label={`${systemLabel} media`}
              >
                <div className="game-detail-console-banner-art" />
                <div className="game-detail-console-banner-scrim" aria-hidden />
                <div className="game-detail-console-banner-copy">
                  <p className="game-detail-console-banner-kicker">Console</p>
                  <p className="game-detail-console-banner-system">
                    {systemLabel}
                  </p>
                  <p className="game-detail-console-banner-meta">
                    {normalizeMediaUrls(effectiveShots, 8).length > 0
                      ? "Screenshots could not be loaded"
                      : effectiveDeveloper ||
                          effectivePublisher ||
                          effectiveGenre ||
                          effectiveYear ||
                          game.raGameId != null
                        ? "No screenshots available for this title"
                        : "Screenshots appear here when metadata finishes scanning"}
                  </p>
                </div>
              </section>
            )}

            <details
              className="game-detail-advanced"
              open={advancedOpen}
              onToggle={(e) =>
                setAdvancedOpen((e.target as HTMLDetailsElement).open)
              }
            >
              <summary
                {...focusWhenOpen("detail-advanced")}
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
                  {...focusWhenOpen("detail-remove")}
                  onClick={onRemove}
                  disabled={busy}
                >
                  Remove from library
                </button>
              </div>
            </details>
          </div>

          <aside className="game-detail-body-side">
            <section
              className="game-detail-medals is-glass"
              aria-label="Game Medals"
            >
              <h2 className="game-detail-section-label">Game Medals</h2>

              {/* Any game: Connect mapped a canonical set but this dump’s hash
                  is untested / incompatible / patch-required (not KI-only). */}
              {game.raGameId &&
              raHashCompatibility &&
              raHashCompatibility !== "compatible" ? (
                <p className="game-detail-medals-hash-warn" role="status">
                  {raHashCompatibility === "untested"
                    ? "This ROM dump is untested on RetroAchievements — medals won’t unlock. Use a linked/compatible dump for this game."
                    : raHashCompatibility === "patch-required"
                      ? "This ROM needs a patch before RetroAchievements medals can unlock."
                      : "This ROM is incompatible with RetroAchievements — medals won’t unlock on this dump."}
                </p>
              ) : null}

              {raLinked ? (
                <>
                  <div
                    className="game-detail-medals-progress"
                    aria-label={
                      raProgress
                        ? `${raUnlocked} of ${raTotal} unlocked`
                        : raBusy
                          ? "Loading RetroAchievements progress"
                          : "RetroAchievements progress"
                    }
                  >
                    <p className="game-detail-medals-progress-label">
                      {raProgress
                        ? `Progress: ${Math.round(raPercent)}% (${raUnlocked}/${raTotal} Unlocked)`
                        : raBusy
                          ? "Loading progress…"
                          : game.raGameId
                            ? "Progress unavailable"
                            : "Matching RA game…"}
                    </p>
                    <div
                      className="game-detail-medals-progress-track"
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(raPercent)}
                    >
                      <div
                        className="game-detail-medals-progress-fill"
                        style={{ width: `${raPercent}%` }}
                      />
                    </div>
                  </div>
                  {raProgress && raProgress.badges.length > 0 ? (
                    <ul className="game-detail-ra-badges" aria-label="Medal grid">
                      {/* Cap focusable badge tiles — 48 imgs on open froze the
                          Home/Library Details cycle after RA progress returned. */}
                      {raProgress.badges.slice(0, 24).map((badge, i) => (
                        <li
                          key={badge.id}
                          className={badge.earned ? "is-earned" : "is-locked"}
                        >
                          <button
                            type="button"
                            className="game-detail-ra-badge-btn"
                            {...focusWhenOpen(`detail-ra-badge-${i}`)}
                            onFocus={() => setFocusedBadgeId(badge.id)}
                            onPointerEnter={() => setFocusedBadgeId(badge.id)}
                            aria-label={
                              badge.earned
                                ? `${badge.title}, unlocked, +${badge.points} VX`
                                : `${badge.title}, locked, +${badge.points} VX`
                            }
                          >
                            <img
                              src={badge.badgeUrl}
                              alt=""
                              decoding="async"
                              loading="lazy"
                              width={40}
                              height={40}
                              onError={(e) => {
                                const cover = coverUrl;
                                const el = e.currentTarget;
                                if (
                                  cover &&
                                  el.dataset.coverFallback !== "1"
                                ) {
                                  el.dataset.coverFallback = "1";
                                  el.src = cover;
                                  return;
                                }
                                el.style.visibility = "hidden";
                              }}
                            />
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </>
              ) : (
                <div className="game-detail-ra-cta">
                  <p className="game-detail-meta-empty game-detail-meta-empty--flush">
                    Link RetroAchievements on Profile to track unlocks here.
                  </p>
                  {onOpenProfile ? (
                    <button
                      type="button"
                      className="console-ghost-btn"
                      {...focusWhenOpen("detail-link-ra")}
                      onClick={onOpenProfile}
                    >
                      Link RA on Profile
                    </button>
                  ) : null}
                </div>
              )}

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
              ) : null}

              {focusedBadge ? (
                <div className="game-detail-medal-focus" aria-live="polite">
                  <p className="game-detail-medal-focus-title">
                    {focusedBadge.title}
                  </p>
                  {focusedBadge.description ? (
                    <p className="game-detail-medal-focus-desc">
                      {focusedBadge.description}
                    </p>
                  ) : null}
                  <p className="game-detail-medal-focus-vx">
                    +{focusedBadge.points} VX
                  </p>
                </div>
              ) : null}
            </section>
          </aside>
        </div>
      </div>

      {lightboxIndex != null && shots[lightboxIndex] ? (
        <div
          className="game-detail-lightbox"
          data-shot-lightbox
          role="dialog"
          aria-modal="true"
          aria-label="Screenshot fullscreen"
        >
          <button
            type="button"
            className="game-detail-lightbox-backdrop"
            aria-label="Close screenshot"
            onClick={closeLightbox}
          />
          <div className="game-detail-lightbox-stage">
            <button
              type="button"
              className="console-ghost-btn game-detail-lightbox-nav"
              data-console-focus="detail-shot-prev"
              onClick={() => stepLightbox(-1)}
              disabled={shots.length < 2}
            >
              ←
            </button>
            <img
              className="game-detail-lightbox-img"
              src={shots[lightboxIndex]}
              alt=""
            />
            <button
              type="button"
              className="console-ghost-btn game-detail-lightbox-nav"
              data-console-focus="detail-shot-next"
              onClick={() => stepLightbox(1)}
              disabled={shots.length < 2}
            >
              →
            </button>
          </div>
          <div className="game-detail-lightbox-bar">
            <p className="game-detail-lightbox-count">
              {lightboxIndex + 1} / {shots.length}
            </p>
            <button
              type="button"
              className="console-ghost-btn"
              data-console-focus="detail-shot-close"
              onClick={closeLightbox}
            >
              Close
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
