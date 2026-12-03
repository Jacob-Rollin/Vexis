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
  useMedalUnlock,
  type AuthSession,
} from "@retro-gaming/shared";
import { getAppwrite } from "../lib/appwrite";
import { listFavorites } from "../lib/favorites";
import {
  getPlayStats,
  medalIdsForLibrary,
  medalIdsForPlayStats,
} from "../lib/medalProgressLocal";
import { pushLocalNotification } from "../lib/notifications";

function notifyMedal(userId: string, medalId: string) {
  const medal = medalById(medalId);
  pushLocalNotification(userId, {
    id: `medal-${medalId}-${Date.now()}`,
    kind: "medal",
    title: "Medal unlocked",
    body: medal?.title ?? medalId.replace(/^sys_/, "").replace(/_/g, " "),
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
   * Toast-only celebrate (no Function call) — weekly bounty claims after
   * awardKey write, when unlock would skip the FIFO toast as alreadyHad.
   */
  celebrateRef?: MutableRefObject<((medalId: string) => void) | null>;
  /** Local library snapshot for depth / systems medals. */
  libraryGames?: Array<{ consoleSystem?: string | null; customCoverOverride?: boolean }>;
  friendsCount?: number;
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
    celebrateRef.current = (medalId: string) => {
      medals.celebrate(medalId);
      notifyMedal(userId, medalId);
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
