/**
 * Tiny cover → soft ambient wash (RGU-457 / option 2).
 *
 * Decode once, draw to a ~56px bitmap, cache the result, stretch as
 * Home/Library/Details backdrop. Upscaling the micro bitmap gives a
 * natural soft look — never `filter:blur` or a second full-res decode.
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
 * Build (or return cached) object-/data-URL of a ~56px JPEG of `sourceUrl`.
 * Safe to call from the renderer; failures resolve to null.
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
    const canvas = document.createElement("canvas");
    canvas.width = MICRO_COVER_SIZE;
    canvas.height = MICRO_COVER_SIZE;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    // Low-quality downscale is fine — we want soft color blobs when stretched.
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "low";
    ctx.drawImage(img, 0, 0, MICRO_COVER_SIZE, MICRO_COVER_SIZE);

    const url = await canvasToUrl(canvas);
    if (!url) return null;
    washCache.set(key, url);
    return url;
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
