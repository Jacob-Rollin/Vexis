"use client";

import { createAppwriteClient, type AppwriteClients } from "@retro-gaming/shared";

/**
 * Always null — Appwrite hard-cut. Kept so call sites compile;
 * they already no-op when clients are missing.
 */
export function getAppwrite(): AppwriteClients | null {
  return createAppwriteClient();
}
