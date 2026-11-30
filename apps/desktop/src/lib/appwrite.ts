import { createAppwriteClient, type AppwriteClients } from "@retro-gaming/shared";

let cached: AppwriteClients | null | undefined;

/** Renderer Appwrite clients (Vite public env only). */
export function getAppwrite(): AppwriteClients | null {
  if (cached !== undefined) return cached;
  cached = createAppwriteClient({
    endpoint: import.meta.env.VITE_APPWRITE_ENDPOINT,
    projectId: import.meta.env.VITE_APPWRITE_PROJECT_ID,
    databaseId: import.meta.env.VITE_APPWRITE_DATABASE_ID,
  });
  return cached;
}
