/**
 * Browser client for Worker `/api/game-metadata`.
 * Never holds RA / SteamGridDB platform keys — those stay Worker secrets.
 * Durable client cache: static metadata is sent once and reused until TTL.
 */

import {
  emptyGameMetadata,
  gameMetadataUrl,
  httpsArtUrl,
  isMangledRaCoverUrl,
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

/** Heal cover/banner on every metadata envelope so callers never paint mangled CDN paths. */
function normalizeMetadata(
  data: Partial<GameMetadataResponse> | null | undefined,
  cached = false,
): GameMetadataResponse {
  const base = {
    ...emptyGameMetadata(),
    ...(data || {}),
    cached,
    screenshots: Array.isArray(data?.screenshots) ? data!.screenshots : [],
    sources: Array.isArray(data?.sources) ? data!.sources : [],
  };
  return {
    ...base,
    coverUrl: httpsArtUrl(base.coverUrl) ?? null,
    bannerUrl: httpsArtUrl(base.bannerUrl) ?? null,
    titleScreenUrl: httpsArtUrl(base.titleScreenUrl) ?? null,
  };
}

export async function fetchGameMetadata(
  params: GameMetadataRequest,
  init?: RequestInit & { bypassCache?: boolean },
): Promise<GameMetadataResponse> {
  const { bypassCache, ...fetchInit } = init || {};
  const parts = metadataCacheParts(params);
  // Namespace v2: bust desktop 365d stickiness that pinned cover-less / wrong
  // CDN envelopes after #281–#283 (mobile often looked fine from older good hits).
  const CACHE_NS = "gameMetadata.v2";
  const cached = bypassCache
    ? null
    : readDurableJson<GameMetadataResponse>(CACHE_NS, ...parts);
  const cachedNormalized =
    cached && typeof cached === "object"
      ? normalizeMetadata(cached, true)
      : null;
  // Cover-less or mangled durable hits used to stick for 365d and block web
  // shelf soft-fill (letter placeholders while Worker now has art).
  const cachedCoverOk =
    !!cachedNormalized?.coverUrl &&
    !isMangledRaCoverUrl(cached?.coverUrl) &&
    !isMangledRaCoverUrl(cachedNormalized.coverUrl);
  if (cachedCoverOk) {
    return cachedNormalized!;
  }

  const origin = workerOrigin();
  if (!origin) return cachedNormalized ?? emptyGameMetadata();
  const url = gameMetadataUrl(origin, params);
  try {
    const res = await fetch(url, {
      ...fetchInit,
      headers: {
        Accept: "application/json",
        ...(fetchInit.headers || {}),
      },
    });
    if (!res.ok) return cachedNormalized ?? emptyGameMetadata();
    const data = (await res.json()) as GameMetadataResponse;
    const normalized = normalizeMetadata(data, false);
    // Only pin durable when we have a public healed cover — shelf soft-fill depends on it.
    if (normalized.coverUrl && !isMangledRaCoverUrl(normalized.coverUrl)) {
      writeDurableJson(CACHE_NS, normalized, ...parts);
    }
    return normalized;
  } catch {
    return cachedNormalized ?? emptyGameMetadata();
  }
}

export type { GameMetadataRequest, GameMetadataResponse };
