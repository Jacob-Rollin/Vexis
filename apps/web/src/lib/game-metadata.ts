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
  // Namespace v3: bust v2 stickiness that pinned SGDB remake covers after
  // title-only soft-fill (#286) and cover-less envelopes after #281–#283.
  const CACHE_NS = "gameMetadata.v3";
  const cached = bypassCache
    ? null
    : readDurableJson<GameMetadataResponse>(CACHE_NS, ...parts);
  const cachedNormalized =
    cached && typeof cached === "object"
      ? normalizeMetadata(cached, true)
      : null;
  const cachedCover = cachedNormalized?.coverUrl || "";
  const cachedIsRaImages =
    /media\.retroachievements\.org\/Images\//i.test(cachedCover);
  // When caller passed system or raGameId, reject sticky non-RA covers
  // (title collisions → wrong remake/reboot box art).
  const requireRa =
    params.raGameId != null ||
    !!(params.system && String(params.system).trim());
  const cachedCoverOk =
    !!cachedCover &&
    !isMangledRaCoverUrl(cached?.coverUrl) &&
    !isMangledRaCoverUrl(cachedCover) &&
    (!requireRa || cachedIsRaImages);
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
    // Only pin durable when we have a public healed cover — and prefer RA
    // Images whenever the request was system/ra scoped.
    const cover = normalized.coverUrl || "";
    const coverIsRa = /media\.retroachievements\.org\/Images\//i.test(cover);
    if (
      cover &&
      !isMangledRaCoverUrl(cover) &&
      (!requireRa || coverIsRa)
    ) {
      writeDurableJson(CACHE_NS, normalized, ...parts);
    }
    return normalized;
  } catch {
    return cachedNormalized ?? emptyGameMetadata();
  }
}

export type { GameMetadataRequest, GameMetadataResponse };
