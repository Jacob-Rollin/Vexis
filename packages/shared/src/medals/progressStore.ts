import type { AppwriteClients } from "../appwrite/client";
import type { MedalCatalogEntry, Profile, UserMedal } from "../types";
import {
  invalidateUserMedalsCache,
  listMedalsCatalog,
  listUserMedals,
  seedUserMedalsCache,
} from "./api";
import { getProfileForCurrentUser } from "../appwrite/auth";
import {
  persistLocalUnlockedMedals,
  readLocalUnlockedMedals,
} from "./localUnlocked";

export type ProgressSnapshot = {
  userId: string;
  profile: Profile | null;
  catalog: MedalCatalogEntry[];
  userMedals: UserMedal[];
  unlockedIds: Set<string>;
  loadedAt: number;
  /** True after a successful network hydrate (not optimistic-only). */
  serverHydrated: boolean;
};

type Listener = (snap: ProgressSnapshot | null) => void;

let snap: ProgressSnapshot | null = null;
let inflight: Promise<ProgressSnapshot | null> | null = null;
const listeners = new Set<Listener>();

function emit(): void {
  for (const fn of listeners) {
    try {
      fn(snap);
    } catch {
      // listener errors must not break the store
    }
  }
}

export function getProgressSnapshot(): ProgressSnapshot | null {
  return snap;
}

/** True when user_medals + catalog have been fetched from Appwrite this session. */
export function isProgressServerHydrated(userId: string): boolean {
  return Boolean(
    snap && snap.userId === userId && snap.serverHydrated && snap.catalog.length,
  );
}

export function subscribeProgress(listener: Listener): () => void {
  listeners.add(listener);
  listener(snap);
  return () => {
    listeners.delete(listener);
  };
}

export function setProgressProfile(profile: Profile | null): void {
  if (!snap) {
    if (!profile) return;
    snap = {
      userId: profile.user_id || profile.id,
      profile,
      catalog: [],
      userMedals: [],
      unlockedIds: new Set(),
      loadedAt: Date.now(),
      serverHydrated: false,
    };
    emit();
    return;
  }
  snap = { ...snap, profile, loadedAt: Date.now() };
  emit();
}

/**
 * Seed unlocked ids from localStorage before the network hydrate so ambient
 * MedalRuntime detectors do not fire awardMedal for medals already owned.
 */
export function seedProgressFromLocalCache(userId: string): ProgressSnapshot {
  const localIds = readLocalUnlockedMedals(userId);
  const unlockedIds = new Set(snap?.userId === userId ? snap.unlockedIds : []);
  for (const id of localIds) unlockedIds.add(id);
  const userMedals: UserMedal[] =
    snap?.userId === userId
      ? [
          ...snap.userMedals,
          ...[...unlockedIds]
            .filter((id) => !snap!.userMedals.some((m) => m.medal_id === id))
            .map((medal_id) => ({
              id: `local-${medal_id}`,
              user_id: userId,
              medal_id,
              unlocked_at: new Date().toISOString(),
            })),
        ]
      : [...unlockedIds].map((medal_id) => ({
          id: `local-${medal_id}`,
          user_id: userId,
          medal_id,
          unlocked_at: new Date().toISOString(),
        }));

  snap = {
    userId,
    profile: snap?.userId === userId ? snap.profile : null,
    catalog: snap?.userId === userId ? snap.catalog : [],
    userMedals,
    unlockedIds,
    loadedAt: Date.now(),
    serverHydrated: snap?.userId === userId ? snap.serverHydrated : false,
  };
  seedUserMedalsCache(userId, userMedals);
  emit();
  return snap;
}

/** Optimistic medal unlock before / after Function confirms. */
export function optimisticUnlockMedal(
  userId: string,
  medalId: string,
  opts?: { unlockedAt?: string; docId?: string },
): void {
  if (!medalId) return;
  if (!snap || snap.userId !== userId) {
    snap = {
      userId,
      profile: snap?.profile ?? null,
      catalog: snap?.catalog ?? [],
      userMedals: snap?.userMedals ?? [],
      unlockedIds: new Set(snap?.unlockedIds ?? []),
      loadedAt: Date.now(),
      serverHydrated: false,
    };
  }
  if (snap.unlockedIds.has(medalId)) {
    persistLocalUnlockedMedals(userId, [medalId]);
    return;
  }
  const unlockedAt = opts?.unlockedAt ?? new Date().toISOString();
  const nextMedals = [
    ...snap.userMedals.filter((m) => m.medal_id !== medalId),
    {
      id: opts?.docId ?? `local-${medalId}`,
      user_id: userId,
      medal_id: medalId,
      unlocked_at: unlockedAt,
    },
  ];
  const unlockedIds = new Set(snap.unlockedIds);
  unlockedIds.add(medalId);
  snap = {
    ...snap,
    userMedals: nextMedals,
    unlockedIds,
    loadedAt: Date.now(),
  };
  // Seed TTL cache — do NOT invalidate (that re-listed user_medals on every detector).
  seedUserMedalsCache(userId, nextMedals);
  persistLocalUnlockedMedals(userId, unlockedIds);
  emit();
}

export function applyAwardedProgress(
  userId: string,
  medalIds: string[],
  profilePatch?: Pick<Profile, "vx_score" | "sync_level">,
): void {
  for (const id of medalIds) {
    optimisticUnlockMedal(userId, id);
  }
  if (snap && snap.userId === userId && profilePatch && snap.profile) {
    snap = {
      ...snap,
      profile: {
        ...snap.profile,
        vx_score: profilePatch.vx_score,
        sync_level: profilePatch.sync_level,
      },
      loadedAt: Date.now(),
    };
    emit();
  }
}

/** Upsert catalog rows (e.g. RA medals returned from awardMedal). */
export function upsertCatalogEntries(
  userId: string,
  entries: MedalCatalogEntry[],
): void {
  if (!entries.length) return;
  let current = snap;
  if (!current || current.userId !== userId) {
    // Never inherit another user's unlocks/catalog into this snapshot.
    current = {
      userId,
      profile: current?.userId === userId ? current.profile : null,
      catalog: current?.userId === userId ? current.catalog : [],
      userMedals: current?.userId === userId ? current.userMedals : [],
      unlockedIds:
        current?.userId === userId
          ? new Set(current.unlockedIds)
          : new Set(),
      loadedAt: Date.now(),
      serverHydrated:
        current?.userId === userId ? current.serverHydrated : false,
    };
    snap = current;
  }
  const byId = new Map(current.catalog.map((m) => [m.id, m]));
  let changed = false;
  for (const entry of entries) {
    if (!entry?.id) continue;
    const prev = byId.get(entry.id);
    if (
      prev &&
      prev.title === entry.title &&
      prev.unlock_type === entry.unlock_type &&
      prev.vx_value === entry.vx_value
    ) {
      continue;
    }
    byId.set(entry.id, entry);
    changed = true;
  }
  if (!changed) return;
  snap = {
    ...current,
    catalog: Array.from(byId.values()),
    loadedAt: Date.now(),
  };
  emit();
}

/**
 * Load profile + medals_catalog + user_medals once per boot/session.
 * Concurrent callers share the same in-flight promise.
 * Merges any optimistic / local unlocked ids so in-flight awards are not wiped.
 */
export async function ensureProgressLoaded(
  clients: AppwriteClients,
  userId: string,
  opts?: { force?: boolean },
): Promise<ProgressSnapshot | null> {
  if (
    !opts?.force &&
    snap &&
    snap.userId === userId &&
    snap.serverHydrated &&
    snap.catalog.length
  ) {
    return snap;
  }
  if (!opts?.force && inflight) return inflight;

  // Preserve optimistic ids across the network round-trip.
  const priorIds =
    snap?.userId === userId ? new Set(snap.unlockedIds) : new Set<string>();
  for (const id of readLocalUnlockedMedals(userId)) priorIds.add(id);

  inflight = (async () => {
    try {
      if (opts?.force) invalidateUserMedalsCache(userId);
      const [profile, catalog, userMedals] = await Promise.all([
        getProfileForCurrentUser(clients).catch(() => snap?.profile ?? null),
        listMedalsCatalog(clients),
        listUserMedals(clients, userId, { force: Boolean(opts?.force) }),
      ]);
      const unlockedIds = new Set(userMedals.map((m) => m.medal_id));
      for (const id of priorIds) unlockedIds.add(id);
      const mergedMedals = [
        ...userMedals,
        ...[...priorIds]
          .filter((id) => !userMedals.some((m) => m.medal_id === id))
          .map((medal_id) => ({
            id: `local-${medal_id}`,
            user_id: userId,
            medal_id,
            unlocked_at: new Date().toISOString(),
          })),
      ];
      snap = {
        userId,
        profile,
        catalog,
        userMedals: mergedMedals,
        unlockedIds,
        loadedAt: Date.now(),
        serverHydrated: true,
      };
      seedUserMedalsCache(userId, mergedMedals);
      persistLocalUnlockedMedals(userId, unlockedIds);
      emit();
      return snap;
    } catch {
      return snap;
    } finally {
      inflight = null;
    }
  })();

  return inflight;
}

export function clearProgressStore(): void {
  snap = null;
  inflight = null;
  invalidateUserMedalsCache();
  emit();
}
