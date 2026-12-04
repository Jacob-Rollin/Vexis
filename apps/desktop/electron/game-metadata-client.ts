import { net } from "electron";
import {
  emptyGameMetadata,
  gameMetadataUrl,
  type GameMetadataRequest,
  type GameMetadataResponse,
} from "@retro-gaming/shared/roms/gameMetadata";
import { metadataWorkerOrigin } from "./game-metadata-origin";
import {
  readWorkerMetadataCache,
  writeWorkerMetadataCache,
} from "./worker-metadata-cache";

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
  if (cached) {
    return {
      ...emptyGameMetadata(),
      ...cached,
      cached: true,
      screenshots: Array.isArray(cached.screenshots)
        ? cached.screenshots.filter((u) => typeof u === "string" && u)
        : [],
      sources: Array.isArray(cached.sources)
        ? cached.sources.filter((s) => typeof s === "string")
        : [],
    };
  }

  const origin = metadataWorkerOrigin();
  if (!origin) return null;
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
    if (!res.ok) return null;
    const data = (await res.json()) as GameMetadataResponse;
    if (!data || typeof data !== "object") return null;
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
    return null;
  }
}
