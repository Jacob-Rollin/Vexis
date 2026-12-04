"use client";

import { ConvexReactClient } from "convex/react";

let client: ConvexReactClient | null | undefined;

/** Singleton Convex client for the web companion (public URL only). */
export function getConvexReactClient(): ConvexReactClient | null {
  if (client !== undefined) return client;
  const url = process.env.NEXT_PUBLIC_CONVEX_URL?.trim() ?? "";
  client = url ? new ConvexReactClient(url) : null;
  return client;
}
