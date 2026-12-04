"use client";

import { useEffect, useRef } from "react";
import { useMutation } from "convex/react";
import { isNightOwlLocalHour } from "@retro-gaming/shared";
import { api } from "../../../../convex/_generated/api";

/**
 * Convex system-medal triggers (no Appwrite Function).
 * Same Night Owl local-clock rule as desktop / WebMedalRuntime.
 */
export default function ConvexMedalRuntime({ enabled }: { enabled: boolean }) {
  const award = useMutation(api.medals.awardMedal);
  const nightOwlFired = useRef(false);

  useEffect(() => {
    if (!enabled || nightOwlFired.current) return;
    if (!isNightOwlLocalHour(new Date())) return;
    nightOwlFired.current = true;
    void award({ medalId: "sys_night_owl" }).catch(() => undefined);
  }, [enabled, award]);

  return null;
}
