/**
 * Tiny cover → soft letterbox fill (RGU-458).
 *
 * Draw a ~56px bitmap and stretch it behind object-fit:contain covers.
 * Upscaling the micro bitmap gives a natural soft look — never
 * `filter:blur` or a second full-res network decode. Prefer
 * `microCoverFromImage` when the sharp cover `<img>` already decoded.
 *
 * Not for page hero/header banners (those stay local banner / CSS wash).
 */

import { isLocalCachedArtUrl } from "./localArtUrl";

/** Target edge length (px) for the wash bitmap — keep in 48–64. */
export const MICRO_COVER_SIZE = 56;

const washCache = new Map<string, string>();

/** Local disk cover only — never https ambient (CORS + Worker burn). */
export function localCoverForWash(game: {
  coverArtUrl?: string | null;
}): string | null {
  const local = (game.coverArtUrl || "").trim();
  return isLocalCachedArtUrl(local) ? local : null;
}

/**
 * Downscale an already-decoded cover image to ~56px (no second network fetch).
 * Returns a blob:/data: URL, or null on failure.
 */
export function microCoverFromImage(
  img: HTMLImageElement,
  cacheKey?: string,
): string | null {
  const key = (cacheKey || img.currentSrc || img.src || "").trim();
  if (key) {
    const hit = washCache.get(key);
    if (hit) return hit;
  }
  if (!img.naturalWidth || !img.naturalHeight) return null;

  try {
    const canvas = document.createElement("canvas");
    canvas.width = MICRO_COVER_SIZE;
    canvas.height = MICRO_COVER_SIZE;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "low";
    ctx.drawImage(img, 0, 0, MICRO_COVER_SIZE, MICRO_COVER_SIZE);

    let url: string | null = null;
    try {
      url = canvas.toDataURL("image/jpeg", 0.85);
    } catch {
      return null;
    }
    if (!url) return null;
    if (key) washCache.set(key, url);
    return url;
  } catch {
    return null;
  }
}

/**
 * Build (or return cached) object-/data-URL of a ~56px JPEG of `sourceUrl`.
 * Prefer `microCoverFromImage` when the sharp cover is already on-screen.
 */
export async function microCoverWashUrl(
  sourceUrl: string,
): Promise<string | null> {
  const key = sourceUrl.trim();
  if (!key || !isLocalCachedArtUrl(key)) return null;

  const hit = washCache.get(key);
  if (hit) return hit;

  try {
    const img = await loadImage(key);
    return microCoverFromImage(img, key);
  } catch {
    return null;
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("micro-cover decode failed"));
    img.src = src;
  });
}

function canvasToUrl(canvas: HTMLCanvasElement): Promise<string | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(URL.createObjectURL(blob));
            return;
          }
          try {
            resolve(canvas.toDataURL("image/jpeg", 0.85));
          } catch {
            resolve(null);
          }
        },
        "image/jpeg",
        0.85,
      );
    } catch {
      try {
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      } catch {
        resolve(null);
      }
    }
  });
}

/** Test helper — clear the module cache between cases. */
export function clearMicroCoverWashCache(): void {
  for (const url of washCache.values()) {
    if (url.startsWith("blob:")) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        /* ignore */
      }
    }
  }
  washCache.clear();
}
