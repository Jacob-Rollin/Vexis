import { useEffect, useRef } from "react";
import {
  updateProfileStatus,
  type AuthSession,
  type ProfileStatus,
} from "@retro-gaming/shared";
import { getAppwrite } from "../lib/appwrite";
import {
  getAwaySource,
  getPresencePreference,
  isManualAway,
  setPresencePreference,
} from "../lib/presencePreference";

const IDLE_MS = 5 * 60 * 1000;
const ACTIVITY_EVENTS: (keyof WindowEventMap)[] = [
  "pointerdown",
  "pointermove",
  "keydown",
  "wheel",
  "touchstart",
];

type Options = {
  userId: string;
  profileId: string | null | undefined;
  remoteStatus: ProfileStatus;
  enabled?: boolean;
  onSessionChange: (session: AuthSession) => void;
  session: AuthSession;
  /** Called on gamepad input, which fires no DOM events. */
  onPadActivity?: () => void;
};

/**
 * Auto Away after 5 minutes idle; auto Online on input when Away was idle-set.
 * Manual Away is never auto-swapped.
 *
 * Convex path: local preference only (heartbeat pauses separately so friends
 * see Away via last_seen). Appwrite path: also patches remote status online.
 */
export function useIdlePresence({
  userId,
  profileId,
  remoteStatus,
  enabled = true,
  onSessionChange,
  session,
  onPadActivity,
}: Options): void {
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const onChangeRef = useRef(onSessionChange);
  onChangeRef.current = onSessionChange;
  const remoteRef = useRef(remoteStatus);
  remoteRef.current = remoteStatus;
  const busyRef = useRef(false);
  const onPadActivityRef = useRef(onPadActivity);
  onPadActivityRef.current = onPadActivity;

  useEffect(() => {
    if (!enabled || !profileId) return;

    let idleTimer: number | null = null;
    let lastActivity = Date.now();

    const clearIdle = () => {
      if (idleTimer != null) {
        window.clearTimeout(idleTimer);
        idleTimer = null;
      }
    };

    const applyLocal = async (
      choice: "online" | "away",
      awaySource: "idle" | null,
    ) => {
      if (busyRef.current) return;
      const profile = sessionRef.current.profile;
      if (!profile) return;

      const current = getPresencePreference(userId, remoteRef.current);
      if (choice === "away" && current === "away") return;
      if (choice === "online" && current === "online") return;
      if (choice === "online" && isManualAway(userId)) return;
      if (remoteRef.current === "in_game" || remoteRef.current === "offline") {
        return;
      }
      // Appear Offline preference — don't idle-swap.
      if (current === "offline") return;

      busyRef.current = true;
      setPresencePreference(
        userId,
        choice,
        choice === "away" ? { awaySource: "idle" } : { awaySource: null },
      );
      try {
        const clients = getAppwrite();
        if (clients) {
          // Away stays `online` remotely until schema gains `away`.
          const updated = await updateProfileStatus(
            clients,
            profile.id,
            "online",
            { current: profile },
          );
          onChangeRef.current({
            user: sessionRef.current.user,
            profile: updated,
          });
        } else {
          // Convex: preference only — heartbeat pause ages last_seen → Away.
          // Do NOT bounce onSessionChange with an identical profile; that
          // re-rendered the whole shell every idle/activity flip and amplified
          // harvest work during the 0.2.57 black-screen dogfood window.
        }
      } catch {
        // Presence is best-effort.
      } finally {
        busyRef.current = false;
      }
    };

    const scheduleIdle = () => {
      clearIdle();
      const remaining = Math.max(0, IDLE_MS - (Date.now() - lastActivity));
      idleTimer = window.setTimeout(() => {
        if (isManualAway(userId)) return;
        if (remoteRef.current === "in_game" || remoteRef.current === "offline") {
          return;
        }
        const choice = getPresencePreference(userId, remoteRef.current);
        if (choice === "offline") return;
        void applyLocal("away", "idle");
      }, remaining);
    };

    const onActivity = () => {
      lastActivity = Date.now();
      if (getAwaySource(userId) === "idle") {
        void applyLocal("online", null);
      }
      scheduleIdle();
    };

    // Gamepad stick/button activity (shell may be idle with pad still used).
    let raf = 0;
    let prevPacked = "";
    const pollPad = () => {
      const pads = navigator.getGamepads?.() ?? [];
      let packed = "";
      for (const pad of pads) {
        if (!pad) continue;
        for (const btn of pad.buttons) {
          if (btn.pressed) packed += "1";
        }
        for (const axis of pad.axes) {
          if (Math.abs(axis) > 0.35) packed += "a";
        }
      }
      if (packed && packed !== prevPacked) {
        onActivity();
        onPadActivityRef.current?.();
      }
      prevPacked = packed;
      raf = window.requestAnimationFrame(pollPad);
    };
    raf = window.requestAnimationFrame(pollPad);

    for (const ev of ACTIVITY_EVENTS) {
      window.addEventListener(ev, onActivity, { passive: true });
    }
    scheduleIdle();

    return () => {
      clearIdle();
      window.cancelAnimationFrame(raf);
      for (const ev of ACTIVITY_EVENTS) {
        window.removeEventListener(ev, onActivity);
      }
    };
  }, [enabled, userId, profileId]);
}
