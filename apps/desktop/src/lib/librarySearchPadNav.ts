/**
 * Library search-box D-pad overrides.
 *
 * Spatial nearest-band sends Down from Search → Sort (left chrome), while
 * Left has no same-row neighbor. Couch expectation from dogfood:
 *   Left  → Sort chip
 *   Down  → game under / near the far-right of the upper cover row
 *
 * Geometry mirrors `packages/shared` spatialNav (half-plane + nearest band)
 * so this file stays import-free for `node --experimental-strip-types` tests.
 */

export type LibrarySearchPadDirection = "up" | "down" | "left" | "right";

export type LibrarySearchPadRect = {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
};

export type LibraryCardFocusRect = {
  id: string;
  rect: LibrarySearchPadRect;
};

export const LIBRARY_SEARCH_FOCUS_ID = "library-filter";
export const LIBRARY_SORT_FOCUS_ID = "library-sort";

/** Same band as shared `SPATIAL_BAND_SLOP` — upper cover row vs next row. */
const BAND_SLOP = 64;
const EDGE_SLOP = 4;

function centerX(r: LibrarySearchPadRect): number {
  return r.left + r.width / 2;
}

function isBelow(
  current: LibrarySearchPadRect,
  candidate: LibrarySearchPadRect,
): boolean {
  return candidate.top >= current.bottom - EDGE_SLOP;
}

function downGap(
  current: LibrarySearchPadRect,
  candidate: LibrarySearchPadRect,
): number {
  return Math.max(0, candidate.top - current.bottom);
}

/**
 * Among cover cards below the search box, pick the nearest upper-row card
 * whose horizontal center is closest to the search field (far-right of the
 * first cover row when Search sits top-right). Tie-break toward far-right.
 */
export function pickLibraryCardUnderSearch(
  searchRect: LibrarySearchPadRect | null | undefined,
  cards: ReadonlyArray<LibraryCardFocusRect>,
): string | null {
  if (!searchRect || searchRect.width <= 0 || searchRect.height <= 0) {
    return null;
  }
  if (cards.length === 0) return null;

  const below: LibraryCardFocusRect[] = [];
  let minGap = Infinity;
  for (const card of cards) {
    const { rect } = card;
    if (!rect || rect.width <= 0 || rect.height <= 0) continue;
    if (!isBelow(searchRect, rect)) continue;
    below.push(card);
    const gap = downGap(searchRect, rect);
    if (gap < minGap) minGap = gap;
  }
  if (below.length === 0 || !Number.isFinite(minGap)) return null;

  const bandLimit = minGap + BAND_SLOP;
  const sx = centerX(searchRect);
  let bestId: string | null = null;
  let bestDist = Infinity;
  let bestRight = -Infinity;

  for (const card of below) {
    const gap = downGap(searchRect, card.rect);
    if (gap > bandLimit) continue;
    const dist = Math.abs(centerX(card.rect) - sx);
    const right = card.rect.right;
    // Prefer X-aligned; tie-break toward the far-right cover.
    if (
      dist < bestDist - 0.5 ||
      (Math.abs(dist - bestDist) <= 0.5 && right > bestRight)
    ) {
      bestDist = dist;
      bestRight = right;
      bestId = card.id;
    }
  }

  return bestId;
}

/**
 * Resolve D-pad override while focus is on the Library search field.
 * Returns a target id, `false` to consume with no move, or `undefined` to
 * fall through to spatial picking (Right → Refresh, Up → topbar, etc.).
 */
export function librarySearchPadNav(
  direction: LibrarySearchPadDirection,
  fromId: string,
  opts: {
    hasSort: boolean;
    searchRect: LibrarySearchPadRect | null | undefined;
    cards: ReadonlyArray<LibraryCardFocusRect>;
  },
): string | false | void {
  if (fromId !== LIBRARY_SEARCH_FOCUS_ID) return;

  if (direction === "left") {
    return opts.hasSort ? LIBRARY_SORT_FOCUS_ID : false;
  }

  if (direction === "down") {
    const cardId = pickLibraryCardUnderSearch(opts.searchRect, opts.cards);
    if (cardId) return cardId;
    // Empty library / no covers — fall through (Sort / empty CTAs).
    return;
  }
}

/** DOM helper — read search + cover rects for {@link librarySearchPadNav}. */
export function readLibrarySearchPadContext(root: ParentNode = document): {
  hasSort: boolean;
  searchRect: LibrarySearchPadRect | null;
  cards: LibraryCardFocusRect[];
} {
  const searchEl = root.querySelector<HTMLElement>(
    `[data-console-focus="${LIBRARY_SEARCH_FOCUS_ID}"]`,
  );
  const sortEl = root.querySelector<HTMLElement>(
    `[data-console-focus="${LIBRARY_SORT_FOCUS_ID}"]`,
  );
  const cardEls = root.querySelectorAll<HTMLElement>(
    '[data-console-focus^="library-card-"]',
  );

  let searchRect: LibrarySearchPadRect | null = null;
  if (searchEl) {
    const r = searchEl.getBoundingClientRect();
    searchRect = {
      left: r.left,
      top: r.top,
      right: r.right,
      bottom: r.bottom,
      width: r.width,
      height: r.height,
    };
  }

  const cards: LibraryCardFocusRect[] = [];
  for (const el of cardEls) {
    const id = el.getAttribute("data-console-focus");
    if (!id) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    cards.push({
      id,
      rect: {
        left: r.left,
        top: r.top,
        right: r.right,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
      },
    });
  }

  return {
    hasSort: Boolean(sortEl),
    searchRect,
    cards,
  };
}
