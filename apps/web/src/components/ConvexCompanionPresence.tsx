"use client";

import { useMutation } from "convex/react";
import { usePlayStreakSync } from "@retro-gaming/shared";
import { api } from "../../../../convex/_generated/api";
import { useConvexPresenceHeartbeat } from "../hooks/useConvexPresenceHeartbeat";
import { useConvexMyProfile } from "./ConvexMyProfileProvider";

/**
 * Layout-level presence — one instance under ConvexMyProfileProvider so
 * signed-in companion sessions stay Online and count toward the play streak
 * across routes (not only on Messages or Profile).
 * AFK: hidden/idle pauses heartbeats → Away after ~5 min (not immediate Offline).
 */
export default function ConvexCompanionPresence() {
  const { isAuthenticated, me } = useConvexMyProfile();
  useConvexPresenceHeartbeat(isAuthenticated);
  const updateMine = useMutation(api.profiles.updateMine);
  usePlayStreakSync({
    userId: isAuthenticated && me ? me.user_id : null,
    cloud: me,
    send: updateMine,
  });
  return null;
}
