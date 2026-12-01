/**
 * Pure spatial focus neighbor picking for console D-pad navigation.
 * Prefers nearest sensible control in the pressed direction; uses edge
 * half-planes + cross-axis overlap so Up/Down/Left/Right feel natural
 * instead of forced DOM-order routes.
 *
 * Nearest-band gate: among valid half-plane candidates, only score those
 * whose primary-axis gap is within BAND_SLOP of the closest gap. Stops
 * perfectly X-aligned distant tiles from stealing Up/Down away from a
 * nearer header row (Library Refresh / Add games, Friends Invite, etc.).
 */

export type SpatialRect = {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
};

export type SpatialDirection = "up" | "down" | "left" | "right";

const EDGE_SLOP = 4;
/** How heavily orthogonal offset is penalized vs travel along the press axis. */
const CROSS_WEIGHT = 1.05;
/** Prefer candidates that overlap the current control on the cross axis. */
const OVERLAP_BONUS = 56;
/**
 * After finding the nearest forward gap, ignore candidates farther than
 * this many px beyond it on the press axis (next UI "row" / "column").
 * Sized for console chrome gaps (topbar → header CTAs → tabs → tiles).
 */
export const SPATIAL_BAND_SLOP = 64;
/** Extra snap pull toward the projected center on the press axis. */
const AXIS_ALIGN_BONUS = 28;
function center(r: SpatialRect): { x: number; y: number } {
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

function overlapX(a: SpatialRect, b: SpatialRect): number {
  return Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
}

function overlapY(a: SpatialRect, b: SpatialRect): number {
  return Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
}

/**
 * True when `candidate` lies in the forward half-plane for `direction`
 * relative to `current` (edge-based so tall/wide tiles still reach neighbors).
 */
export function isInDirection(
  current: SpatialRect,
  candidate: SpatialRect,
  direction: SpatialDirection,
): boolean {
  switch (direction) {
    case "left":
      return candidate.right <= current.left + EDGE_SLOP;
    case "right":
      return candidate.left >= current.right - EDGE_SLOP;
    case "up":
      return candidate.bottom <= current.top + EDGE_SLOP;
    case "down":
      return candidate.top >= current.bottom - EDGE_SLOP;
    default:
      return false;
  }
}

/** Edge gap along the press axis (0 when bands already touch / overlap). */
export function primaryAxisGap(
  current: SpatialRect,
  candidate: SpatialRect,
  direction: SpatialDirection,
): number {
  switch (direction) {
    case "right":
      return Math.max(0, candidate.left - current.right);
    case "left":
      return Math.max(0, current.left - candidate.right);
    case "down":
      return Math.max(0, candidate.top - current.bottom);
    case "up":
      return Math.max(0, current.top - candidate.bottom);
    default:
      return 0;
  }
}

function scoreCandidate(
  current: SpatialRect,
  candidate: SpatialRect,
  direction: SpatialDirection,
): number {
  const c = center(current);
  const t = center(candidate);
  const dx = t.x - c.x;
  const dy = t.y - c.y;

  let primary: number;
  let cross: number;
  let overlap: number;
  let span: number;

  if (direction === "left" || direction === "right") {
    primary = primaryAxisGap(current, candidate, direction);
    // Prefer same-row: use center delta when no edge gap (overlapping bands).
    if (primary === 0) primary = Math.abs(dx) * 0.25;
    cross = Math.abs(dy);
    overlap = overlapY(current, candidate);
    span = Math.max(current.height, 1);
  } else {
    primary = primaryAxisGap(current, candidate, direction);
    if (primary === 0) primary = Math.abs(dy) * 0.25;
    cross = Math.abs(dx);
    overlap = overlapX(current, candidate);
    span = Math.max(current.width, 1);
  }

  const overlapRatio = Math.min(1, overlap / span);
  const overlapBonus = overlapRatio * OVERLAP_BONUS;
  // Pull toward center-aligned neighbors (console snap), still soft enough
  // for diagonal reaches when the forward band is empty of overlaps.
  const align =
    direction === "left" || direction === "right"
      ? 1 - Math.min(1, Math.abs(dy) / (span + 24))
      : 1 - Math.min(1, Math.abs(dx) / (span + 24));
  const alignBonus = align * AXIS_ALIGN_BONUS;
  // Soft cone: squared cross penalty grows for far-off-axis targets but still
  // allows diagonal neighbors when nothing is straight ahead.
  return (
    primary +
    (CROSS_WEIGHT * (cross * cross)) / (span + 24) -
    overlapBonus -
    alignBonus
  );
}

/**
 * Pick the best neighbor index for a D-pad press.
 * Returns `currentIndex` only when no candidate exists in that direction.
 */
export function pickSpatialNeighbor(
  rects: ReadonlyArray<SpatialRect | null | undefined>,
  currentIndex: number,
  direction: SpatialDirection,
): number {
  const current = rects[currentIndex];
  if (!current || current.width <= 0 || current.height <= 0) {
    return currentIndex;
  }

  let minPrimary = Infinity;
  const eligible: number[] = [];

  for (let i = 0; i < rects.length; i++) {
    if (i === currentIndex) continue;
    const candidate = rects[i];
    if (!candidate || candidate.width <= 0 || candidate.height <= 0) continue;
    if (!isInDirection(current, candidate, direction)) continue;
    const primary = primaryAxisGap(current, candidate, direction);
    eligible.push(i);
    if (primary < minPrimary) minPrimary = primary;
  }

  if (eligible.length === 0 || !Number.isFinite(minPrimary)) {
    return currentIndex;
  }

  const bandLimit = minPrimary + SPATIAL_BAND_SLOP;
  let best = -1;
  let bestScore = Infinity;

  for (const i of eligible) {
    const candidate = rects[i];
    if (!candidate) continue;
    const primary = primaryAxisGap(current, candidate, direction);
    if (primary > bandLimit) continue;

    const score = scoreCandidate(current, candidate, direction);
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  }

  return best >= 0 ? best : currentIndex;
}

/** DOM helper — reads bounding boxes then delegates to {@link pickSpatialNeighbor}. */
export function pickSpatialNeighborFromElements(
  elements: ReadonlyArray<Element | null | undefined>,
  currentIndex: number,
  direction: SpatialDirection,
): number {
  const rects: SpatialRect[] = elements.map((el) => {
    if (!el || typeof (el as HTMLElement).getBoundingClientRect !== "function") {
      return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
    }
    const r = (el as HTMLElement).getBoundingClientRect();
    return {
      left: r.left,
      top: r.top,
      right: r.right,
      bottom: r.bottom,
      width: r.width,
      height: r.height,
    };
  });
  return pickSpatialNeighbor(rects, currentIndex, direction);
}
