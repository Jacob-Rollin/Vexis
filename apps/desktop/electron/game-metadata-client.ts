import { net } from "electron";
import {
  emptyGameMetadata,
  gameMetadataUrl,
  type GameMetadataRequest,
  type GameMetadataResponse,
} from "@retro-gaming/shared/roms/gameMetadata";

/**
 * Worker origin for desktop enrichment.
 * Override with VEXIS_METADATA_WORKER_ORIGIN (packaged / CI). Default empty =
 * skip Worker and keep local Libretro / sidecar path.
 */
export function metadataWorkerOrigin(): string {
  const fromEnv = (process.env.VEXIS_METADATA_WORKER_ORIGIN || "").trim();
  if (fromEnv) return fromEnv.replace(/\/$/, "");
  // Production companion Worker (same project name as CF `vexis`).
  return (process.env.VEXIS_WORKER_ORIGIN || "").trim().replace(/\/$/, "");
}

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
