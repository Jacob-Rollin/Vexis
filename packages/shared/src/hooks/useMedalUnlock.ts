import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
} from "react";
import type { AppwriteClients } from "../appwrite/client";
import type { MedalCatalogEntry } from "../types";
import {
  listMedalsCatalog,
  listUserMedals,
  markAwardedThisSession,
  requestMedalAward,
  unmarkAwardedThisSession,
  wasAwardedThisSession,
  type AwardMedalResult,
} from "../medals/api";
import {
  isRetiredSystemMedal,
  medalById,
  SYSTEM_MEDALS_SEED,
} from "../medals/catalog";
import { readLocalUnlockedMedals } from "../medals/localUnlocked";
import {
  applyAwardedProgress,
  ensureProgressLoaded,
  getProgressSnapshot,
  optimisticUnlockMedal,
  seedProgressFromLocalCache,
  subscribeProgress,
  upsertCatalogEntries,
} from "../medals/progressStore";
import { synthesizeRaMedalEntry } from "../medals/viewedCatalog";

export type MedalToastItem = {
  queueId: string;
  medal: MedalCatalogEntry;
  vx_score: number;
  sync_level: number;
  /** Optional RA / library game name for tertiary toast line. */
  gameTitle?: string | null;
};

export type UseMedalUnlockOptions = {
  clients: AppwriteClients | null;
  userId: string | null;
  /** When false, still queues locally but skips Function call (offline demo). */
  enabled?: boolean;
  /**
   * Preferred award path (e.g. Convex `medals.awardMedal`). When set, used
   * instead of the legacy Appwrite Function — keeps VX/sync server-trusted.
   */
  awardFn?: (medalId: string) => Promise<AwardMedalResult>;
  onProfileProgress?: (vx: number, sync: number) => void;
};

export type UseMedalUnlockResult = {
  catalog: MedalCatalogEntry[];
  unlockedIds: Set<string>;
  toastQueue: MedalToastItem[];
  currentToast: MedalToastItem | null;
  dismissToast: () => void;
  /** Request award; FIFO toast when newly awarded (or pioneer chain). */
  unlock: (medalId: string) => Promise<AwardMedalResult | null>;
  /**
   * Enqueue a Recently Earned toast without calling awardMedal.
   * Use after weekly bounty claims / RA sync (awardKey path already wrote).
   * Pass `medal` when the catalog may not yet include RA rows.
   */
  celebrate: (
    medalId: string,
    opts?: {
      vx_score?: number;
      sync_level?: number;
      medal?: MedalCatalogEntry | null;
      gameTitle?: string | null;
    },
  ) => void;
  refresh: () => Promise<void>;
  pendingRef: MutableRefObject<Set<string>>;
};

let queueSeq = 0;

function nextQueueId(): string {
  queueSeq += 1;
  return `medal-toast-${queueSeq}-${Date.now()}`;
}

/**
 * FIFO Medal unlock queue + Appwrite Function awards.
 * Shares a single boot-time profile + user_medals store across the app.
 * Toast UI should render `currentToast` and call `dismissToast` when done.
 */
export function useMedalUnlock(
  options: UseMedalUnlockOptions,
): UseMedalUnlockResult {
  const {
    clients,
    userId,
    enabled = true,
    awardFn,
    onProfileProgress,
  } = options;
  const awardFnRef = useRef(awardFn);
  awardFnRef.current = awardFn;
  const [catalog, setCatalog] = useState<MedalCatalogEntry[]>(() => {
    const boot =
      userId != null
        ? seedProgressFromLocalCache(userId)
        : getProgressSnapshot();
    return boot?.userId === userId && boot.catalog.length
      ? boot.catalog
      : [...SYSTEM_MEDALS_SEED];
  });
  const [unlockedIds, setUnlockedIds] = useState<Set<string>>(() => {
    const boot =
      userId != null
        ? getProgressSnapshot()
        : getProgressSnapshot();
    if (boot?.userId === userId) return new Set(boot.unlockedIds);
    if (userId) return new Set(readLocalUnlockedMedals(userId));
    return new Set();
  });
  const [toastQueue, setToastQueue] = useState<MedalToastItem[]>([]);
  const pendingRef = useRef<Set<string>>(new Set());
  const unlockedRef = useRef<Set<string>>(
    userId
      ? new Set([
          ...(getProgressSnapshot()?.userId === userId
            ? getProgressSnapshot()!.unlockedIds
            : []),
          ...readLocalUnlockedMedals(userId),
        ])
      : new Set(),
  );
  // Keep latest profile progress callback without recreating `unlock` every render
  // (ConsoleShell passes an inline onProgress — that previously re-fired every detector).
  const onProfileProgressRef = useRef(onProfileProgress);
  onProfileProgressRef.current = onProfileProgress;

  // Re-seed local cache when the signed-in user changes.
  useEffect(() => {
    if (!userId) return;
    const seeded = seedProgressFromLocalCache(userId);
    unlockedRef.current = new Set(seeded.unlockedIds);
    setUnlockedIds(new Set(seeded.unlockedIds));
    if (seeded.catalog.length) setCatalog(seeded.catalog);
  }, [userId]);

  const enqueue = useCallback((item: MedalToastItem) => {
    setToastQueue((q) => [...q, item]);
  }, []);

  const dismissToast = useCallback(() => {
    setToastQueue((q) => q.slice(1));
  }, []);

  const celebrate = useCallback(
    (
      medalId: string,
      opts?: {
        vx_score?: number;
        sync_level?: number;
        medal?: MedalCatalogEntry | null;
        gameTitle?: string | null;
      },
    ) => {
      // RA rows live in Convex medals_catalog, not SYSTEM_MEDALS_SEED —
      // synthesize a stub so FIFO toast still fires after importRaHardcoreBatch.
      const medal =
        opts?.medal ??
        medalById(medalId) ??
        catalog.find((m) => m.id === medalId) ??
        (/^ra-\d+$/i.test(medalId)
          ? synthesizeRaMedalEntry(medalId)
          : null);
      if (!medal) return;
      if (userId) {
        upsertCatalogEntries(userId, [medal]);
        optimisticUnlockMedal(userId, medal.id);
      }
      setCatalog((prev) => {
        if (prev.some((m) => m.id === medal.id)) return prev;
        return [...prev, medal];
      });
      unlockedRef.current.add(medal.id);
      setUnlockedIds(new Set(unlockedRef.current));
      enqueue({
        queueId: nextQueueId(),
        medal,
        vx_score: opts?.vx_score ?? medal.vx_value,
        sync_level: opts?.sync_level ?? 1,
        gameTitle: opts?.gameTitle ?? null,
      });
    },
    [catalog, enqueue, userId],
  );

  const refresh = useCallback(async () => {
    if (!clients || !userId) return;
    try {
      // Soft refresh — force:true wiped TTL and re-listed user_medals during
      // ambient storms. Callers that need a hard reload can pass force later.
      const progress = await ensureProgressLoaded(clients, userId);
      if (progress) {
        setCatalog(progress.catalog.length ? progress.catalog : [...SYSTEM_MEDALS_SEED]);
        unlockedRef.current = new Set(progress.unlockedIds);
        setUnlockedIds(new Set(progress.unlockedIds));
        return;
      }
      const [cat, owned] = await Promise.all([
        listMedalsCatalog(clients),
        listUserMedals(clients, userId),
      ]);
      setCatalog(cat);
      const ids = new Set(owned.map((m) => m.medal_id));
      unlockedRef.current = ids;
      setUnlockedIds(ids);
    } catch {
      // keep seed / previous
    }
  }, [clients, userId]);

  useEffect(() => {
    if (!clients || !userId) return;
    void ensureProgressLoaded(clients, userId);
  }, [clients, userId]);

  useEffect(() => {
    if (!userId) return;
    return subscribeProgress((next) => {
      if (!next || next.userId !== userId) return;
      if (next.catalog.length) setCatalog(next.catalog);
      unlockedRef.current = new Set(next.unlockedIds);
      setUnlockedIds(new Set(next.unlockedIds));
    });
  }, [userId]);

  const unlock = useCallback(
    async (medalId: string): Promise<AwardMedalResult | null> => {
      if (!medalId) return null;
      // Retired / never-shipped (DJ Mode, etc.) — no award path, no cloud push.
      if (isRetiredSystemMedal(medalId)) return null;
      if (userId) {
        for (const id of readLocalUnlockedMedals(userId)) {
          unlockedRef.current.add(id);
        }
      }
      if (
        unlockedRef.current.has(medalId) ||
        pendingRef.current.has(medalId) ||
        (userId != null && wasAwardedThisSession(userId, medalId))
      ) {
        if (userId) {
          markAwardedThisSession(userId, medalId);
          optimisticUnlockMedal(userId, medalId);
        }
        // Local alreadyHad must still ensure Convex `user_medals` — otherwise
        // web Profile paints locked for medals desktop only has in localStorage.
        const remoteAward = awardFnRef.current;
        if (remoteAward && enabled && userId) {
          void remoteAward(medalId).catch(() => undefined);
        }
        return {
          ok: true,
          awarded: false,
          alreadyHad: true,
          medalId,
          medal: medalById(medalId) ?? null,
          vx_score: 0,
          sync_level: 1,
          pioneer: null,
        };
      }

      pendingRef.current.add(medalId);

      const pushAwarded = (
        medal: MedalCatalogEntry,
        vx: number,
        sync: number,
        opts?: { applyProfileProgress?: boolean },
      ) => {
        unlockedRef.current.add(medal.id);
        setUnlockedIds(new Set(unlockedRef.current));
        setCatalog((prev) =>
          prev.some((m) => m.id === medal.id) ? prev : [...prev, medal],
        );
        if (userId) {
          markAwardedThisSession(userId, medal.id);
          upsertCatalogEntries(userId, [medal]);
          optimisticUnlockMedal(userId, medal.id);
          // Never patch profile VX/sync from a single-medal seed total —
          // only server award responses may update the live session.
          if (opts?.applyProfileProgress !== false) {
            applyAwardedProgress(userId, [medal.id], {
              vx_score: vx,
              sync_level: sync,
            });
          } else {
            applyAwardedProgress(userId, [medal.id]);
          }
        }
        enqueue({
          queueId: nextQueueId(),
          medal,
          vx_score: vx,
          sync_level: sync,
        });
        if (opts?.applyProfileProgress !== false) {
          onProfileProgressRef.current?.(vx, sync);
        }
      };

      try {
        const remoteAward = awardFnRef.current;
        const canRemote =
          Boolean(userId) &&
          enabled &&
          (Boolean(remoteAward) || Boolean(clients));

        // Offline / disabled: toast + local unlock only — never stomp session
        // VX/sync with a single medal's vx_value (was resetting Level 6 → 1).
        if (!canRemote) {
          const medal = medalById(medalId);
          if (medal) {
            pushAwarded(medal, medal.vx_value, 1, {
              applyProfileProgress: false,
            });
          }
          return {
            ok: true,
            awarded: Boolean(medal),
            alreadyHad: false,
            medalId,
            medal: medal ?? null,
            vx_score: medal?.vx_value ?? 0,
            sync_level: 1,
            pioneer: null,
            error: remoteAward || clients ? undefined : "offline-local",
          };
        }

        // Optimistic local unlock before server round-trip.
        markAwardedThisSession(userId!, medalId);
        optimisticUnlockMedal(userId!, medalId);
        unlockedRef.current.add(medalId);
        setUnlockedIds(new Set(unlockedRef.current));

        const result = remoteAward
          ? await remoteAward(medalId)
          : await requestMedalAward(clients!, medalId, { userId: userId! });
        if (result.awarded && result.medal) {
          pushAwarded(result.medal, result.vx_score, result.sync_level);
        } else if (result.alreadyHad) {
          unlockedRef.current.add(medalId);
          setUnlockedIds(new Set(unlockedRef.current));
          optimisticUnlockMedal(userId!, medalId);
          // alreadyHad may return placeholder 0/1 (defer paths) — never apply.
        } else if (!result.ok) {
          // Roll back optimistic id on hard failure so a later retry can run.
          unlockedRef.current.delete(medalId);
          setUnlockedIds(new Set(unlockedRef.current));
          unmarkAwardedThisSession(userId!, medalId);
        }

        if (result.pioneer?.awarded && result.pioneer.medal) {
          pushAwarded(
            result.pioneer.medal,
            result.pioneer.vx_score ?? result.vx_score,
            result.pioneer.sync_level ?? result.sync_level,
          );
        } else if (result.pioneer?.alreadyHad && result.pioneer.medalId) {
          unlockedRef.current.add(result.pioneer.medalId);
          optimisticUnlockMedal(userId!, result.pioneer.medalId);
          markAwardedThisSession(userId!, result.pioneer.medalId);
        }

        return result;
      } catch (err) {
        unlockedRef.current.delete(medalId);
        setUnlockedIds(new Set(unlockedRef.current));
        if (userId) unmarkAwardedThisSession(userId, medalId);
        return {
          ok: false,
          awarded: false,
          alreadyHad: false,
          medalId,
          medal: medalById(medalId) ?? null,
          vx_score: 0,
          sync_level: 1,
          pioneer: null,
          error: err instanceof Error ? err.message : String(err),
        };
      } finally {
        pendingRef.current.delete(medalId);
      }
    },
    [clients, enabled, enqueue, userId],
    // awardFn read via awardFnRef — stable unlock identity across Convex rebinds.
  );

  return {
    catalog,
    unlockedIds,
    toastQueue,
    currentToast: toastQueue[0] ?? null,
    dismissToast,
    unlock,
    celebrate,
    refresh,
    pendingRef,
  };
}
