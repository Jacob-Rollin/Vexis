"use client";

import { ConvexReactClient } from "convex/react";
import { getConvexUrl } from "@retro-gaming/shared";

let client: ConvexReactClient | null | undefined;

/** Singleton Convex client for the web companion (public URL only). */
export function getConvexReactClient(): ConvexReactClient | null {
  if (client !== undefined) return client;
  const url = getConvexUrl()?.trim() ?? "";
  // Companion SPA navigates constantly; Convex's default beforeunload prompt
  // ("Leave site? Changes you made may not be saved.") fires on in-flight
  // mutations (presence heartbeat / shelf upsert) — disable for web.
  client = url
    ? new ConvexReactClient(url, { unsavedChangesWarning: false })
    : null;
  return client;
}
