/**
 * Browser client for Worker `/api/game-metadata`.
 * Never holds RA / SteamGridDB platform keys — those stay Worker secrets.
 */

import {
  emptyGameMetadata,
  gameMetadataUrl,
  type GameMetadataRequest,
  type GameMetadataResponse,
} from "@retro-gaming/shared/roms/gameMetadata";

/** Same-origin on the deployed Worker; override for local smoke. */
export function workerOrigin(): string {
  if (typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin;
  }
  return (
    process.env.NEXT_PUBLIC_VEXIS_WORKER_ORIGIN?.replace(/\/$/, "") || ""
  );
}

export async function fetchGameMetadata(
  params: GameMetadataRequest,
  init?: RequestInit,
): Promise<GameMetadataResponse> {
  const origin = workerOrigin();
  if (!origin) return emptyGameMetadata();
  const url = gameMetadataUrl(origin, params);
  try {
    const res = await fetch(url, {
      ...init,
      headers: {
        Accept: "application/json",
        ...(init?.headers || {}),
      },
    });
    if (!res.ok) return emptyGameMetadata();
    return (await res.json()) as GameMetadataResponse;
  } catch {
    return emptyGameMetadata();
  }
}

export type { GameMetadataRequest, GameMetadataResponse };
