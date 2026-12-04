import { createAppwriteClient, type AppwriteClients } from "@retro-gaming/shared";

/**
 * Always null — Appwrite hard-cut. Desktop social/auth is Convex-only
 * (`VITE_DATA_BACKEND=convex`). Call sites already no-op without clients.
 */
export function getAppwrite(): AppwriteClients | null {
  return createAppwriteClient();
}
