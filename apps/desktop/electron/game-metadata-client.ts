import { net } from "electron";
import {
  emptyGameMetadata,
  gameMetadataUrl,
  isTitleScreenAssetUrl,
  type GameMetadataRequest,
  type GameMetadataResponse,
} from "@retro-gaming/shared/roms/gameMetadata";
import { metadataWorkerOrigin } from "./game-metadata-origin";
import {
  readWorkerMetadataCache,
  writeWorkerMetadataCache,
} from "./worker-metadata-cache";

/**
 * Pre-#349 Worker payloads stuffed Libretro Named_Titles into bannerUrl.
 * Those 365d desktop cache hits block SGDB hero upgrades after a ROM rematch
 * (RGU-471). Skip them so enrich can refetch.
 */
function isStaleNamedTitlesBannerCache(
  data: GameMetadataResponse,
): boolean {
  return isTitleScreenAssetUrl(data.bannerUrl);
}

export {
  DEFAULT_METADATA_WORKER_ORIGIN,
  metadataWorkerOrigin,
} from "./game-metadata-origin";

/**
 * Fetch enriched metadata from the Cloudflare Worker.
 * Soft-fails offline / when origin unset — callers keep Libretro fallback.
 * Hits userData JSON cache (durable useful hits only) before the network.
 */
export async function fetchGameMetadataFromWorker(
  params: GameMetadataRequest,
): Promise<GameMetadataResponse | null> {
  const cached = readWorkerMetadataCache(params);
  const cachedNormalized = cached
    ? {
        ...emptyGameMetadata(),
        ...cached,
        cached: true,
        screenshots: Array.isArray(cached.screenshots)
          ? cached.screenshots.filter((u) => typeof u === "string" && u)
          : [],
        sources: Array.isArray(cached.sources)
          ? cached.sources.filter((s) => typeof s === "string")
          : [],
      }
    : null;
  // Use durable hits unless bannerUrl is a Named_Titles leftover.
  if (cachedNormalized && !isStaleNamedTitlesBannerCache(cachedNormalized)) {
    return cachedNormalized;
  }

  const origin = metadataWorkerOrigin();
  if (!origin) return cachedNormalized;
  const url = gameMetadataUrl(origin, params);
  try {
    const AbortSignalAny = AbortSignal as typeof AbortSignal & {
      timeout?: (ms: number) => AbortSignal;
    };
    const signal =
      typeof AbortSignalAny.timeout === "function"
        ? AbortSignalAny.timeout(20_000)
        : undefined;
    const res = await net.fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "Vexis/1.0 (desktop; personal-library)",
      },
      ...(signal ? { signal } : {}),
    });
    if (!res.ok) return cachedNormalized;
    const data = (await res.json()) as GameMetadataResponse;
    if (!data || typeof data !== "object") return cachedNormalized;
    const normalized = {
      ...emptyGameMetadata(),
      ...data,
      screenshots: Array.isArray(data.screenshots)
        ? data.screenshots.filter((u) => typeof u === "string" && u)
        : [],
      sources: Array.isArray(data.sources)
        ? data.sources.filter((s) => typeof s === "string")
        : [],
    };
    writeWorkerMetadataCache(params, normalized);
    return normalized;
  } catch {
    return cachedNormalized;
  }
}
