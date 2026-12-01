/**
 * Shared Game Metadata Worker contract.
 * Clients call GET /api/game-metadata — never hold RA / SteamGridDB platform keys.
 */

export type GameMetadataRequest = {
  title?: string | null;
  system?: string | null;
  /** File extension including dot, e.g. `.z64` — helps Libretro pack pick. */
  extension?: string | null;
  md5?: string | null;
  crc32?: string | null;
  raGameId?: number | null;
};

export type GameMetadataResponse = {
  title: string | null;
  system: string | null;
  developer: string | null;
  publisher: string | null;
  genre: string | null;
  year: string | null;
  description: string | null;
  coverUrl: string | null;
  bannerUrl: string | null;
  screenshots: string[];
  raGameId: number | null;
  sources: string[];
  /** True when RA/SGDB platform secrets were available on the Worker. */
  enriched: boolean;
  cached: boolean;
};

export function gameMetadataQuery(params: GameMetadataRequest): string {
  const q = new URLSearchParams();
  if (params.title?.trim()) q.set("title", params.title.trim());
  if (params.system?.trim()) q.set("system", params.system.trim());
  if (params.extension?.trim()) q.set("extension", params.extension.trim());
  if (params.md5?.trim()) q.set("md5", params.md5.trim().toLowerCase());
  if (params.crc32?.trim()) q.set("crc32", params.crc32.trim().toLowerCase());
  if (
    typeof params.raGameId === "number" &&
    Number.isFinite(params.raGameId) &&
    params.raGameId > 0
  ) {
    q.set("raGameId", String(Math.floor(params.raGameId)));
  }
  return q.toString();
}

/** Build absolute Worker URL for browser / desktop fetch. */
export function gameMetadataUrl(
  workerOrigin: string,
  params: GameMetadataRequest,
): string {
  const base = workerOrigin.replace(/\/$/, "");
  const query = gameMetadataQuery(params);
  return `${base}/api/game-metadata${query ? `?${query}` : ""}`;
}

export function emptyGameMetadata(
  partial?: Partial<GameMetadataResponse>,
): GameMetadataResponse {
  return {
    title: null,
    system: null,
    developer: null,
    publisher: null,
    genre: null,
    year: null,
    description: null,
    coverUrl: null,
    bannerUrl: null,
    screenshots: [],
    raGameId: null,
    sources: [],
    enriched: false,
    cached: false,
    ...partial,
  };
}
