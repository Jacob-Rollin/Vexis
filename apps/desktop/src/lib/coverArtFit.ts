/**
 * Aspect-aware cover fit for fixed 3:4 frames.
 * Tall / near-portrait → object-cover (fills the card).
 * Square / landscape → object-contain (full logos) over a ~112px micro-cover
 * letterbox fill (CoverArtImage) — never filter:blur (Electron freeze).
 */

/** Height/width at or above this uses cover (slightly taller than square). */
export const COVER_FILL_MIN_HW = 1.12;

export type CoverObjectFit = "cover" | "contain";

export function coverObjectFit(
  naturalWidth: number,
  naturalHeight: number,
): CoverObjectFit {
  if (!(naturalWidth > 0) || !(naturalHeight > 0)) return "contain";
  return naturalHeight / naturalWidth >= COVER_FILL_MIN_HW ? "cover" : "contain";
}
