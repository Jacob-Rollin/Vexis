/**
 * Desktop soft-fill for MedalsShowcase game badges — Worker `/api/game-metadata`
 * with durable client cache (web ProfileView parity). Paint-only; Free-tier
 * capped by caller (≤40 ids) + durable TTL.
 */

import {
  DEFAULT_GAME_METADATA_WORKER_ORIGIN,
  emptyGameMetadata,
  gameDisplayTitle,
  gameMetadataUrl,
  httpsArtUrl,
  isMangledRaCoverUrl,
  readDurableJson,
  writeDurableJson,
  type GameMetadataResponse,
  type MedalGameBadgeMeta,
} from "@retro-gaming/shared";

export type { MedalGameBadgeMeta };

const CACHE_NS = "gameMetadata.v3";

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

async function fetchGameMetadataByRaId(
  raGameId: number,
  signal?: AbortSignal,
): Promise<GameMetadataResponse> {
  const parts = ["", "", "", "", "", String(raGameId)];
  const cached = readDurableJson<GameMetadataResponse>(CACHE_NS, ...parts);
  const cachedNormalized =
    cached && typeof cached === "object"
      ? normalizeMetadata(cached, true)
      : null;
  const cachedCover = cachedNormalized?.coverUrl || "";
  const cachedIsRaImages =
    /media\.retroachievements\.org\/Images\//i.test(cachedCover);
  if (
    cachedCover &&
    !isMangledRaCoverUrl(cached?.coverUrl) &&
    !isMangledRaCoverUrl(cachedCover) &&
    cachedIsRaImages
  ) {
    return cachedNormalized!;
  }

  const origin = DEFAULT_GAME_METADATA_WORKER_ORIGIN;
  const url = gameMetadataUrl(origin, { raGameId });
  try {
    const res = await fetch(url, {
      signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return cachedNormalized ?? emptyGameMetadata();
    const data = (await res.json()) as GameMetadataResponse;
    const normalized = normalizeMetadata(data, false);
    const cover = normalized.coverUrl || "";
    const coverIsRa = /media\.retroachievements\.org\/Images\//i.test(cover);
    if (cover && !isMangledRaCoverUrl(cover) && coverIsRa) {
      writeDurableJson(CACHE_NS, normalized, ...parts);
    }
    return normalized;
  } catch {
    return cachedNormalized ?? emptyGameMetadata();
  }
}

/** Soft-fill missing RA game title/cover via Worker (durable client cache). */
export async function enrichMedalGameBadgeMeta(
  raGameIds: readonly number[],
  opts?: { signal?: AbortSignal; limit?: number },
): Promise<Map<number, MedalGameBadgeMeta>> {
  const limit = Math.min(Math.max(opts?.limit ?? 40, 1), 80);
  const ids = raGameIds.slice(0, limit);
  const out = new Map<number, MedalGameBadgeMeta>();
  await Promise.all(
    ids.map(async (raGameId) => {
      if (opts?.signal?.aborted) return;
      try {
        const meta = await fetchGameMetadataByRaId(raGameId, opts?.signal);
        if (opts?.signal?.aborted) return;
        const title = meta.title?.trim()
          ? gameDisplayTitle(meta.title)
          : null;
        const cover = httpsArtUrl(meta.coverUrl);
        if (!title && !cover) return;
        out.set(raGameId, { title, cover });
      } catch {
        /* paint-only */
      }
    }),
  );
  return out;
}
