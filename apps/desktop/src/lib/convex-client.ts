import { ConvexReactClient } from "convex/react";
import { getConvexUrl } from "@retro-gaming/shared";

let client: ConvexReactClient | null | undefined;

/** Singleton Convex client for the desktop renderer (Vite public URL only). */
export function getConvexReactClient(): ConvexReactClient | null {
  if (client !== undefined) return client;
  const fromVite = String(import.meta.env.VITE_CONVEX_URL ?? "").trim();
  const url = fromVite || getConvexUrl()?.trim() || "";
  client = url ? new ConvexReactClient(url) : null;
  return client;
}
