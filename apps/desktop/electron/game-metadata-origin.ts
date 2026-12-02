import { DEFAULT_GAME_METADATA_WORKER_ORIGIN } from "@retro-gaming/shared/roms/raProgress";

/** Packaged-desktop default — installers enrich without a manual env. */
export const DEFAULT_METADATA_WORKER_ORIGIN =
  DEFAULT_GAME_METADATA_WORKER_ORIGIN;

/**
 * Worker origin for desktop enrichment.
 * Override with VEXIS_METADATA_WORKER_ORIGIN or VEXIS_WORKER_ORIGIN.
 * When unset, packaged builds use DEFAULT_METADATA_WORKER_ORIGIN (soft-fails offline).
 */
export function metadataWorkerOrigin(): string {
  const fromEnv = (process.env.VEXIS_METADATA_WORKER_ORIGIN || "").trim();
  if (fromEnv) return fromEnv.replace(/\/$/, "");
  const legacy = (process.env.VEXIS_WORKER_ORIGIN || "").trim();
  if (legacy) return legacy.replace(/\/$/, "");
  return DEFAULT_METADATA_WORKER_ORIGIN;
}
