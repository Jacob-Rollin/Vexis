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
  requestMedalAward,
  type AwardMedalResult,
} from "../medals/api";
import { medalById, SYSTEM_MEDALS_SEED } from "../medals/catalog";
import {
  applyAwardedProgress,
  ensureProgressLoaded,
  getProgressSnapshot,
  optimisticUnlockMedal,
  subscribeProgress,
  upsertCatalogEntries,
} from "../medals/progressStore";

export type MedalToastItem = {
  queueId: string;
  medal: MedalCatalogEntry;
  vx_score: number;
  sync_level: number;
};

export type UseMedalUnlockOptions = {
  clients: AppwriteClients | null;
  userId: string | null;
  /** When false, still queues locally but skips Function call (offline demo). */
  enabled?: boolean;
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
  const { clients, userId, enabled = true, onProfileProgress } = options;
  const boot = getProgressSnapshot();
  const [catalog, setCatalog] = useState<MedalCatalogEntry[]>(() =>
    boot?.userId === userId && boot.catalog.length
      ? boot.catalog
      : [...SYSTEM_MEDALS_SEED],
  );
  const [unlockedIds, setUnlockedIds] = useState<Set<string>>(() =>
    boot?.userId === userId ? new Set(boot.unlockedIds) : new Set(),
  );
  const [toastQueue, setToastQueue] = useState<MedalToastItem[]>([]);
  const pendingRef = useRef<Set<string>>(new Set());
  const unlockedRef = useRef<Set<string>>(
    boot?.userId === userId ? new Set(boot.unlockedIds) : new Set(),
  );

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
      },
    ) => {
      const medal =
        opts?.medal ??
        medalById(medalId) ??
        catalog.find((m) => m.id === medalId) ??
        null;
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
      });
    },
    [catalog, enqueue, userId],
  );

  const refresh = useCallback(async () => {
    if (!clients || !userId) return;
    try {
      const progress = await ensureProgressLoaded(clients, userId, {
        force: true,
      });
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
      if (unlockedRef.current.has(medalId) || pendingRef.current.has(medalId)) {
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
      ) => {
        unlockedRef.current.add(medal.id);
        setUnlockedIds(new Set(unlockedRef.current));
        setCatalog((prev) =>
          prev.some((m) => m.id === medal.id) ? prev : [...prev, medal],
        );
        if (userId) {
          upsertCatalogEntries(userId, [medal]);
          optimisticUnlockMedal(userId, medal.id);
          applyAwardedProgress(userId, [medal.id], {
            vx_score: vx,
            sync_level: sync,
          });
        }
        enqueue({
          queueId: nextQueueId(),
          medal,
          vx_score: vx,
          sync_level: sync,
        });
        onProfileProgress?.(vx, sync);
      };

      try {
        if (!clients || !userId || !enabled) {
          const medal = medalById(medalId) ?? catalog.find((m) => m.id === medalId);
          if (medal) {
            pushAwarded(medal, medal.vx_value, 1);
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
            error: clients ? undefined : "offline-local",
          };
        }

        // Optimistic local unlock before Function round-trip.
        optimisticUnlockMedal(userId, medalId);
        unlockedRef.current.add(medalId);
        setUnlockedIds(new Set(unlockedRef.current));

        const result = await requestMedalAward(clients, medalId);
        if (result.awarded && result.medal) {
          pushAwarded(result.medal, result.vx_score, result.sync_level);
        } else if (result.alreadyHad) {
          unlockedRef.current.add(medalId);
          setUnlockedIds(new Set(unlockedRef.current));
          optimisticUnlockMedal(userId, medalId);
        } else if (!result.ok) {
          // Roll back optimistic id on hard failure.
          unlockedRef.current.delete(medalId);
          setUnlockedIds(new Set(unlockedRef.current));
        }

        if (result.pioneer?.awarded && result.pioneer.medal) {
          pushAwarded(
            result.pioneer.medal,
            result.pioneer.vx_score ?? result.vx_score,
            result.pioneer.sync_level ?? result.sync_level,
          );
        }

        return result;
      } catch (err) {
        unlockedRef.current.delete(medalId);
        setUnlockedIds(new Set(unlockedRef.current));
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
    [catalog, clients, enabled, enqueue, onProfileProgress, userId],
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
