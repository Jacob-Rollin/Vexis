import { net } from "electron";
import {
  emptyGameMetadata,
  gameMetadataUrl,
  type GameMetadataRequest,
  type GameMetadataResponse,
} from "@retro-gaming/shared/roms/gameMetadata";
import { metadataWorkerOrigin } from "./game-metadata-origin";

export {
  DEFAULT_METADATA_WORKER_ORIGIN,
  metadataWorkerOrigin,
} from "./game-metadata-origin";

/**
 * Fetch enriched metadata from the Cloudflare Worker.
 * Soft-fails offline / when origin unset — callers keep Libretro fallback.
 */
export async function fetchGameMetadataFromWorker(
  params: GameMetadataRequest,
): Promise<GameMetadataResponse | null> {
  const origin = metadataWorkerOrigin();
  if (!origin) return null;
  const url = gameMetadataUrl(origin, params);
  try {
    const res = await net.fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "Vexis/1.0 (desktop; personal-library)",
      },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as GameMetadataResponse;
    if (!data || typeof data !== "object") return null;
    return {
      ...emptyGameMetadata(),
      ...data,
      screenshots: Array.isArray(data.screenshots)
        ? data.screenshots.filter((u) => typeof u === "string" && u)
        : [],
      sources: Array.isArray(data.sources)
        ? data.sources.filter((s) => typeof s === "string")
        : [],
    };
  } catch {
    return null;
  }
}
