import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  librarySearchPadNav,
  pickLibraryCardUnderSearch,
  type LibraryCardFocusRect,
  type LibrarySearchPadRect,
} from "./librarySearchPadNav.ts";

function box(
  left: number,
  top: number,
  width: number,
  height: number,
): LibrarySearchPadRect {
  return {
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
  };
}

/** Mirrors dogfood Library: Search top-right, Sort far-left, 7-wide first row. */
function libraryLayout() {
  const search = box(720, 100, 220, 40);
  const cards: LibraryCardFocusRect[] = [
    { id: "library-card-crash", rect: box(40, 290, 120, 160) },
    { id: "library-card-goldeneye", rect: box(180, 290, 120, 160) },
    { id: "library-card-ki", rect: box(320, 290, 120, 160) },
    { id: "library-card-mk64", rect: box(460, 290, 120, 160) },
    { id: "library-card-mkds", rect: box(600, 290, 120, 160) },
    { id: "library-card-mgs", rect: box(740, 290, 120, 160) },
    { id: "library-card-mmpr", rect: box(880, 290, 120, 160) },
    // Second row — must not steal Down from Search.
    { id: "library-card-starfox", rect: box(40, 480, 120, 160) },
  ];
  return { search, cards };
}

describe("pickLibraryCardUnderSearch", () => {
  it("picks the upper-row cover nearest under the search box", () => {
    const { search, cards } = libraryLayout();
    // Search center 830 → MGS center 800 beats mid-row MKDS (660) and MMPR (940).
    assert.equal(pickLibraryCardUnderSearch(search, cards), "library-card-mgs");
  });

  it("tie-breaks toward the far-right cover when equally aligned", () => {
    const search = box(800, 100, 120, 40); // center 860
    const cards: LibraryCardFocusRect[] = [
      { id: "library-card-leftish", rect: box(740, 290, 120, 160) }, // c 800
      { id: "library-card-rightish", rect: box(860, 290, 120, 160) }, // c 920
    ];
    // |800-860|=60, |920-860|=60 → prefer farther-right.
    assert.equal(
      pickLibraryCardUnderSearch(search, cards),
      "library-card-rightish",
    );
  });

  it("prefers the far-right cover when Search sits over it", () => {
    const search = box(860, 100, 200, 40); // center 960
    const { cards } = libraryLayout();
    assert.equal(pickLibraryCardUnderSearch(search, cards), "library-card-mmpr");
  });

  it("ignores a second row even when a lower card is more X-aligned", () => {
    const search = box(40, 100, 220, 40);
    const cards: LibraryCardFocusRect[] = [
      { id: "library-card-a", rect: box(40, 290, 120, 160) },
      { id: "library-card-b", rect: box(180, 290, 120, 160) },
      // Perfectly under search but a full row down.
      { id: "library-card-deep", rect: box(40, 520, 120, 160) },
    ];
    assert.equal(pickLibraryCardUnderSearch(search, cards), "library-card-a");
  });

  it("returns null with no cards or invalid search rect", () => {
    assert.equal(pickLibraryCardUnderSearch(null, []), null);
    assert.equal(pickLibraryCardUnderSearch(box(0, 0, 0, 0), []), null);
    assert.equal(
      pickLibraryCardUnderSearch(box(0, 0, 100, 40), [
        { id: "library-card-above", rect: box(0, -200, 100, 40) },
      ]),
      null,
    );
  });
});

describe("librarySearchPadNav", () => {
  it("Left from Search jumps to Sort", () => {
    const { search, cards } = libraryLayout();
    assert.equal(
      librarySearchPadNav("left", "library-filter", {
        hasSort: true,
        searchRect: search,
        cards,
      }),
      "library-sort",
    );
  });

  it("Left with no Sort consumes the press", () => {
    const { search, cards } = libraryLayout();
    assert.equal(
      librarySearchPadNav("left", "library-filter", {
        hasSort: false,
        searchRect: search,
        cards,
      }),
      false,
    );
  });

  it("Down from Search lands on the cover under Search (not Sort / mid-row)", () => {
    const { search, cards } = libraryLayout();
    assert.equal(
      librarySearchPadNav("down", "library-filter", {
        hasSort: true,
        searchRect: search,
        cards,
      }),
      "library-card-mgs",
    );
  });

  it("Right / Up / other ids fall through", () => {
    const { search, cards } = libraryLayout();
    assert.equal(
      librarySearchPadNav("right", "library-filter", {
        hasSort: true,
        searchRect: search,
        cards,
      }),
      undefined,
    );
    assert.equal(
      librarySearchPadNav("up", "library-filter", {
        hasSort: true,
        searchRect: search,
        cards,
      }),
      undefined,
    );
    assert.equal(
      librarySearchPadNav("left", "library-sort", {
        hasSort: true,
        searchRect: search,
        cards,
      }),
      undefined,
    );
    assert.equal(
      librarySearchPadNav("down", "library-refresh-games", {
        hasSort: true,
        searchRect: search,
        cards,
      }),
      undefined,
    );
  });

  it("Down with empty library falls through", () => {
    const { search } = libraryLayout();
    assert.equal(
      librarySearchPadNav("down", "library-filter", {
        hasSort: true,
        searchRect: search,
        cards: [],
      }),
      undefined,
    );
  });
});
