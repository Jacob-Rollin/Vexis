import { ConvexReactClient } from "convex/react";

let client: ConvexReactClient | null | undefined;

/** Singleton Convex client for the desktop renderer (Vite public URL only). */
export function getConvexReactClient(): ConvexReactClient | null {
  if (client !== undefined) return client;
  const url = String(import.meta.env.VITE_CONVEX_URL ?? "").trim();
  client = url ? new ConvexReactClient(url) : null;
  return client;
}
