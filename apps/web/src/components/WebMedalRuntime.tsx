"use client";

import { useEffect, useRef } from "react";
import {
  MedalToast,
  isNightOwlLocalHour,
  useMedalUnlock,
  type AuthSession,
} from "@retro-gaming/shared";
import { getAppwrite } from "../lib/appwrite";

type Props = {
  session: AuthSession;
};

/**
 * Web/mobile system-medal triggers that must share desktop local-clock rules.
 * Mount once under SiteChrome while signed in.
 */
export default function WebMedalRuntime({ session }: Props) {
  const clients = getAppwrite();
  const userId = session.user.$id;
  const medals = useMedalUnlock({
    clients,
    userId,
    enabled: Boolean(clients && userId),
  });

  // Night Owl — midnight–5 AM client local wall clock (same helper as desktop).
  // Once-guard: unlock identity used to change every render and re-hit awardMedal.
  const nightOwlFired = useRef(false);
  const unlock = medals.unlock;
  useEffect(() => {
    if (nightOwlFired.current) return;
    if (!isNightOwlLocalHour(new Date())) return;
    nightOwlFired.current = true;
    void unlock("sys_night_owl");
  }, [unlock]);

  if (!medals.currentToast) return null;

  return (
    <div className="medal-toast-host">
      <MedalToast
        medal={medals.currentToast.medal}
        vxScore={medals.currentToast.vx_score}
        syncLevel={medals.currentToast.sync_level}
        onDismiss={medals.dismissToast}
      />
    </div>
  );
}
