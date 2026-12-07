import { useEffect, useRef } from "react";
import { useMutation } from "convex/react";
import { AWAY_AFTER_MS } from "@retro-gaming/shared";
import { api } from "../../../../convex/_generated/api";
import {
  getPresencePreference,
  isManualAway,
} from "../lib/presencePreference";

const HEARTBEAT_MS = 60_000;
/** Client skip window — server also short-circuits writes within 30s. */
const ONLINE_WRITE_SKIP_MS = 25_000;
/**
 * setStatus({online}) already bumps last_seen_ms. Calling heartbeat within the
 * server's 45s no-op window still bills a Convex mutation — skip it client-side.
 */
const HEARTBEAT_AFTER_ONLINE_SKIP_MS = 45_000;

const ACTIVITY_EVENTS: (keyof WindowEventMap)[] = [
  "pointerdown",
  "pointermove",
  "keydown",
  "wheel",
  "touchstart",
];

type Options = {
  enabled: boolean;
  userId: string | null;
  /** When true (emulator running), keep heartbeats so in_game stays fresh. */
  forceBeat?: boolean;
};

/**
 * Desktop Convex presence — same Online / Away / Offline semantics as companion.
 * Free-tier: throttled heartbeat only while signed in; no extra subscriptions.
 *
 * - Active → Online + ≤1/min heartbeat
 * - Idle / minimized / manual Away → pause beats → Away after ~5 min
 * - Appear Offline preference → write offline, no beats
 * - Disable / quit → Offline
 * - Skip redundant setStatus({online}) within ~25s after a successful online write
 */
export function useConvexPresenceHeartbeat({
  enabled,
  userId,
  forceBeat = false,
}: Options): void {
  const heartbeat = useMutation(api.profiles.heartbeat);
  const setStatus = useMutation(api.profiles.setStatus);
  const lastBeatRef = useRef(0);
  const lastActivityRef = useRef(Date.now());
  const lastOnlineWriteRef = useRef(0);
  const setStatusRef = useRef(setStatus);
  setStatusRef.current = setStatus;
  const heartbeatRef = useRef(heartbeat);
  heartbeatRef.current = heartbeat;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const wasEnabledRef = useRef(false);
  const forceBeatRef = useRef(forceBeat);
  forceBeatRef.current = forceBeat;
  const userIdRef = useRef(userId);
  userIdRef.current = userId;

  const markOnline = () => {
    const now = Date.now();
    if (now - lastOnlineWriteRef.current < ONLINE_WRITE_SKIP_MS) return;
    lastOnlineWriteRef.current = now;
    void setStatusRef.current({ status: "online" }).catch(() => {
      lastOnlineWriteRef.current = 0;
    });
  };
  const markOffline = () => {
    lastOnlineWriteRef.current = 0;
    void setStatusRef.current({ status: "offline" }).catch(() => undefined);
  };

  useEffect(() => {
    if (enabled) {
      wasEnabledRef.current = true;
      return;
    }
    if (!wasEnabledRef.current) return;
    wasEnabledRef.current = false;
    markOffline();
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !userId) return;

    const preferOffline = () =>
      getPresencePreference(userIdRef.current || "", "online") === "offline";
    const preferAway = () => isManualAway(userIdRef.current || "");

    const noteActivity = () => {
      if (preferOffline() || preferAway()) return;
      const wasIdle = Date.now() - lastActivityRef.current >= AWAY_AFTER_MS;
      lastActivityRef.current = Date.now();
      if (document.visibilityState !== "visible" && !forceBeatRef.current) {
        return;
      }
      if (wasIdle) {
        markOnline();
        lastBeatRef.current = 0;
        tickBeat();
      }
    };

    const tickBeat = () => {
      if (preferOffline()) return;
      if (preferAway() && !forceBeatRef.current) return;
      if (document.visibilityState === "hidden" && !forceBeatRef.current) {
        return;
      }
      const now = Date.now();
      if (
        !forceBeatRef.current &&
        now - lastActivityRef.current >= AWAY_AFTER_MS
      ) {
        return;
      }
      if (now - lastBeatRef.current < HEARTBEAT_MS - 1000) return;
      // Coalesce with a just-written setStatus({online}) — Free-tier.
      if (now - lastOnlineWriteRef.current < HEARTBEAT_AFTER_ONLINE_SKIP_MS) {
        return;
      }
      lastBeatRef.current = now;
      void heartbeatRef.current({}).catch(() => undefined);
    };

    if (preferOffline()) {
      markOffline();
    } else if (document.visibilityState === "visible" || forceBeat) {
      lastActivityRef.current = Date.now();
      if (!preferAway()) markOnline();
      tickBeat();
    }

    const id = window.setInterval(tickBeat, HEARTBEAT_MS);
    const onVis = () => {
      if (preferOffline()) return;
      if (document.visibilityState === "visible") {
        lastActivityRef.current = Date.now();
        if (!preferAway()) {
          markOnline();
          lastBeatRef.current = 0;
          tickBeat();
        }
      }
    };
    const onPageHide = () => {
      if (!enabledRef.current) return;
      if (preferOffline()) return;
      // Closing the shell → Offline; minimize alone is Away via paused beats.
      markOffline();
    };

    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", onPageHide);
    for (const ev of ACTIVITY_EVENTS) {
      window.addEventListener(ev, noteActivity, { passive: true });
    }

    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", onPageHide);
      for (const ev of ACTIVITY_EVENTS) {
        window.removeEventListener(ev, noteActivity);
      }
    };
  }, [enabled, userId, forceBeat]);
}
