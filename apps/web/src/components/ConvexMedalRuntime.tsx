"use client";

import { useEffect, useRef } from "react";
import { useMutation } from "convex/react";
import { isNightOwlLocalHour } from "@retro-gaming/shared";
import { api } from "../../../../convex/_generated/api";

/**
 * Convex system-medal triggers (no Appwrite Function).
 * Same Night Owl local-clock rule as desktop / WebMedalRuntime.
 */
const NIGHT_OWL_SESSION_KEY = "vexis.nightOwl.sessionFired";

export default function ConvexMedalRuntime({ enabled }: { enabled: boolean }) {
  const award = useMutation(api.medals.awardMedal);
  const nightOwlFired = useRef(false);

  useEffect(() => {
    if (!enabled || nightOwlFired.current) return;
    if (!isNightOwlLocalHour(new Date())) return;
    try {
      if (sessionStorage.getItem(NIGHT_OWL_SESSION_KEY) === "1") {
        nightOwlFired.current = true;
        return;
      }
    } catch {
      /* private mode */
    }
    nightOwlFired.current = true;
    try {
      sessionStorage.setItem(NIGHT_OWL_SESSION_KEY, "1");
    } catch {
      /* ignore */
    }
    void award({ medalId: "sys_night_owl" }).catch(() => undefined);
  }, [enabled, award]);

  return null;
}
