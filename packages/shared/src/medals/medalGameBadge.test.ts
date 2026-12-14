import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildMedalGameBadgeMaps,
  buildViewerTrophyGameIdByAch,
  resolveMedalGameId,
  resolveShelfGameForTrophy,
} from "./medalGameBadge.ts";
import type {
  MedalCatalogEntry,
  UserGameShelfItem,
  UserTrophy,
} from "../types.ts";

function shelf(
  partial: Partial<UserGameShelfItem> & Pick<UserGameShelfItem, "id" | "title">,
): UserGameShelfItem {
  return {
    console_system: "N64",
    cover_art_url: null,
    ra_game_id: null,
    favorite: false,
    last_played_at: null,
    play_seconds: null,
    ...partial,
  };
}

function trophy(
  partial: Partial<UserTrophy> &
    Pick<UserTrophy, "id" | "ra_achievement_id" | "title">,
): UserTrophy {
  return {
    user_id: "u1",
    game_id: null,
    description: null,
    badge_url: null,
    points: 5,
    unlocked_at: null,
    is_hardcore: true,
    ...partial,
  };
}

describe("medalGameBadge", () => {
  it("falls back to viewer trophy game_id when peer row omits it", () => {
    const viewer = buildViewerTrophyGameIdByAch([
      { ra_achievement_id: 42, game_id: "11240" },
    ]);
    assert.equal(
      resolveMedalGameId({ ra_achievement_id: 42, game_id: null }, viewer),
      "11240",
    );
    assert.equal(
      resolveMedalGameId({ ra_achievement_id: 42, game_id: "99" }, viewer),
      "99",
    );
  });

  it("matches shelf by ra_game_id when trophy carries RA numeric id", () => {
    const rows = [
      shelf({
        id: "lib_abc",
        title: "Metal Gear Solid",
        ra_game_id: 11240,
        cover_art_url: "https://cdn.example/mgs.png",
      }),
    ];
    const hit = resolveShelfGameForTrophy(rows, "11240");
    assert.equal(hit?.title, "Metal Gear Solid");
    assert.equal(hit?.cover_art_url, "https://cdn.example/mgs.png");
  });

  it("builds cover + title maps for game-scoped medals", () => {
    const trophies: UserTrophy[] = [
      trophy({
        id: "t1",
        ra_achievement_id: 7,
        game_id: "11240",
        title: "I'm Starving!",
      }),
    ];
    const shelves = [
      shelf({
        id: "lib_abc",
        title: "Metal Gear Solid",
        ra_game_id: 11240,
        cover_art_url: "https://cdn.example/mgs.png",
      }),
    ];
    const catalog: MedalCatalogEntry[] = [];
    const maps = buildMedalGameBadgeMaps({
      trophies,
      catalog,
      shelves,
      viewerTrophyGameIdByAch: new Map(),
    });
    assert.equal(maps.gameTitleByMedalId["ra-7"], "Metal Gear Solid");
    assert.equal(maps.coverByMedalId["ra-7"], "https://cdn.example/mgs.png");
    assert.deepEqual(maps.missingRaGameIds, []);
  });

  it("heals mangled RA cover URLs for medal game chips", () => {
    const trophies: UserTrophy[] = [
      trophy({
        id: "t1",
        ra_achievement_id: 8047,
        game_id: "1034",
        title: "Downtown Angel Grove",
      }),
    ];
    const shelves = [
      shelf({
        id: "lib_pr",
        title: "Mighty Morphin Power Rangers",
        ra_game_id: 1034,
        // Pre-#280 Convex shape — 404 without /Images/
        cover_art_url: "https://media.retroachievements.org/001906.png",
      }),
    ];
    const maps = buildMedalGameBadgeMaps({
      trophies,
      catalog: [],
      shelves,
      viewerTrophyGameIdByAch: new Map(),
    });
    assert.equal(
      maps.coverByMedalId["ra-8047"],
      "https://media.retroachievements.org/Images/001906.png",
    );
  });

  it("lists missing RA game ids when shelf has no join", () => {
    const maps = buildMedalGameBadgeMaps({
      trophies: [
        trophy({
          id: "t1",
          ra_achievement_id: 9,
          game_id: "279",
          title: "Clear",
        }),
      ],
      catalog: [],
      shelves: [],
      viewerTrophyGameIdByAch: new Map(),
    });
    assert.equal(maps.gameTitleByMedalId["ra-9"], undefined);
    assert.deepEqual(maps.missingRaGameIds, [279]);
  });

  it("fills cover + title from enriched meta when shelves miss", () => {
    const maps = buildMedalGameBadgeMaps({
      trophies: [
        trophy({
          id: "t1",
          ra_achievement_id: 9,
          game_id: "279",
          title: "Give it a Rest",
        }),
      ],
      catalog: [],
      shelves: [],
      viewerTrophyGameIdByAch: new Map(),
      enrichedByRaGameId: new Map([
        [
          279,
          {
            title: "Killer Instinct",
            cover: "https://media.retroachievements.org/Images/000279.png",
          },
        ],
      ]),
    });
    assert.equal(maps.gameTitleByMedalId["ra-9"], "Killer Instinct");
    assert.equal(
      maps.coverByMedalId["ra-9"],
      "https://media.retroachievements.org/Images/000279.png",
    );
    assert.deepEqual(maps.missingRaGameIds, []);
  });
});
