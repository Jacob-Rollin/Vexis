/**
 * Library grid visible-range math — pure helpers for node --test.
 * Caps mounted cover work while scrolling large shelves (~100–200+ titles).
 */

export type LibraryGridWindow = {
  /** Inclusive start index into the flat game list. */
  start: number;
  /** Exclusive end index. */
  end: number;
  /** Rows above the window (for top spacer height). */
  topRows: number;
  /** Rows below the window. */
  bottomRows: number;
  /** Total rows in the full grid. */
  totalRows: number;
};

/**
 * Compute which flat indices should mount real cards for a CSS grid.
 * Overscan is in **rows** (not cells) so pad spatial neighbors stay mounted.
 */
export function computeLibraryGridWindow(opts: {
  total: number;
  columns: number;
  scrollTop: number;
  viewportHeight: number;
  rowHeight: number;
  overscanRows?: number;
}): LibraryGridWindow {
  const total = Math.max(0, Math.floor(opts.total));
  const columns = Math.max(1, Math.floor(opts.columns));
  const rowHeight = Math.max(1, opts.rowHeight);
  const overscanRows = Math.max(0, Math.floor(opts.overscanRows ?? 2));
  const totalRows = total === 0 ? 0 : Math.ceil(total / columns);

  if (total === 0 || opts.viewportHeight <= 0) {
    return {
      start: 0,
      end: 0,
      topRows: 0,
      bottomRows: totalRows,
      totalRows,
    };
  }

  const firstVisibleRow = Math.floor(Math.max(0, opts.scrollTop) / rowHeight);
  const visibleRows = Math.ceil(opts.viewportHeight / rowHeight) + 1;
  const startRow = Math.max(0, firstVisibleRow - overscanRows);
  const endRow = Math.min(totalRows, firstVisibleRow + visibleRows + overscanRows);
  const start = Math.min(total, startRow * columns);
  const end = Math.min(total, endRow * columns);

  return {
    start,
    end,
    topRows: startRow,
    bottomRows: Math.max(0, totalRows - endRow),
    totalRows,
  };
}

/** Ensure `index` is inside the window (leave-off / pad restore). */
export function expandLibraryGridWindowToIndex(
  window: LibraryGridWindow,
  index: number,
  opts: { total: number; columns: number; overscanRows?: number },
): LibraryGridWindow {
  if (index < 0 || index >= opts.total) return window;
  if (index >= window.start && index < window.end) return window;
  const columns = Math.max(1, Math.floor(opts.columns));
  const overscanRows = Math.max(0, Math.floor(opts.overscanRows ?? 2));
  const totalRows =
    opts.total === 0 ? 0 : Math.ceil(opts.total / columns);
  const row = Math.floor(index / columns);
  const startRow = Math.max(0, row - overscanRows);
  const endRow = Math.min(totalRows, row + 1 + overscanRows);
  return {
    start: Math.min(opts.total, startRow * columns),
    end: Math.min(opts.total, endRow * columns),
    topRows: startRow,
    bottomRows: Math.max(0, totalRows - endRow),
    totalRows,
  };
}

/**
 * Guess column count from the xbox-covers breakpoints (mirrors index.css).
 * Used until ResizeObserver measures the real grid.
 */
export function libraryGridColumnsForWidth(widthPx: number): number {
  if (widthPx >= 1280) return 7;
  if (widthPx >= 1024) return 6;
  return 5;
}
