/**
 * Home / Library / Details hero banners must be real wide art
 * (SteamGridDB hero, high-res fanart). Libretro Named_Titles / RA ImageTitle
 * for classic systems are often native-res title screens (e.g. KI SNES
 * 256×224) — stretching those with object-fit:cover full-bleed looks like a
 * blown-up thumbnail. Gate here; CoverArtImage melt stays on tiles only.
 */

/** Reject native-res / thumbnail heroes below this edge. */
export const HERO_BANNER_MIN_WIDTH = 640;

/**
 * True wide heroes are landscape. Portrait box art and near-square title
 * screens fail even when large enough on one edge.
 */
export const HERO_BANNER_MIN_ASPECT = 1.55;

/**
 * Whether intrinsic pixels are good enough for a full-bleed Home hero.
 * Unknown / zero dims → not worthy (wash until probe completes elsewhere).
 */
export function isHeroBannerWorthy(
  naturalWidth: number,
  naturalHeight: number,
): boolean {
  if (!(naturalWidth > 0) || !(naturalHeight > 0)) return false;
  if (naturalWidth < HERO_BANNER_MIN_WIDTH) return false;
  return naturalWidth / naturalHeight >= HERO_BANNER_MIN_ASPECT;
}
