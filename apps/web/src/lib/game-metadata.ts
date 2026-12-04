/**
 * Browser client for Worker `/api/game-metadata`.
 * Never holds RA / SteamGridDB platform keys — those stay Worker secrets.
 * Durable client cache: static metadata is sent once and reused until TTL.
 */

import {
  emptyGameMetadata,
  gameMetadataUrl,
  type GameMetadataRequest,
  type GameMetadataResponse,
} from "@retro-gaming/shared/roms/gameMetadata";
import { readDurableJson, writeDurableJson } from "@retro-gaming/shared";

/** Same-origin on the deployed Worker; override for local smoke. */
export function workerOrigin(): string {
  if (typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin;
  }
  return (
    process.env.NEXT_PUBLIC_VEXIS_WORKER_ORIGIN?.replace(/\/$/, "") || ""
  );
}

function metadataCacheParts(params: GameMetadataRequest): string[] {
  return [
    (params.title || "").trim().toLowerCase(),
    (params.system || "").trim().toLowerCase(),
    (params.extension || "").trim().toLowerCase(),
    (params.md5 || "").trim().toLowerCase(),
    (params.crc32 || "").trim().toLowerCase(),
    params.raGameId != null ? String(params.raGameId) : "",
  ];
}

export async function fetchGameMetadata(
  params: GameMetadataRequest,
  init?: RequestInit,
): Promise<GameMetadataResponse> {
  const parts = metadataCacheParts(params);
  const cached = readDurableJson<GameMetadataResponse>(
    "gameMetadata",
    ...parts,
  );
  if (cached && typeof cached === "object") {
    return {
      ...emptyGameMetadata(),
      ...cached,
      cached: true,
      screenshots: Array.isArray(cached.screenshots) ? cached.screenshots : [],
      sources: Array.isArray(cached.sources) ? cached.sources : [],
    };
  }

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
    const data = (await res.json()) as GameMetadataResponse;
    const normalized = {
      ...emptyGameMetadata(),
      ...data,
      screenshots: Array.isArray(data.screenshots) ? data.screenshots : [],
      sources: Array.isArray(data.sources) ? data.sources : [],
    };
    if (normalized.enriched || normalized.coverUrl || normalized.title) {
      writeDurableJson("gameMetadata", normalized, ...parts);
    }
    return normalized;
  } catch {
    return emptyGameMetadata();
  }
}

export type { GameMetadataRequest, GameMetadataResponse };
