"use client";

import { ConvexReactClient } from "convex/react";
import { getConvexUrl } from "@retro-gaming/shared";

let client: ConvexReactClient | null | undefined;

/** Singleton Convex client for the web companion (public URL only). */
export function getConvexReactClient(): ConvexReactClient | null {
  if (client !== undefined) return client;
  const url = getConvexUrl()?.trim() ?? "";
  client = url ? new ConvexReactClient(url) : null;
  return client;
}
