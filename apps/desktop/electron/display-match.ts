/**
 * Pure multi-monitor helpers for placing the Guide overlay on the same
 * display as RetroArch (not stuck on the primary / wrong monitor).
 *
 * Win32 GetWindowRect is physical pixels; Electron screen bounds are DIP.
 * We score both as-is and scale-adjusted rects so DPI-mismatched dual setups
 * still pick the correct display.
 */

export type Rect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

/** True when two rects match exactly (Guide bounds refine skip). */
export function rectsEqual(
  a: Rect | null | undefined,
  b: Rect | null | undefined,
): boolean {
  if (!a || !b) return false;
  return (
    a.x === b.x &&
    a.y === b.y &&
    a.width === b.width &&
    a.height === b.height
  );
}

export type DisplayLike = {
  id?: number;
  bounds: Rect;
  scaleFactor: number;
};

function scaleRect(r: Rect, factor: number): Rect {
  if (!Number.isFinite(factor) || factor === 0) return r;
  return {
    x: r.x * factor,
    y: r.y * factor,
    width: r.width * factor,
    height: r.height * factor,
  };
}

function overlapArea(a: Rect, b: Rect): number {
  const left = Math.max(a.x, b.x);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const top = Math.max(a.y, b.y);
  const bottom = Math.min(a.y + a.height, b.y + b.height);
  const w = right - left;
  const h = bottom - top;
  if (w <= 0 || h <= 0) return 0;
  return w * h;
}

function pointInRect(x: number, y: number, r: Rect): boolean {
  return x >= r.x && y >= r.y && x < r.x + r.width && y < r.y + r.height;
}

/**
 * Pick the Electron display bounds that best match a game window rect.
 * Prefer maximum overlap; fall back to center-point containment; else primary.
 */
export function pickDisplayBoundsForGameWindow(
  gameWindow: Rect,
  displays: DisplayLike[],
  primary?: DisplayLike | null,
): Rect {
  if (!displays.length) {
    return primary?.bounds ?? { x: 0, y: 0, width: 1920, height: 1080 };
  }

  let best = primary && displays.includes(primary) ? primary : displays[0]!;
  let bestScore = -1;

  for (const d of displays) {
    const candidates: Rect[] = [
      gameWindow,
      scaleRect(gameWindow, 1 / (d.scaleFactor || 1)),
      scaleRect(gameWindow, d.scaleFactor || 1),
    ];
    for (const cand of candidates) {
      const area = overlapArea(cand, d.bounds);
      if (area > bestScore) {
        bestScore = area;
        best = d;
      }
    }
  }

  if (bestScore > 0) return best.bounds;

  // No overlap — try center point (as-is + DIP variants).
  const cx = gameWindow.x + gameWindow.width / 2;
  const cy = gameWindow.y + gameWindow.height / 2;
  for (const d of displays) {
    const pts: Array<[number, number]> = [
      [cx, cy],
      [cx / (d.scaleFactor || 1), cy / (d.scaleFactor || 1)],
      [cx * (d.scaleFactor || 1), cy * (d.scaleFactor || 1)],
    ];
    for (const [px, py] of pts) {
      if (pointInRect(px, py, d.bounds)) {
        return d.bounds;
      }
    }
  }

  return (primary ?? displays[0]!).bounds;
}
