import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildGamesLibraryPageQueries,
  mapAppwriteGamesLibraryDoc,
  matchGamesLibrarySearch,
} from "./gamesLibraryMap.ts";

describe("mapAppwriteGamesLibraryDoc", () => {
  it("maps catalog rows", () => {
    const entry = mapAppwriteGamesLibraryDoc({
      $id: "g1",
      title: "Super Mario 64",
      console_system: "n64",
      cover_art_url: "https://example.com/c.png",
      ra_game_id: 100,
    });
    assert.deepEqual(entry, {
      id: "g1",
      title: "Super Mario 64",
      title_lower: "super mario 64",
      console_system: "n64",
      cover_art_url: "https://example.com/c.png",
      ra_game_id: 100,
    });
  });

  it("rejects empty title", () => {
    assert.equal(mapAppwriteGamesLibraryDoc({ $id: "g1", title: "  " }), null);
  });
});

describe("buildGamesLibraryPageQueries / matchGamesLibrarySearch", () => {
  it("builds page queries", () => {
    const q = buildGamesLibraryPageQueries(50);
    assert.equal(q.length, 3);
    assert.equal(JSON.parse(q[2]!).method, "limit");
  });

  it("matches title substring", () => {
    const entry = mapAppwriteGamesLibraryDoc({
      $id: "g1",
      title: "Sonic",
      console_system: "genesis",
    })!;
    assert.equal(matchGamesLibrarySearch(entry, "son"), true);
    assert.equal(matchGamesLibrarySearch(entry, "zelda"), false);
  });
});
