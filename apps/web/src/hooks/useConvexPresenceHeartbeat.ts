"use client";

import { useEffect, useRef } from "react";
import { useMutation } from "convex/react";
import { api } from "../../../../convex/_generated/api";

const HEARTBEAT_MS = 60_000;

/**
 * Companion-wide presence while signed in (mount under ConvexAuthProvider).
 * - Marks Online when the tab is visible; Offline when hidden
 * - Heartbeats ≤1/min so last_seen stays fresh (stale in_game checks)
 * - Does **not** write Offline on unmount — SiteChrome remounts on nav;
 *   page-scoped Offline was flipping profiles to Offline after leaving Messages
 */
export function useConvexPresenceHeartbeat(enabled: boolean) {
  const heartbeat = useMutation(api.profiles.heartbeat);
  const setStatus = useMutation(api.profiles.setStatus);
  const lastBeatRef = useRef(0);

  useEffect(() => {
    if (!enabled) return;

    const markOnline = () => {
      void setStatus({ status: "online" }).catch(() => undefined);
    };
    const markOffline = () => {
      void setStatus({ status: "offline" }).catch(() => undefined);
    };

    const tickBeat = () => {
      if (document.visibilityState === "hidden") return;
      const now = Date.now();
      if (now - lastBeatRef.current < HEARTBEAT_MS - 1000) return;
      lastBeatRef.current = now;
      void heartbeat({}).catch(() => undefined);
    };

    if (document.visibilityState === "visible") {
      markOnline();
      tickBeat();
    }

    const id = window.setInterval(tickBeat, HEARTBEAT_MS);
    const onVis = () => {
      if (document.visibilityState === "visible") {
        markOnline();
        tickBeat();
      } else {
        markOffline();
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
      // Intentionally no Offline write here — layout/nav remounts this hook.
    };
  }, [enabled, heartbeat, setStatus]);
}
