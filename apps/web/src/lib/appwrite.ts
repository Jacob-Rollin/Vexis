"use client";

import { createAppwriteClient, type AppwriteClients } from "@retro-gaming/shared";

let cached: AppwriteClients | null | undefined;

/** Browser Appwrite clients for the companion (public env only). */
export function getAppwrite(): AppwriteClients | null {
  if (cached !== undefined) return cached;
  cached = createAppwriteClient({
    endpoint: process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT,
    projectId: process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID,
    databaseId: process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID,
  });
  return cached;
}
