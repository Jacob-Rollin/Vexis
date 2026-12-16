import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeLibraryGridWindow,
  expandLibraryGridWindowToIndex,
  libraryGridColumnsForWidth,
} from "./libraryGridWindow.ts";

describe("libraryGridWindow", () => {
  it("windows a 176-title / 6-col grid to a small visible slice", () => {
    const win = computeLibraryGridWindow({
      total: 176,
      columns: 6,
      scrollTop: 800,
      viewportHeight: 600,
      rowHeight: 220,
      overscanRows: 2,
    });
    // firstVisibleRow = floor(800/220)=3; startRow=1; visibleRows~3+1=4; endRow=3+4+2=9
    assert.equal(win.start, 6); // row 1 * 6
    assert.equal(win.end, 54); // row 9 * 6
    assert.ok(win.end - win.start < 176);
    assert.ok(win.end - win.start <= 6 * 10);
    assert.equal(win.topRows, 1);
    assert.ok(win.bottomRows > 0);
  });

  it("expands the window to include a leave-off index", () => {
    const base = computeLibraryGridWindow({
      total: 100,
      columns: 5,
      scrollTop: 0,
      viewportHeight: 400,
      rowHeight: 200,
      overscanRows: 1,
    });
    const expanded = expandLibraryGridWindowToIndex(base, 87, {
      total: 100,
      columns: 5,
      overscanRows: 1,
    });
    assert.ok(expanded.start <= 87);
    assert.ok(expanded.end > 87);
  });

  it("maps CSS breakpoints to column counts", () => {
    assert.equal(libraryGridColumnsForWidth(900), 5);
    assert.equal(libraryGridColumnsForWidth(1100), 6);
    assert.equal(libraryGridColumnsForWidth(1400), 7);
  });
});
