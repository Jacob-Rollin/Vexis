/**
 * Aspect-aware cover fit for fixed 3:4 frames.
 * Tall / near-portrait → object-cover (fills the card).
 * Square / landscape → object-contain (full logos) + freeze-safe letterbox bleed.
 * Never dual-decode + filter:blur (Electron freeze).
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

/**
 * Average color from a tiny downscale of an already-decoded image.
 * Used as freeze-safe letterbox bleed (CSS var) — no second <img>, no blur.
 * Returns null when canvas is tainted or sampling fails.
 */
export function sampleCoverBleedColor(img: HTMLImageElement): string | null {
  try {
    if (!(img.naturalWidth > 0) || !(img.naturalHeight > 0)) return null;
    const canvas = document.createElement("canvas");
    const w = 12;
    const h = 12;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);
    let r = 0;
    let g = 0;
    let b = 0;
    let n = 0;
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3] ?? 0;
      if (a < 16) continue;
      r += data[i] ?? 0;
      g += data[i + 1] ?? 0;
      b += data[i + 2] ?? 0;
      n += 1;
    }
    if (n < 4) return null;
    // Slightly lift midtones so bands read as soft fill, not mud.
    const lift = (v: number) => Math.min(255, Math.round(v / n + 18));
    return `rgb(${lift(r)}, ${lift(g)}, ${lift(b)})`;
  } catch {
    return null;
  }
}
