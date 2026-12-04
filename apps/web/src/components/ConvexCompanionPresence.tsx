"use client";

import { useConvexAuth } from "convex/react";
import { useConvexPresenceHeartbeat } from "../hooks/useConvexPresenceHeartbeat";

/**
 * Layout-level presence — one instance under ConvexAuthProvider so signed-in
 * companion sessions stay Online across routes (not only on Messages).
 */
export default function ConvexCompanionPresence() {
  const { isAuthenticated } = useConvexAuth();
  useConvexPresenceHeartbeat(isAuthenticated);
  return null;
}
