"use client";

import { useEffect, useRef } from "react";
import { useMutation } from "convex/react";
import { AWAY_AFTER_MS } from "@retro-gaming/shared";
import { api } from "../../../../convex/_generated/api";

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

/**
 * Companion-wide presence while signed in (mount under ConvexAuthProvider).
 *
 * Semantics (shared with desktop via resolvePresence + last_seen):
 * - Active visible session → Online (status + throttled heartbeat ≤1/min)
 * - Tab hidden / idle → stay Online briefly; after ~5 min no beat → Away
 * - Does **not** write Offline on visibilitychange/hide (Safari minimize was
 *   too aggressive in the prior companion heartbeat)
 * - Sign-out / auth lost → Offline (session gone); pagehide best-effort offline
 * - Free-tier: no extra subscriptions; heartbeat only while signed in + active
 * - Skip redundant setStatus({online}) within ~25s after a successful online write
 */
export function useConvexPresenceHeartbeat(enabled: boolean) {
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

  // Session gone → Offline (only after we were signed in — skip guest paint).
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
    if (!enabled) return;

    const noteActivity = () => {
      const wasIdle = Date.now() - lastActivityRef.current >= AWAY_AFTER_MS;
      lastActivityRef.current = Date.now();
      if (document.visibilityState !== "visible") return;
      if (wasIdle) {
        markOnline();
        lastBeatRef.current = 0;
        tickBeat();
      }
    };

    const tickBeat = () => {
      if (document.visibilityState === "hidden") return;
      const now = Date.now();
      // Idle / AFK — pause heartbeats so last_seen ages into Away, then Offline.
      if (now - lastActivityRef.current >= AWAY_AFTER_MS) return;
      if (now - lastBeatRef.current < HEARTBEAT_MS - 1000) return;
      // Coalesce with a just-written setStatus({online}) — Free-tier.
      if (now - lastOnlineWriteRef.current < HEARTBEAT_AFTER_ONLINE_SKIP_MS) {
        return;
      }
      lastBeatRef.current = now;
      void heartbeatRef.current({}).catch(() => undefined);
    };

    if (document.visibilityState === "visible") {
      lastActivityRef.current = Date.now();
      markOnline();
      tickBeat();
    }

    const id = window.setInterval(tickBeat, HEARTBEAT_MS);
    const onVis = () => {
      if (document.visibilityState === "visible") {
        lastActivityRef.current = Date.now();
        markOnline();
        lastBeatRef.current = 0;
        tickBeat();
      }
      // Hidden: keep status online; stop beats via tickBeat visibility check.
      // resolvePresence → Away after ~5 min, Offline after long-dead.
    };
    const onPageHide = () => {
      if (!enabledRef.current) return;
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
  }, [enabled]);
}
