"use client";

import { useEffect, useRef } from "react";
import { useMutation } from "convex/react";
import { api } from "../../../../convex/_generated/api";

const HEARTBEAT_MS = 60_000;

/**
 * Throttled presence heartbeat — one mutation / minute while the tab is visible.
 * Keeps `in_game` / online fresh for friends without spamming Convex.
 */
export function useConvexPresenceHeartbeat(enabled: boolean) {
  const heartbeat = useMutation(api.profiles.heartbeat);
  const lastRef = useRef(0);

  useEffect(() => {
    if (!enabled) return;

    const tick = () => {
      if (document.visibilityState === "hidden") return;
      const now = Date.now();
      if (now - lastRef.current < HEARTBEAT_MS - 1000) return;
      lastRef.current = now;
      void heartbeat({}).catch(() => undefined);
    };

    tick();
    const id = window.setInterval(tick, HEARTBEAT_MS);
    const onVis = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [enabled, heartbeat]);
}
