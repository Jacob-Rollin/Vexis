/**
 * Pure helper: whether a Worker metadata payload is worth disk-caching.
 * Kept free of Electron so unit tests can import it under strip-types.
 */

export type UsefulMetadataShape = {
  coverUrl?: string | null;
  bannerUrl?: string | null;
  titleScreenUrl?: string | null;
  raGameId?: number | null;
  developer?: string | null;
  publisher?: string | null;
  genre?: string | null;
  year?: string | null;
  description?: string | null;
  screenshots?: string[] | null;
};

/** True when the Worker payload is worth caching / serving as a hit. */
export function isUsefulWorkerMetadata(
  data: UsefulMetadataShape | null | undefined,
): boolean {
  if (!data || typeof data !== "object") return false;
  if (typeof data.coverUrl === "string" && data.coverUrl.trim()) return true;
  if (typeof data.bannerUrl === "string" && data.bannerUrl.trim()) return true;
  if (typeof data.titleScreenUrl === "string" && data.titleScreenUrl.trim()) {
    return true;
  }
  if (typeof data.raGameId === "number" && data.raGameId > 0) return true;
  if (typeof data.developer === "string" && data.developer.trim()) return true;
  if (typeof data.publisher === "string" && data.publisher.trim()) return true;
  if (typeof data.genre === "string" && data.genre.trim()) return true;
  if (typeof data.year === "string" && data.year.trim()) return true;
  if (typeof data.description === "string" && data.description.trim()) {
    return true;
  }
  if (
    Array.isArray(data.screenshots) &&
    data.screenshots.some((u) => typeof u === "string" && u.trim())
  ) {
    return true;
  }
  return false;
}
