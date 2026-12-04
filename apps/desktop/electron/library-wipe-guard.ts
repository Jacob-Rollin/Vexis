/**
 * Pure guards so Refresh / empty scans never overwrite a good library shelf.
 * Kept Electron-free for unit tests.
 */

/** Block writing [] when a prior non-empty library exists (unless allowEmpty). */
export function shouldRefuseEmptyLibraryWrite(
  nextGames: readonly unknown[],
  priorCount: number,
  allowEmpty = false,
): boolean {
  if (allowEmpty) return false;
  return nextGames.length === 0 && priorCount > 0;
}

/**
 * When a folder walk finds zero ROMs, skip merge/prune and keep the prior shelf.
 * False pathExists / offline folders must not wipe Home + Library.
 */
export function shouldSkipEmptyScanMerge(
  scannedCount: number,
  priorCount: number,
): boolean {
  return scannedCount === 0 && priorCount > 0;
}
