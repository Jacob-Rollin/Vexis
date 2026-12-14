import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
} from "react";
import { useConvexAuth, useMutation } from "convex/react";
import {
  MedalToast,
  collectRaHardcoreUnlocks,
  getProgressSnapshot,
  isNightOwlLocalHour,
  isProgressServerHydrated,
  markAwardedThisSession,
  GAME_DETAIL_RA_MEDALS_EVENT,
  medalById,
  medalEntryFromRaHardcoreItem,
  isRetiredSystemMedal,
  persistLocalUnlockedMedal,
  raAwardKeyForAchievement,
  raMedalIdForAchievement,
  readLocalPlayStreak,
  readLocalUnlockedMedals,
  seedProgressFromLocalCache,
  subscribeProgress,
  synthesizeRaMedalEntry,
  synthesizeRaMedalStub,
  useMedalUnlock,
  EMPTY_KONAMI_PAD,
  sampleKonamiPad,
  stepKonamiKey,
  stepKonamiPadEvent,
  konamiPadEvent,
  type AwardMedalResult,
  type AuthSession,
  type KonamiPadHeld,
  type MedalCatalogEntry,
} from "@retro-gaming/shared";
import { api } from "../../../../convex/_generated/api";
import { getAppwrite } from "../lib/appwrite";
import { listFavorites } from "../lib/favorites";
import { notifyInGameMedalUnlock } from "../lib/inGameMedalNotify";
import {
  getPlayStats,
  medalIdsForLibrary,
  medalIdsForPlayStats,
} from "../lib/medalProgressLocal";
import { pushLocalNotification } from "../lib/notifications";

function countHardcoreTrophies(userId: string): number {
  const local = readLocalUnlockedMedals(userId);
  const snap = getProgressSnapshot();
  const ids = new Set<string>(local);
  if (snap?.userId === userId) {
    for (const id of snap.unlockedIds) ids.add(id);
  }
  let n = 0;
  for (const id of ids) {
    if (/^ra-\d+$/i.test(id)) n += 1;
  }
  return n;
}

function medalIdsForHardcoreCount(count: number): string[] {
  const ids: string[] = [];
  if (count >= 1) ids.push("sys_ra_first_blood");
  if (count >= 10) ids.push("sys_ra_hunter_10");
  if (count >= 50) ids.push("sys_ra_hunter_50");
  return ids;
}

function medalIdsForPins(pinned: string[] | null | undefined): string[] {
  const pins = (pinned ?? []).filter(
    (id) => Boolean(id) && !String(id).startsWith("bounty-"),
  );
  const ids: string[] = [];
  if (pins.length >= 1) ids.push("sys_pin_first");
  if (pins.length >= 3) ids.push("sys_showcase_full");
  return ids;
}

function toAwardResult(raw: {
  ok: boolean;
  awarded: boolean;
  alreadyHad: boolean;
  medalId: string;
  medal: MedalCatalogEntry | null;
  vx_score: number;
  sync_level: number;
  pioneer: {
    awarded: boolean;
    alreadyHad: boolean;
    medalId: string;
  } | null;
  error?: string;
}): AwardMedalResult {
  return {
    ok: raw.ok,
    awarded: raw.awarded,
    alreadyHad: raw.alreadyHad,
    medalId: raw.medalId,
    medal: raw.medal,
    vx_score: raw.vx_score,
    sync_level: raw.sync_level,
    pioneer: raw.pioneer
      ? {
          awarded: raw.pioneer.awarded,
          alreadyHad: raw.pioneer.alreadyHad,
          medalId: raw.pioneer.medalId,
          medal: null,
        }
      : null,
    error: raw.error,
  };
}

export type MedalCelebrateOpts = {
  vx_score?: number;
  sync_level?: number;
  medal?: MedalCatalogEntry | null;
  gameTitle?: string | null;
  /** RA CDN badge URL / BadgeName — Friends Notifications icon. */
  badgeUrl?: string | null;
};

function notifyMedal(
  userId: string,
  medalId: string,
  medal?: MedalCatalogEntry | null,
  opts?: {
    vx_score?: number;
    sync_level?: number;
    inGame?: boolean;
    gameTitle?: string | null;
    /** RA CDN badge URL / BadgeName — Friends Notifications icon. */
    badgeUrl?: string | null;
  },
) {
  const resolved =
    medal ??
    medalById(medalId) ??
    (/^ra-\d+$/i.test(medalId) ? synthesizeRaMedalEntry(medalId) : null);
  const iconName =
    resolved?.icon_name ??
    (/^ra-\d+$/i.test(medalId) ? "ra" : "medal");
  pushLocalNotification(userId, {
    id: `medal-${medalId}-${Date.now()}`,
    kind: "medal",
    title: "Medal unlocked",
    body:
      resolved?.title ?? medalId.replace(/^sys_/, "").replace(/_/g, " "),
    medalId,
    iconName,
    badgeUrl: opts?.badgeUrl?.trim() || null,
  });
  window.dispatchEvent(new Event("vexis:notifications"));
  if (opts?.inGame && resolved) {
    notifyInGameMedalUnlock({
      medalId: resolved.id,
      title: resolved.title,
      vxValue: resolved.vx_value,
      tier: resolved.tier,
      vxScore: opts.vx_score,
      syncLevel: opts.sync_level,
      gameTitle: opts.gameTitle ?? undefined,
      iconName: resolved.icon_name,
    });
  }
}

type Props = {
  session: AuthSession;
  fullscreen: boolean;
  onProgress?: (vx: number, sync: number) => void;
  /** Imperative unlock handle for child screens. */
  unlockRef: MutableRefObject<((medalId: string) => void) | null>;
  /**
   * Toast-only celebrate (no Function call) — weekly bounty claims / RA sync
   * after awardKey write, when unlock would skip the FIFO toast as alreadyHad.
   */
  celebrateRef?: MutableRefObject<
    ((medalId: string, opts?: MedalCelebrateOpts) => void) | null
  >;
  /** Local library snapshot for depth / systems medals + RA sync. */
  libraryGames?: Array<{
    id?: string;
    remoteGameId?: string | null;
    consoleSystem?: string | null;
    customCoverOverride?: boolean;
    raGameId?: number | null;
    title?: string | null;
  }>;
  friendsCount?: number;
  /** True while RetroArch is running — poll RA unlocks more often for toasts. */
  emulatorRunning?: boolean;
  /**
   * Eager play-live flag from ConsoleShell (updated before React re-renders).
   * Mid-launch unlocks (Cartridge Blow) need overlay/OS notify even when the
   * `emulatorRunning` prop has not flipped yet.
   */
  emulatorRunningRef?: MutableRefObject<boolean>;
  /**
   * In-game Guide overlay open — stop mid-play Worker polls until dismissed.
   * (RA is paused under Guide; Free-tier: no `/api/ra-progress` while idle.)
   */
  inGameGuideOpen?: boolean;
  /** Current session game for focused mid-play RA sync. */
  activeRaTarget?: {
    raGameId: number;
    gameId?: string | null;
    title?: string | null;
  } | null;
};

/**
 * Session-process gate for local→Convex system medal backfill.
 * Module-level so React Strict Mode remounts cannot mark "fired" then cancel
 * the in-flight awards (that left web Profile locked for desktop-only unlocks).
 */
const localCloudBackfilledUsers = new Set<string>();

function collectLocalSystemMedalIds(userId: string): string[] {
  const ids = new Set<string>();
  const keep = (id: string) =>
    Boolean(id) &&
    !id.startsWith("bounty-") &&
    !/^ra-\d+$/i.test(id) &&
    // Never cloud-backfill retired/unshipped medals (e.g. DJ Mode).
    !isRetiredSystemMedal(id);
  for (const id of readLocalUnlockedMedals(userId)) {
    if (keep(id)) ids.add(id);
  }
  const snap = getProgressSnapshot();
  if (snap?.userId === userId) {
    for (const id of snap.unlockedIds) {
      if (keep(id)) ids.add(id);
    }
  }
  return [...ids];
}

/**
 * Owns Medal toast FIFO + detectable unlock triggers for the desktop shell.
 *
 * Free-tier guardrails (Dec 2026 Appwrite spike + Convex cutover):
 * - Seed local unlocked ids before any detector fires
 * - Ambient awards go through Convex `medals.awardMedal` (never Appwrite)
 * - Offline/local seed never overwrites session VX/sync (server totals only)
 * - Once-guards so render/RAF storms cannot re-enter detectors
 * - Stable unlock callback (does not depend on inline onProgress identity)
 */
export default function MedalRuntime({
  session,
  fullscreen,
  onProgress,
  unlockRef,
  celebrateRef,
  libraryGames = [],
  friendsCount = 0,
  emulatorRunning = false,
  emulatorRunningRef: emulatorRunningRefProp,
  inGameGuideOpen = false,
  activeRaTarget = null,
}: Props) {
  const clients = getAppwrite();
  const { isAuthenticated } = useConvexAuth();
  const awardMedalMutation = useMutation(api.medals.awardMedal);
  const importRaBatch = useMutation(api.medals.importRaHardcoreBatch);
  const userId = session.user.$id;
  const bootFired = useRef(false);
  const padNavFired = useRef(false);
  const dualPadsFired = useRef(false);
  const nightOwlFired = useRef(false);
  const fullscreenFired = useRef(false);
  const emulatorFired = useRef(false);
  const emulatorRunningPropRef = useRef(emulatorRunning);
  emulatorRunningPropRef.current = emulatorRunning;
  const avatarFired = useRef(false);
  const bioFired = useRef(false);
  const favoritesFired = useRef(false);
  const raLinkedFired = useRef(false);
  const libraryKeyFired = useRef<string>("");
  const friendsFired = useRef(false);
  /** Keyed streak/playtime backfill — must re-run when cloud streak arrives late. */
  const playStatsKeyFired = useRef<string>("");
  const raHunterFired = useRef(false);
  const konamiIdx = useRef(0);
  const progressReadyRef = useRef(isProgressServerHydrated(userId));
  const [ready, setReady] = useState(() => progressReadyRef.current);

  const convexAward = useCallback(
    async (medalId: string): Promise<AwardMedalResult> => {
      const raw = await awardMedalMutation({ medalId });
      return toAwardResult(raw);
    },
    [awardMedalMutation],
  );

  const medals = useMedalUnlock({
    clients,
    userId,
    // Convex Auth is the live award path after Appwrite hard-cut.
    enabled: Boolean(clients) || isAuthenticated,
    awardFn: isAuthenticated ? convexAward : undefined,
    onProfileProgress: onProgress,
  });

  // Stable function identity from the hook (no longer tied to onProgress / catalog).
  const unlockMedal = medals.unlock;
  const celebrateFn = medals.celebrate;

  const unlock = useCallback(
    (medalId: string) => {
      // Snapshot ownership before unlockMedal's optimistic local write so a
      // cloud-backfill race (alreadyHad) still surfaces inbox + toast once.
      const snap = getProgressSnapshot();
      const hadBefore =
        readLocalUnlockedMedals(userId).includes(medalId) ||
        (snap?.userId === userId && snap.unlockedIds.has(medalId));
      void unlockMedal(medalId).then((result) => {
        if (!result) return;
        if (result.awarded || result.alreadyHad) {
          persistLocalUnlockedMedal(userId, medalId);
        }
        const shouldNotify =
          result.awarded || (Boolean(result.alreadyHad) && !hadBefore);
        const inGame = Boolean(
          emulatorRunningRefProp?.current || emulatorRunningPropRef.current,
        );
        if (shouldNotify) {
          notifyMedal(userId, medalId, result.medal, {
            vx_score: result.vx_score,
            sync_level: result.sync_level,
            inGame,
          });
          // Awarded path already FIFO-toasted via useMedalUnlock.pushAwarded;
          // alreadyHad (backfill race / cross-device) skipped toast — celebrate.
          if (result.alreadyHad && !hadBefore) {
            celebrateFn(medalId, {
              medal: result.medal,
              vx_score: result.vx_score,
              sync_level: result.sync_level,
            });
          }
        }
        if (
          result.pioneer &&
          (result.pioneer.awarded || result.pioneer.alreadyHad)
        ) {
          persistLocalUnlockedMedal(userId, result.pioneer.medalId);
        }
        if (result.pioneer?.awarded) {
          notifyMedal(userId, result.pioneer.medalId, null, { inGame });
        }
      });
    },
    [celebrateFn, emulatorRunningRefProp, unlockMedal, userId],
  );

  useEffect(() => {
    seedProgressFromLocalCache(userId);
  }, [userId]);

  // One-shot per user process: push local system unlock ids into Convex
  // `user_medals` via awardMedal (idempotent). #294 marked a ref fired before
  // awards finished; Strict Mode cleanup cancelled the loop → web stayed locked.
  useEffect(() => {
    if (!isAuthenticated) return;
    if (localCloudBackfilledUsers.has(userId)) return;

    let cancelled = false;
    let delayTimer: ReturnType<typeof setTimeout> | null = null;
    let inFlight = false;

    const pushIds = async (medalIds: string[]) => {
      if (inFlight || medalIds.length === 0) return;
      inFlight = true;
      try {
        // Serial + capped — Free-tier write budget; system seed is small.
        let n = 0;
        for (const medalId of medalIds) {
          if (cancelled || n >= 40) break;
          n += 1;
          try {
            const raw = await awardMedalMutation({ medalId });
            if (raw.awarded || raw.alreadyHad) {
              persistLocalUnlockedMedal(userId, medalId);
            }
          } catch {
            /* best-effort cloud backfill */
          }
        }
        if (!cancelled) localCloudBackfilledUsers.add(userId);
      } finally {
        inFlight = false;
      }
    };

    void (async () => {
      let ids = collectLocalSystemMedalIds(userId);
      // Detectors / localStorage can land a beat after Convex auth.
      if (ids.length === 0) {
        await new Promise<void>((resolve) => {
          delayTimer = setTimeout(resolve, 900);
        });
        if (cancelled) return;
        ids = collectLocalSystemMedalIds(userId);
      }
      // Always close the one-shot window — an empty pass used to leave
      // subscribeProgress live forever, racing MedalRuntime.unlock and
      // stealing awarded→alreadyHad (Cartridge Blow: unlock in profile, no
      // Notifications row / toast).
      if (ids.length === 0) {
        if (!cancelled) localCloudBackfilledUsers.add(userId);
        return;
      }
      await pushIds(ids);
    })();

    // Late local unlocks (pad/boot detectors) before the one-shot completes.
    const unsub = subscribeProgress((snap) => {
      if (cancelled || localCloudBackfilledUsers.has(userId)) return;
      if (!snap || snap.userId !== userId) return;
      const late = collectLocalSystemMedalIds(userId);
      if (late.length === 0) return;
      void pushIds(late);
    });

    return () => {
      cancelled = true;
      if (delayTimer) clearTimeout(delayTimer);
      unsub();
    };
  }, [isAuthenticated, userId, awardMedalMutation]);

  useEffect(() => {
    unlockRef.current = unlock;
    return () => {
      unlockRef.current = null;
    };
  }, [unlock, unlockRef]);

  useEffect(() => {
    if (!celebrateRef) return;
    celebrateRef.current = (medalId: string, opts?: MedalCelebrateOpts) => {
      celebrateFn(medalId, opts);
      notifyMedal(userId, medalId, opts?.medal, {
        vx_score: opts?.vx_score,
        sync_level: opts?.sync_level,
        gameTitle: opts?.gameTitle,
        badgeUrl: opts?.badgeUrl ?? null,
      });
      persistLocalUnlockedMedal(userId, medalId);
    };
    return () => {
      celebrateRef.current = null;
    };
  }, [celebrateRef, celebrateFn, userId]);

  // Gate ambient Function calls until user_medals has hydrated (or local seed exists).
  useEffect(() => {
    const markReady = () => {
      progressReadyRef.current = true;
      setReady(true);
    };
    if (isProgressServerHydrated(userId)) {
      markReady();
      return;
    }
    const snap = getProgressSnapshot();
    if (snap?.userId === userId && snap.unlockedIds.size > 0) {
      // Local seed is enough to short-circuit already-owned medals.
      markReady();
    }
    return subscribeProgress((next) => {
      if (!next || next.userId !== userId) return;
      if (next.serverHydrated || next.unlockedIds.size > 0) {
        markReady();
      }
    });
  }, [userId]);

  // Mirror server unlocks into local showcase cache
  useEffect(() => {
    for (const id of medals.unlockedIds) {
      persistLocalUnlockedMedal(userId, id);
    }
  }, [medals.unlockedIds, userId]);

  // First boot into console
  useEffect(() => {
    if (!ready || bootFired.current) return;
    bootFired.current = true;
    unlock("sys_first_boot");
  }, [ready, unlock]);

  // Night Owl — midnight–5 AM client local wall clock (never UTC/server).
  useEffect(() => {
    if (!ready || nightOwlFired.current) return;
    if (isNightOwlLocalHour(new Date())) {
      nightOwlFired.current = true;
      unlock("sys_night_owl");
    }
  }, [ready, unlock]);

  // Fullscreen
  useEffect(() => {
    if (!ready || !fullscreen || fullscreenFired.current) return;
    fullscreenFired.current = true;
    unlock("sys_fullscreen");
  }, [ready, fullscreen, unlock]);

  // Emulator path already set
  useEffect(() => {
    if (!ready || emulatorFired.current) return;
    let cancelled = false;
    (async () => {
      const settings = await window.retroConsole?.settings?.get();
      if (cancelled || !settings) return;
      if (settings.emulatorPath?.trim()) {
        emulatorFired.current = true;
        unlock("sys_emulator_path");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ready, unlock]);

  // Avatar already set
  useEffect(() => {
    if (!ready || avatarFired.current) return;
    if (session.profile?.avatar_url) {
      avatarFired.current = true;
      unlock("sys_set_avatar");
    }
  }, [ready, session.profile?.avatar_url, unlock]);

  // Display name / bio already customized
  useEffect(() => {
    if (!ready || bioFired.current) return;
    const p = session.profile;
    if (!p) return;
    const customName =
      Boolean(p.display_name?.trim()) && p.display_name !== p.username;
    const hasBio = Boolean(p.bio?.trim());
    if (customName || hasBio) {
      bioFired.current = true;
      unlock("sys_profile_bio");
    }
  }, [ready, session.profile, unlock]);

  // Favorites ≥ 5
  useEffect(() => {
    if (!ready || favoritesFired.current) return;
    if (listFavorites(userId).length >= 5) {
      favoritesFired.current = true;
      unlock("sys_favorites_5");
    }
  }, [ready, userId, unlock]);

  // RA username already linked
  useEffect(() => {
    if (!ready || raLinkedFired.current) return;
    if (session.profile?.ra_username?.trim()) {
      raLinkedFired.current = true;
      unlock("sys_ra_linked");
    }
  }, [ready, session.profile?.ra_username, unlock]);

  // Periodic hardcore RA → Convex medals (Worker progress + importRaHardcoreBatch).
  // While playing: poll the active game often so Vexis toasts replace RA placards.
  //
  // Free-tier guard (2026-12-04): ConsoleShell passes an inline onProgress, and
  // scrape patches re-render the shell constantly. Depending on onProgress /
  // importRaBatch / celebrateFn restarted this effect → immediate fresh=1
  // Worker storm (~69k /api/ra-progress in one hour). Keep those on refs.
  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;
  const importRaBatchRef = useRef(importRaBatch);
  importRaBatchRef.current = importRaBatch;
  const celebrateFnRef = useRef(celebrateFn);
  celebrateFnRef.current = celebrateFn;
  const libraryGamesRef = useRef(libraryGames);
  libraryGamesRef.current = libraryGames;
  const activeRaTargetRef = useRef(activeRaTarget);
  activeRaTargetRef.current = activeRaTarget;
  const inGameGuideOpenRef = useRef(inGameGuideOpen);
  inGameGuideOpenRef.current = inGameGuideOpen;

  // Shell-side pad activity backup (Chromium may still see the pad).
  useEffect(() => {
    if (!emulatorRunning) return;
    const stamp = () => {
      void window.retroConsole?.emulator?.notePadActivity?.();
    };
    const poll = window.setInterval(() => {
      try {
        const pads = navigator.getGamepads?.() ?? [];
        for (const pad of pads) {
          if (!pad) continue;
          if (
            pad.buttons.some((b) => b.pressed || (b.value ?? 0) > 0.2) ||
            pad.axes.some((a) => Math.abs(a) > 0.35)
          ) {
            stamp();
            break;
          }
        }
      } catch {
        /* ignore */
      }
    }, 2_000);
    return () => window.clearInterval(poll);
  }, [emulatorRunning]);

  // Membership-stable key: unique sorted ids (ignore scrape order churn).
  const raGameKeyRaw = [
    ...new Set(
      libraryGames
        .map((g) => g.raGameId)
        .filter(
          (id): id is number =>
            typeof id === "number" && Number.isFinite(id) && id > 0,
        ),
    ),
  ]
    .sort((a, b) => a - b)
    .slice(0, 12)
    .join(",");
  // Debounce membership changes so scrape assigning raGameIds one-by-one
  // does not tear down / restart the harvest effect every patch.
  const [raGameKey, setRaGameKey] = useState(raGameKeyRaw);
  useEffect(() => {
    if (raGameKeyRaw === raGameKey) return;
    const t = window.setTimeout(() => setRaGameKey(raGameKeyRaw), 2_000);
    return () => window.clearTimeout(t);
  }, [raGameKeyRaw, raGameKey]);
  const activeRaKey = activeRaTarget?.raGameId
    ? String(activeRaTarget.raGameId)
    : "";
  useEffect(() => {
    if (!ready) return;
    const raUser = session.profile?.ra_username?.trim();
    if (!raUser) return;

    let cancelled = false;
    const playingNow = () => {
      const active = activeRaTargetRef.current;
      return (
        emulatorRunning &&
        active &&
        Number.isFinite(active.raGameId) &&
        active.raGameId > 0
      );
    };

    async function run() {
      const playing = playingNow();
      // Mid-play Worker polls only while actively playing — not Guide / pause /
      // unfocused / idle pad. Post-session fresh path stays in ConsoleShell.
      if (playing) {
        if (inGameGuideOpenRef.current) return;
        const gate = await window.retroConsole?.emulator
          ?.midPlayHarvestGate?.()
          .catch(() => null);
        if (gate && !gate.allow) return;
      }
      const active = activeRaTargetRef.current;
      const targets = playing && active
        ? [
            {
              raGameId: active.raGameId,
              gameId: String(active.raGameId),
              title: active.title ?? null,
            },
          ]
        : (() => {
            // Same membership-stable order as raGameKey (unique, sorted).
            const seen = new Set<number>();
            const out: Array<{
              raGameId: number;
              gameId: string | null;
              title: string | null;
            }> = [];
            const sorted = [...libraryGamesRef.current]
              .filter(
                (g) =>
                  typeof g.raGameId === "number" &&
                  Number.isFinite(g.raGameId) &&
                  (g.raGameId as number) > 0,
              )
              .sort(
                (a, b) => (a.raGameId as number) - (b.raGameId as number),
              );
            for (const g of sorted) {
              const id = g.raGameId as number;
              if (seen.has(id)) continue;
              seen.add(id);
              out.push({
                raGameId: id,
                // Prefer RA game id so friend/own profiles can join titles
                // via local raGameId even when library ids differ.
                gameId: String(id),
                title: g.title ?? null,
              });
              if (out.length >= 12) break;
            }
            return out;
          })();
      if (!targets.length) return;

      const known = new Set(getProgressSnapshot()?.unlockedIds ?? []);
      const collected = await collectRaHardcoreUnlocks({
        username: raUser!,
        targets,
        limit: playing ? 24 : 16,
        knownUnlockedIds: known,
        // Idle catch-up must not bypass Worker/client cache (Free-tier storm).
        // Also skips targets whose last-good hardcore rows are already in Convex.
        fresh: playing === true,
      }).catch(() => null);
      if (cancelled || !collected?.items.length) return;
      const sync = await importRaBatchRef
        .current({ items: collected.items })
        .catch(() => null);
      if (cancelled || !sync) return;
      const itemByMedalId = new Map(
        collected.items.map((item) => [
          raMedalIdForAchievement(item.achievementId),
          item,
        ]),
      );
      for (const medalId of sync.awardedMedalIds ?? []) {
        const achMatch = /^ra-(\d+)$/.exec(medalId);
        const achId = achMatch ? Number(achMatch[1]) : 0;
        if (achId > 0) {
          markAwardedThisSession(
            userId,
            medalId,
            raAwardKeyForAchievement(achId, true),
          );
        }
        const batchItem = itemByMedalId.get(medalId);
        const medal = batchItem
          ? medalEntryFromRaHardcoreItem(batchItem)
          : synthesizeRaMedalEntry(medalId);
        const gameTitle = activeRaTargetRef.current?.title ?? null;
        celebrateFnRef.current(medalId, {
          vx_score: sync.vx_score,
          sync_level: sync.sync_level,
          medal,
          gameTitle,
        });
        notifyMedal(userId, medalId, medal, {
          vx_score: sync.vx_score,
          sync_level: sync.sync_level,
          inGame: playing === true,
          gameTitle,
          badgeUrl: batchItem?.badgeUrl ?? null,
        });
        persistLocalUnlockedMedal(userId, medalId);
      }
      if ((sync.awardedMedalIds ?? []).length > 0) {
        for (const id of medalIdsForHardcoreCount(
          countHardcoreTrophies(userId),
        )) {
          unlockRef.current?.(id);
        }
        if (playing === true) {
          window.dispatchEvent(new Event(GAME_DETAIL_RA_MEDALS_EVENT));
        }
      }
      // Apply only when the batch actually awarded — alreadyHad/empty returns
      // can include deferred placeholders; Convex getMyProfile remains SoT.
      if (sync.awarded > 0 && onProgressRef.current && sync.vx_score > 0) {
        onProgressRef.current(sync.vx_score, sync.sync_level);
      }
    }

    // Event-driven harvest (Free-tier):
    // - Boot / mount idle kickoff (throttled ~5m via localStorage)
    // - Mid-play ~30s while actively in-game (live medal toasts — keep)
    // - Post-session fresh path stays in ConsoleShell
    // - Link / explicit sync via raSync — no idle 15m library poll
    const playing = playingNow();
    const guideOpen = inGameGuideOpenRef.current;
    // Local throttle only — not a secret; no brand-prefixed key.
    const idleSyncKey = `ra-idle-sync:${userId}`;
    const IDLE_BOOT_MIN_GAP_MS = 5 * 60 * 1000;
    let skipIdleKickoff = false;
    if (!playing) {
      try {
        const last = Number(window.localStorage.getItem(idleSyncKey) || "0");
        if (Number.isFinite(last) && Date.now() - last < IDLE_BOOT_MIN_GAP_MS) {
          skipIdleKickoff = true;
        }
      } catch {
        /* ignore quota / private mode */
      }
    }
    const kickoffMs =
      guideOpen || playing ? 0 : skipIdleKickoff ? 0 : 2_000;
    const kickoff =
      guideOpen && playing
        ? 0
        : skipIdleKickoff
          ? 0
          : window.setTimeout(() => {
              void run().then(() => {
                if (playingNow()) return;
                try {
                  window.localStorage.setItem(idleSyncKey, String(Date.now()));
                } catch {
                  /* ignore */
                }
              });
            }, kickoffMs);
    // Mid-play only — idle background setInterval removed (Worker/Convex burn).
    const timer =
      playing && !guideOpen
        ? window.setInterval(() => void run(), 30_000)
        : 0;
    return () => {
      cancelled = true;
      if (kickoff) window.clearTimeout(kickoff);
      if (timer) window.clearInterval(timer);
    };
    // libraryGames identity changes often — key off raGameKey / activeRaKey.
    // Do NOT depend on onProgress / importRaBatch / celebrateFn identities.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional
  }, [
    ready,
    session.profile?.ra_username,
    raGameKey,
    activeRaKey,
    emulatorRunning,
    inGameGuideOpen,
    userId,
  ]);

  // Library depth + covers — fire once per library signature.
  const libraryKey = `${libraryGames.length}:${libraryGames
    .map((g) => `${g.consoleSystem ?? ""}:${g.customCoverOverride ? 1 : 0}`)
    .join("|")
    .slice(0, 200)}`;
  useEffect(() => {
    if (!ready) return;
    if (libraryKeyFired.current === libraryKey) return;
    libraryKeyFired.current = libraryKey;
    for (const id of medalIdsForLibrary(libraryGames)) unlock(id);
    if (libraryGames.some((g) => g.customCoverOverride)) {
      unlock("sys_cover_curator");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- key captures library
  }, [ready, libraryKey, unlock]);

  // Friends depth — Linked Up backfill when an accepted friend already exists
  // (award may have been missed on an older accept/send path).
  useEffect(() => {
    if (!ready) return;
    if (friendsCount >= 1) {
      unlock("sys_first_friend");
    }
    if (!friendsFired.current && friendsCount >= 5) {
      friendsFired.current = true;
      unlock("sys_friends_5");
    }
  }, [ready, friendsCount, unlock]);

  // Playtime / sessions / streaks from local counters + cloud/local streak days.
  // Keyed (not fire-once): profile play_streak_days often hydrates after ready,
  // and Unknown-medal awards must retry after seedCatalog inserts sys_streak_*.
  useEffect(() => {
    if (!ready) return;
    const localStreak = readLocalPlayStreak(userId)?.play_streak_days ?? 0;
    const cloudStreak = session.profile?.play_streak_days ?? 0;
    const streakDays = Math.max(localStreak, cloudStreak);
    const stats = getPlayStats(userId);
    const key = `${userId}:${stats.playSeconds}:${stats.sessionCount}:${streakDays}:${stats.playDays.join(",")}`;
    if (playStatsKeyFired.current === key) return;
    playStatsKeyFired.current = key;
    for (const id of medalIdsForPlayStats(stats, streakDays)) {
      unlock(id);
    }
  }, [ready, userId, unlock, session.profile?.play_streak_days]);

  // RA hardcore ladder (First Blood / Hunter) — sign-in + progress backfill
  useEffect(() => {
    if (!ready || raHunterFired.current) return;
    const count = countHardcoreTrophies(userId);
    if (count < 1) return;
    raHunterFired.current = true;
    for (const id of medalIdsForHardcoreCount(count)) unlock(id);
  }, [ready, userId, unlock]);

  // Showcase pins — first pin / full showcase (re-check when pins change)
  useEffect(() => {
    if (!ready) return;
    for (const id of medalIdsForPins(session.profile?.pinned_medals)) {
      unlock(id);
    }
  }, [ready, session.profile?.pinned_medals, unlock]);

  // Dual pads — once only (was setInterval + RAF every frame → Function storm).
  useEffect(() => {
    if (!ready) return;
    function checkPads() {
      if (dualPadsFired.current) return;
      const pads = navigator.getGamepads?.() ?? [];
      const connected = pads.filter(Boolean).length;
      if (connected >= 2) {
        dualPadsFired.current = true;
        unlock("sys_dual_pads");
      }
    }
    checkPads();
    window.addEventListener("gamepadconnected", checkPads);
    const poll = window.setInterval(checkPads, 4000);
    return () => {
      window.removeEventListener("gamepadconnected", checkPads);
      window.clearInterval(poll);
    };
  }, [ready, unlock]);

  // First gamepad confirm / directional input → Pad Pilot
  useEffect(() => {
    if (!ready) return;
    let raf = 0;
    const tick = () => {
      if (padNavFired.current && dualPadsFired.current) return;
      const pads = navigator.getGamepads?.() ?? [];
      for (const pad of pads) {
        if (!pad) continue;
        const confirm = pad.buttons[0]?.pressed ?? false;
        const moved =
          pad.buttons[12]?.pressed ||
          pad.buttons[13]?.pressed ||
          pad.buttons[14]?.pressed ||
          pad.buttons[15]?.pressed ||
          Math.abs(pad.axes[0] ?? 0) > 0.55 ||
          Math.abs(pad.axes[1] ?? 0) > 0.55;
        if (!padNavFired.current && (confirm || moved)) {
          padNavFired.current = true;
          unlock("sys_controller_nav");
        }
        if (
          !dualPadsFired.current &&
          (navigator.getGamepads?.() ?? []).filter(Boolean).length >= 2
        ) {
          dualPadsFired.current = true;
          unlock("sys_dual_pads");
        }
      }
      if (!padNavFired.current || !dualPadsFired.current) {
        raf = window.requestAnimationFrame(tick);
      }
    };
    raf = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(raf);
    };
  }, [ready, unlock]);

  // Code Breaker — keyboard + Standard Gamepad (D-pad / left stick + B then A).
  // Own RAF: Pad Pilot's loop stops after sys_controller_nav / sys_dual_pads.
  // Pad Pilot and dual-pad unlocks stay in the effects above; this only awards
  // sys_konami. Holds are idle (no reset). Wrong button / extra face resets.
  useEffect(() => {
    if (!ready) return;
    function onKey(e: KeyboardEvent) {
      const next = stepKonamiKey(konamiIdx.current, e.code);
      konamiIdx.current = next.index;
      if (next.complete) unlock("sys_konami");
    }
    window.addEventListener("keydown", onKey);

    let raf = 0;
    let unlocked = false;
    const prevByIndex = new Map<number, KonamiPadHeld>();
    const tick = () => {
      if (unlocked) return;
      const pads = navigator.getGamepads?.() ?? [];
      for (const pad of pads) {
        if (!pad) continue;
        const held = sampleKonamiPad(pad);
        const prev = prevByIndex.get(pad.index) ?? EMPTY_KONAMI_PAD;
        prevByIndex.set(pad.index, held);
        const next = stepKonamiPadEvent(
          konamiIdx.current,
          konamiPadEvent(prev, held),
        );
        konamiIdx.current = next.index;
        if (next.complete) {
          unlocked = true;
          unlock("sys_konami");
          break;
        }
      }
      if (!unlocked) raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);

    return () => {
      window.removeEventListener("keydown", onKey);
      window.cancelAnimationFrame(raf);
    };
  }, [ready, unlock]);

  return (
    <>
      {medals.currentToast ? (
        <div className="medal-toast-host">
          <MedalToast
            medal={medals.currentToast.medal}
            vxScore={medals.currentToast.vx_score}
            syncLevel={medals.currentToast.sync_level}
            gameTitle={medals.currentToast.gameTitle}
            onDismiss={medals.dismissToast}
            durationMs={10000}
            /* In-game: overlay / OS owns the chime — shell toast sits behind RA. */
            muted={emulatorRunning}
          />
        </div>
      ) : null}
    </>
  );
}

export type MedalUnlockFn = (medalId: string) => void;
