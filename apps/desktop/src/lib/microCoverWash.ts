/**
 * Tiny cover → soft letterbox fill (RGU-458 / RGU-459).
 *
 * Soft-downsample a ~80px bitmap and stretch it behind object-fit:contain
 * covers. Progressive high-quality canvas steps + a darker CSS scrim keep
 * the wash soft (not blocky) — never `filter:blur` or a second full-res
 * network decode. Prefer `microCoverFromImage` when the sharp cover `<img>`
 * already decoded. Smaller size = stronger melt when CSS-scaled up.
 *
 * Also used as intentional Home/Library cover-melt ambient when a wide hero
 * is missing or soft-rejected (RGU-470) — never object-fit:cover on Named_Titles.
 */

import { isLocalCachedArtUrl } from "./localArtUrl";

/** Target edge length (px) for the wash bitmap — keep in 72–96 for melt. */
export const MICRO_COVER_SIZE = 80;

/** Max canvas+JPEG encodes per idle slice — 1 keeps mid-PC menus responsive
 *  while Library/Home keep-alive still drains the queue in the background. */
const MICRO_COVER_IDLE_BATCH = 1;

const washCache = new Map<string, string>();

type IdleJob = { run: () => void; cancelled: boolean };

const idleQueue: IdleJob[] = [];
let idleDrainScheduled = false;
let idleHandle: { kind: "ric" | "timeout"; id: number } | null = null;
/** When Home/Library panes are inactive, pause drain (keep-alive off-tab). */
let idleDrainPaused = false;

function cacheKeyFor(sourceKey: string): string {
  return `${sourceKey.trim()}#${MICRO_COVER_SIZE}`;
}

/** Local disk cover only — never https ambient (CORS + Worker burn). */
export function localCoverForWash(game: {
  coverArtUrl?: string | null;
}): string | null {
  const local = (game.coverArtUrl || "").trim();
  return isLocalCachedArtUrl(local) ? local : null;
}

/**
 * Progressive high-quality downsample into a square wash canvas.
 * Multi-step halving averages neighbors so the stretch reads soft, not
 * nearest-neighbor blocky — still a single tiny bitmap, no live blur.
 */
function softDownsampleToSquare(
  img: HTMLImageElement,
  size: number,
): HTMLCanvasElement | null {
  if (!img.naturalWidth || !img.naturalHeight) return null;

  let src: CanvasImageSource = img;
  let w = img.naturalWidth;
  let h = img.naturalHeight;

  while (Math.max(w, h) / 2 >= size) {
    const nextW = Math.max(size, Math.floor(w / 2));
    const nextH = Math.max(size, Math.floor(h / 2));
    const step = document.createElement("canvas");
    step.width = nextW;
    step.height = nextH;
    const stepCtx = step.getContext("2d");
    if (!stepCtx) return null;
    stepCtx.imageSmoothingEnabled = true;
    stepCtx.imageSmoothingQuality = "high";
    stepCtx.drawImage(src, 0, 0, nextW, nextH);
    src = step;
    w = nextW;
    h = nextH;
  }

  const out = document.createElement("canvas");
  out.width = size;
  out.height = size;
  const ctx = out.getContext("2d");
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, size, size);
  return out;
}

/** Sync cache peek — no canvas / JPEG work. */
export function peekMicroCoverWash(cacheKey: string): string | null {
  const key = cacheKey.trim();
  if (!key) return null;
  return washCache.get(cacheKeyFor(key)) ?? null;
}

/**
 * Soft-downsample an already-decoded cover image to ~80px (no second
 * network fetch). Returns a data: URL, or null on failure.
 *
 * Prefer `peekMicroCoverWash` + idle scheduling on remount storms — sync
 * `toDataURL` across dozens of Library tiles can trip Windows Not Responding.
 */
export function microCoverFromImage(
  img: HTMLImageElement,
  cacheKey?: string,
): string | null {
  const key = (cacheKey || img.currentSrc || img.src || "").trim();
  const mapKey = key ? cacheKeyFor(key) : "";
  if (mapKey) {
    const hit = washCache.get(mapKey);
    if (hit) return hit;
  }

  try {
    const canvas = softDownsampleToSquare(img, MICRO_COVER_SIZE);
    if (!canvas) return null;

    let url: string | null = null;
    try {
      url = canvas.toDataURL("image/jpeg", 0.72);
    } catch {
      return null;
    }
    if (!url) return null;
    if (mapKey) washCache.set(mapKey, url);
    return url;
  } catch {
    return null;
  }
}

type IdleCancel = () => void;

function cancelIdleHandle(): void {
  if (!idleHandle || typeof window === "undefined") {
    idleHandle = null;
    return;
  }
  if (idleHandle.kind === "ric") {
    (
      window as Window & { cancelIdleCallback?: (id: number) => void }
    ).cancelIdleCallback?.(idleHandle.id);
  } else {
    window.clearTimeout(idleHandle.id);
  }
  idleHandle = null;
}

function drainMicroCoverIdleQueue(): void {
  idleHandle = null;
  idleDrainScheduled = false;
  let ran = 0;
  while (ran < MICRO_COVER_IDLE_BATCH && idleQueue.length > 0) {
    const job = idleQueue.shift()!;
    if (job.cancelled) continue;
    try {
      job.run();
    } catch {
      /* best-effort — never break the queue */
    }
    ran += 1;
  }
  if (idleQueue.length > 0) scheduleMicroCoverDrain();
}

/**
 * Pause/resume idle JPEG encode while keep-alive Home/Library are off-tab.
 * Queue is preserved; resume drains remaining jobs.
 */
export function setMicroCoverDrainPaused(paused: boolean): void {
  idleDrainPaused = paused;
  if (paused) {
    cancelIdleHandle();
    idleDrainScheduled = false;
    return;
  }
  if (idleQueue.length > 0) scheduleMicroCoverDrain();
}

function scheduleMicroCoverDrain(): void {
  if (idleDrainPaused) {
    idleDrainScheduled = false;
    return;
  }
  if (idleDrainScheduled) return;
  idleDrainScheduled = true;
  if (typeof window === "undefined") {
    drainMicroCoverIdleQueue();
    return;
  }
  const w = window as Window & {
    requestIdleCallback?: (
      cb: (deadline: {
        didTimeout: boolean;
        timeRemaining: () => number;
      }) => void,
      opts?: { timeout?: number },
    ) => number;
  };
  if (typeof w.requestIdleCallback === "function") {
    // Longer timeout — short caps forced encode onto busy nav frames (NR).
    const id = w.requestIdleCallback(() => drainMicroCoverIdleQueue(), {
      timeout: 1_400,
    });
    idleHandle = { kind: "ric", id };
    return;
  }
  const id = window.setTimeout(() => drainMicroCoverIdleQueue(), 48);
  idleHandle = { kind: "timeout", id };
}

/**
 * Queue canvas+JPEG work so Library/Home remounts encode a few covers per
 * idle slice instead of N sync `toDataURL` storms on one frame.
 */
export function scheduleMicroCoverIdle(fn: () => void): IdleCancel {
  if (typeof window === "undefined") {
    fn();
    return () => {};
  }
  const job: IdleJob = { run: fn, cancelled: false };
  idleQueue.push(job);
  if (!idleDrainPaused) scheduleMicroCoverDrain();
  return () => {
    job.cancelled = true;
  };
}

/**
 * Build (or return cached) data-URL of a ~80px JPEG of `sourceUrl`.
 * Prefer `microCoverFromImage` when the sharp cover is already on-screen.
 *
 * Encode runs through the global idle queue (same cap as CoverArtImage) so
 * Home/Library ambient wash cannot bypass 0.2.120 remount storm protection.
 */
export async function microCoverWashUrl(
  sourceUrl: string,
): Promise<string | null> {
  const key = sourceUrl.trim();
  if (!key || !isLocalCachedArtUrl(key)) return null;

  const mapKey = cacheKeyFor(key);
  const hit = washCache.get(mapKey);
  if (hit) return hit;

  try {
    const img = await loadImage(key);
    const afterDecode = washCache.get(mapKey);
    if (afterDecode) return afterDecode;

    return await new Promise<string | null>((resolve) => {
      scheduleMicroCoverIdle(() => {
        resolve(microCoverFromImage(img, key));
      });
    });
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

/** Test helper — clear the module cache between cases. */
export function clearMicroCoverWashCache(): void {
  cancelIdleHandle();
  idleDrainScheduled = false;
  idleQueue.length = 0;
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
