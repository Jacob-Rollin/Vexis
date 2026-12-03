import {
  useCallback,
  useEffect,
  useRef,
  type MutableRefObject,
} from "react";
import {
  MedalToast,
  isNightOwlLocalHour,
  medalById,
  syncRaHardcoreUnlocks,
  useMedalUnlock,
  type AuthSession,
  type MedalCatalogEntry,
} from "@retro-gaming/shared";
import { getAppwrite } from "../lib/appwrite";
import { listFavorites } from "../lib/favorites";
import {
  getPlayStats,
  medalIdsForLibrary,
  medalIdsForPlayStats,
} from "../lib/medalProgressLocal";
import { pushLocalNotification } from "../lib/notifications";

export type MedalCelebrateOpts = {
  vx_score?: number;
  sync_level?: number;
  medal?: MedalCatalogEntry | null;
};

function notifyMedal(
  userId: string,
  medalId: string,
  medal?: MedalCatalogEntry | null,
) {
  const resolved = medal ?? medalById(medalId);
  pushLocalNotification(userId, {
    id: `medal-${medalId}-${Date.now()}`,
    kind: "medal",
    title: "Medal unlocked",
    body:
      resolved?.title ?? medalId.replace(/^sys_/, "").replace(/_/g, " "),
    medalId,
  });
  window.dispatchEvent(new Event("vexis:notifications"));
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
  /** Current session game for focused mid-play RA sync. */
  activeRaTarget?: {
    raGameId: number;
    gameId?: string | null;
    title?: string | null;
  } | null;
};

const KONAMI = [
  "ArrowUp",
  "ArrowUp",
  "ArrowDown",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "ArrowLeft",
  "ArrowRight",
  "KeyB",
  "KeyA",
] as const;

/**
 * Owns Medal toast FIFO + detectable unlock triggers for the desktop shell.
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
  activeRaTarget = null,
}: Props) {
  const clients = getAppwrite();
  const userId = session.user.$id;
  const bootFired = useRef(false);
  const padNavFired = useRef(false);
  const konamiIdx = useRef(0);

  const medals = useMedalUnlock({
    clients,
    userId,
    enabled: Boolean(clients),
    onProfileProgress: onProgress,
  });

  const unlock = useCallback(
    (medalId: string) => {
      void medals.unlock(medalId).then((result) => {
        if (!result) return;
        if (result.awarded || result.alreadyHad) {
          persistUnlocked(userId, medalId);
        }
        if (result.awarded) notifyMedal(userId, medalId);
        if (result.pioneer && (result.pioneer.awarded || result.pioneer.alreadyHad)) {
          persistUnlocked(userId, result.pioneer.medalId);
        }
        if (result.pioneer?.awarded) {
          notifyMedal(userId, result.pioneer.medalId);
        }
      });
    },
    [medals, userId],
  );

  useEffect(() => {
    unlockRef.current = unlock;
    return () => {
      unlockRef.current = null;
    };
  }, [unlock, unlockRef]);

  useEffect(() => {
    if (!celebrateRef) return;
    celebrateRef.current = (medalId: string, opts?: MedalCelebrateOpts) => {
      medals.celebrate(medalId, opts);
      notifyMedal(userId, medalId, opts?.medal);
      persistUnlocked(userId, medalId);
    };
    return () => {
      celebrateRef.current = null;
    };
  }, [celebrateRef, medals, userId]);

  // Mirror server unlocks into local showcase cache
  useEffect(() => {
    for (const id of medals.unlockedIds) {
      persistUnlocked(userId, id);
    }
  }, [medals.unlockedIds, userId]);

  // First boot into console
  useEffect(() => {
    if (bootFired.current) return;
    bootFired.current = true;
    unlock("sys_first_boot");
  }, [unlock]);

  // Night Owl — midnight–5 AM client local wall clock (never UTC/server).
  useEffect(() => {
    if (isNightOwlLocalHour(new Date())) {
      unlock("sys_night_owl");
    }
  }, [unlock]);

  // Fullscreen
  useEffect(() => {
    if (fullscreen) unlock("sys_fullscreen");
  }, [fullscreen, unlock]);

  // Emulator path already set
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const settings = await window.retroConsole?.settings?.get();
      if (cancelled || !settings) return;
      if (settings.emulatorPath?.trim()) unlock("sys_emulator_path");
    })();
    return () => {
      cancelled = true;
    };
  }, [unlock]);

  // Avatar already set
  useEffect(() => {
    if (session.profile?.avatar_url) unlock("sys_set_avatar");
  }, [session.profile?.avatar_url, unlock]);

  // Display name / bio already customized
  useEffect(() => {
    const p = session.profile;
    if (!p) return;
    const customName =
      Boolean(p.display_name?.trim()) &&
      p.display_name !== p.username;
    const hasBio = Boolean(p.bio?.trim());
    if (customName || hasBio) unlock("sys_profile_bio");
  }, [session.profile, unlock]);

  // Favorites ≥ 5
  useEffect(() => {
    if (listFavorites(userId).length >= 5) unlock("sys_favorites_5");
  }, [userId, unlock]);

  // RA username already linked
  useEffect(() => {
    if (session.profile?.ra_username?.trim()) unlock("sys_ra_linked");
  }, [session.profile?.ra_username, unlock]);

  // Periodic hardcore RA → medal sync (Worker progress + awardMedal Function).
  // While playing: poll the active game often so Vexis toasts replace RA placards.
  const celebrateFn = medals.celebrate;
  const raGameKey = libraryGames
    .map((g) => g.raGameId)
    .filter((id): id is number => typeof id === "number" && id > 0)
    .slice(0, 12)
    .join(",");
  const activeRaKey = activeRaTarget?.raGameId
    ? String(activeRaTarget.raGameId)
    : "";
  useEffect(() => {
    const raUser = session.profile?.ra_username?.trim();
    if (!clients || !raUser) return;

    const libraryTargets = libraryGames
      .filter(
        (g) =>
          typeof g.raGameId === "number" &&
          Number.isFinite(g.raGameId) &&
          (g.raGameId as number) > 0,
      )
      .slice(0, 12)
      .map((g) => ({
        raGameId: g.raGameId as number,
        gameId: g.remoteGameId ?? g.id ?? null,
        title: g.title ?? null,
      }));

    const playing =
      emulatorRunning &&
      activeRaTarget &&
      Number.isFinite(activeRaTarget.raGameId) &&
      activeRaTarget.raGameId > 0
        ? [
            {
              raGameId: activeRaTarget.raGameId,
              gameId: activeRaTarget.gameId ?? null,
              title: activeRaTarget.title ?? null,
            },
          ]
        : null;

    const targets = playing ?? libraryTargets;
    if (!targets.length) return;

    let cancelled = false;
    async function run() {
      const sync = await syncRaHardcoreUnlocks(clients!, {
        username: raUser!,
        targets,
        limit: playing ? 24 : 16,
      }).catch(() => null);
      if (cancelled || !sync) return;
      for (const award of sync.awards) {
        if (award.awarded && award.medalId) {
          celebrateFn(award.medalId, {
            vx_score: award.vx_score,
            sync_level: award.sync_level,
            medal: award.medal,
          });
          notifyMedal(userId, award.medalId, award.medal);
          persistUnlocked(userId, award.medalId);
        }
      }
      if (
        sync.awarded > 0 &&
        typeof sync.lastVx === "number" &&
        onProgress
      ) {
        onProgress(sync.lastVx, sync.lastSync ?? 1);
      }
    }
    void run();
    // Mid-play: ~45s so unlocks surface as Vexis toasts without RA placards.
    // Idle: 15 min background catch-up across recent library games.
    const intervalMs = playing ? 45_000 : 15 * 60 * 1000;
    const timer = window.setInterval(() => void run(), intervalMs);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
    // libraryGames identity changes often — key off raGameKey / activeRaKey.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional
  }, [
    clients,
    session.profile?.ra_username,
    raGameKey,
    activeRaKey,
    emulatorRunning,
    celebrateFn,
    userId,
    onProgress,
  ]);

  // Library depth + systems
  useEffect(() => {
    for (const id of medalIdsForLibrary(libraryGames)) unlock(id);
    if (libraryGames.some((g) => g.customCoverOverride)) {
      unlock("sys_cover_curator");
    }
  }, [libraryGames, unlock]);

  // Friends depth
  useEffect(() => {
    if (friendsCount >= 5) unlock("sys_friends_5");
  }, [friendsCount, unlock]);

  // Playtime / sessions / streaks from local counters
  useEffect(() => {
    for (const id of medalIdsForPlayStats(getPlayStats(userId))) unlock(id);
  }, [userId, unlock]);

  // Dual pads + first controller nav
  useEffect(() => {
    function checkPads() {
      const pads = navigator.getGamepads?.() ?? [];
      const connected = pads.filter(Boolean).length;
      if (connected >= 2) unlock("sys_dual_pads");
    }
    checkPads();
    window.addEventListener("gamepadconnected", checkPads);
    const poll = window.setInterval(checkPads, 4000);
    return () => {
      window.removeEventListener("gamepadconnected", checkPads);
      window.clearInterval(poll);
    };
  }, [unlock]);

  // First gamepad confirm / directional input → Pad Pilot
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      // Keyboard arrows also count as console nav once
      if (
        !padNavFired.current &&
        (e.key === "ArrowUp" ||
          e.key === "ArrowDown" ||
          e.key === "ArrowLeft" ||
          e.key === "ArrowRight")
      ) {
        // Prefer true gamepad for this Medal — skip keyboard-only
      }
    }

    let raf = 0;
    let prevConfirm = false;
    const tick = () => {
      const pads = navigator.getGamepads?.() ?? [];
      for (const pad of pads) {
        if (!pad) continue;
        const confirm = pad.buttons[0]?.pressed ?? false;
        const moved =
          (pad.buttons[12]?.pressed ||
            pad.buttons[13]?.pressed ||
            pad.buttons[14]?.pressed ||
            pad.buttons[15]?.pressed ||
            Math.abs(pad.axes[0] ?? 0) > 0.55 ||
            Math.abs(pad.axes[1] ?? 0) > 0.55) ??
          false;
        if (!padNavFired.current && (confirm || moved)) {
          if (!prevConfirm || moved) {
            padNavFired.current = true;
            unlock("sys_controller_nav");
          }
        }
        prevConfirm = confirm;
        if ((navigator.getGamepads?.() ?? []).filter(Boolean).length >= 2) {
          unlock("sys_dual_pads");
        }
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    window.addEventListener("keydown", onKey);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKey);
    };
  }, [unlock]);

  // Konami code
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const expected = KONAMI[konamiIdx.current];
      const code = e.code;
      if (code === expected) {
        konamiIdx.current += 1;
        if (konamiIdx.current >= KONAMI.length) {
          konamiIdx.current = 0;
          unlock("sys_konami");
        }
      } else {
        konamiIdx.current = code === KONAMI[0] ? 1 : 0;
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [unlock]);

  return (
    <>
      {medals.currentToast ? (
        <div className="medal-toast-host">
          <MedalToast
            medal={medals.currentToast.medal}
            vxScore={medals.currentToast.vx_score}
            syncLevel={medals.currentToast.sync_level}
            onDismiss={medals.dismissToast}
            durationMs={10000}
          />
        </div>
      ) : null}
    </>
  );
}

export type MedalUnlockFn = (medalId: string) => void;

function persistUnlocked(userId: string, medalId: string): void {
  try {
    const key = `vexis.medals.unlocked.${userId}`;
    const raw = window.localStorage.getItem(key);
    const list: string[] = raw ? (JSON.parse(raw) as string[]) : [];
    if (!list.includes(medalId)) {
      list.push(medalId);
      window.localStorage.setItem(key, JSON.stringify(list));
    }
  } catch {
    // ignore
  }
}
