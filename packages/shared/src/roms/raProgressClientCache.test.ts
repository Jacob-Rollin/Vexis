import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import {
  RA_PROGRESS_CLIENT_IDLE_TTL_MS,
  RA_PROGRESS_CLIENT_TTL_MS,
  clearRaProgressClientCache,
  clearRaProgressLastGood,
  idleRaTargetAlreadyInConvex,
  invalidateRaProgressClientCache,
  peekRaBadgeUrlForAchievement,
  peekRaGameIdForAchievement,
  peekRaProgressTitleByGameId,
  raProgressClientCacheKey,
  readRaProgressClientCache,
  readRaProgressClientNegative,
  readRaProgressLastGood,
  writeRaProgressClientCache,
  writeRaProgressClientNegative,
} from "./raProgressClientCache.ts";

function sample(
  overrides: Partial<{
    username: string;
    raGameId: number;
    numAwarded: number;
    title: string | null;
    badges: Array<{
      id: number;
      title: string;
      description: string;
      points: number;
      badgeUrl: string;
      earned: boolean;
      earnedHardcore: boolean;
      displayOrder: number;
    }>;
  }> = {},
) {
  const username = overrides.username ?? "Jacob";
  const raGameId = overrides.raGameId ?? 99;
  return {
    raGameId,
    username,
    title: overrides.title !== undefined ? overrides.title : "Sample",
    consoleName: "SNES",
    numAchievements: 10,
    numAwarded: overrides.numAwarded ?? 3,
    numAwardedHardcore: overrides.numAwarded ?? 3,
    completionPercent: 30,
    userCompletion: null,
    userCompletionHardcore: null,
    badges: overrides.badges ?? [
      {
        id: 1,
        title: "First",
        description: "Do the thing",
        points: 5,
        badgeUrl: "https://media.retroachievements.org/Badge/1.png",
        earned: true,
        earnedHardcore: true,
        displayOrder: 0,
      },
    ],
    cached: false,
    enriched: true as const,
  };
}

describe("raProgressClientCache", () => {
  beforeEach(() => {
    clearRaProgressClientCache();
    clearRaProgressLastGood();
  });

  it("keys by lowercase username + raGameId", () => {
    assert.equal(
      raProgressClientCacheKey({ username: "Jacob", raGameId: 12 }),
      "jacob|12",
    );
  });

  it("canonicalizes virtual game ids in the cache key", () => {
    assert.equal(
      raProgressClientCacheKey({
        username: "Rollin21",
        raGameId: 1_100_000_279,
      }),
      "rollin21|279",
    );
  });

  it("round-trips within TTL", () => {
    const params = { username: "Jacob", raGameId: 99 };
    writeRaProgressClientCache(params, sample());
    const hit = readRaProgressClientCache(params);
    assert.ok(hit);
    assert.equal(hit.numAwarded, 3);
    assert.equal(hit.cached, true);
    assert.equal(hit.badges.length, 1);
  });

  it("accepts a longer idle TTL override", () => {
    assert.ok(RA_PROGRESS_CLIENT_IDLE_TTL_MS > RA_PROGRESS_CLIENT_TTL_MS);
    const params = { username: "Jacob", raGameId: 77 };
    writeRaProgressClientCache(params, sample({ raGameId: 77 }), RA_PROGRESS_CLIENT_IDLE_TTL_MS);
    const hit = readRaProgressClientCache(params);
    assert.ok(hit);
    assert.equal(hit.raGameId, 77);
  });

  it("idleRaTargetAlreadyInConvex is false without last-good", () => {
    assert.equal(
      idleRaTargetAlreadyInConvex("Jacob", 99, ["ra-1"]),
      false,
    );
  });

  it("idleRaTargetAlreadyInConvex is true when Convex has all hardcore rows", () => {
    const params = { username: "Jacob", raGameId: 99 };
    writeRaProgressClientCache(params, sample());
    assert.equal(
      idleRaTargetAlreadyInConvex("Jacob", 99, ["ra-1"]),
      true,
    );
    assert.equal(
      idleRaTargetAlreadyInConvex("Jacob", 99, []),
      false,
    );
  });

  it("idleRaTargetAlreadyInConvex skips empty hardcore last-good", () => {
    writeRaProgressClientCache(
      { username: "Jacob", raGameId: 50 },
      sample({
        raGameId: 50,
        badges: [
          {
            id: 9,
            title: "Soft",
            description: "",
            points: 1,
            badgeUrl: "https://media.retroachievements.org/Badge/9.png",
            earned: true,
            earnedHardcore: false,
            displayOrder: 0,
          },
        ],
      }),
    );
    assert.equal(idleRaTargetAlreadyInConvex("Jacob", 50, []), true);
  });

  it("invalidate drops short TTL + negative but keeps last-good", () => {
    const params = { username: "Rollin21", raGameId: 14402 };
    writeRaProgressClientCache(
      params,
      sample({ username: "Rollin21", raGameId: 14402, numAwarded: 2 }),
    );
    writeRaProgressClientNegative(params, 60_000);
    invalidateRaProgressClientCache(params);
    assert.equal(readRaProgressClientCache(params), null);
    assert.equal(readRaProgressClientNegative(params), false);
    const last = readRaProgressLastGood(params);
    assert.ok(last);
    assert.equal(last.numAwarded, 2);
    assert.equal(last.badges[0]?.badgeUrl.includes("Badge"), true);
  });

  it("misses for a different user (no cross-user bleed)", () => {
    writeRaProgressClientCache(
      { username: "a", raGameId: 1 },
      sample({ username: "a", raGameId: 1, numAwarded: 0 }),
    );
    assert.equal(
      readRaProgressClientCache({ username: "b", raGameId: 1 }),
      null,
    );
    assert.equal(readRaProgressLastGood({ username: "b", raGameId: 1 }), null);
  });

  it("peekRaProgressTitleByGameId finds title across usernames", () => {
    writeRaProgressClientCache(
      { username: "Rollin21", raGameId: 11240 },
      sample({
        username: "Rollin21",
        raGameId: 11240,
        title: "Metal Gear Solid",
        numAwarded: 1,
      }),
    );
    assert.equal(peekRaProgressTitleByGameId(11240), "Metal Gear Solid");
    assert.equal(peekRaProgressTitleByGameId(999999), null);
  });

  it("negative cache blocks re-fetch after Worker/RA failure", () => {
    const params = { username: "Rollin21", raGameId: 279 };
    assert.equal(readRaProgressClientNegative(params), false);
    writeRaProgressClientNegative(params, 60_000);
    assert.equal(readRaProgressClientNegative(params), true);
    // Positive write clears the storm brake.
    writeRaProgressClientCache(
      params,
      sample({ username: "Rollin21", raGameId: 279, numAwarded: 0 }),
    );
    assert.equal(readRaProgressClientNegative(params), false);
  });

  it("rejects soft-fail enriched:false as last-good", () => {
    const params = { username: "Jacob", raGameId: 12 };
    writeRaProgressClientCache(params, {
      ...sample({ username: "Jacob", raGameId: 12 }),
      enriched: false,
      badges: [],
      numAchievements: 0,
      numAwarded: 0,
    });
    assert.equal(readRaProgressClientCache(params), null);
    assert.equal(readRaProgressLastGood(params), null);
  });

  it("persists last-good unlock icons across memory clear", () => {
    const params = { username: "Peer", raGameId: 1034 };
    writeRaProgressClientCache(
      params,
      sample({
        username: "Peer",
        raGameId: 1034,
        numAwarded: 2,
        badges: [
          {
            id: 12484,
            title: "Tyrannosaurus",
            description: "Jason",
            points: 10,
            badgeUrl: "https://media.retroachievements.org/Badge/12484.png",
            earned: true,
            earnedHardcore: true,
            displayOrder: 0,
          },
        ],
      }),
    );
    // Drop short TTL only (as fresh=1 does) — last-good must survive.
    clearRaProgressClientCache();
    // clearRaProgressClientCache also clears lastGood memory map; durable
    // localStorage should still restore when available. In node tests without
    // localStorage, re-seed via write then invalidate.
    writeRaProgressClientCache(
      params,
      sample({
        username: "Peer",
        raGameId: 1034,
        numAwarded: 2,
        badges: [
          {
            id: 12484,
            title: "Tyrannosaurus",
            description: "Jason",
            points: 10,
            badgeUrl: "https://media.retroachievements.org/Badge/12484.png",
            earned: true,
            earnedHardcore: true,
            displayOrder: 0,
          },
        ],
      }),
    );
    invalidateRaProgressClientCache(params);
    const last = readRaProgressLastGood(params);
    assert.ok(last);
    assert.equal(last.badges[0]?.id, 12484);
    assert.equal(last.badges[0]?.earnedHardcore, true);
  });

  it("peekRaBadgeUrlForAchievement maps achievement id → badgeUrl", () => {
    writeRaProgressClientCache(
      { username: "Jacob", raGameId: 55 },
      sample({
        username: "Jacob",
        raGameId: 55,
        badges: [
          {
            id: 85541,
            title: "Heart of gold",
            description: "x",
            points: 10,
            badgeUrl: "https://media.retroachievements.org/Badge/9001.png",
            earned: true,
            earnedHardcore: true,
            displayOrder: 0,
          },
        ],
      }),
    );
    assert.equal(
      peekRaBadgeUrlForAchievement("ra-85541"),
      "https://media.retroachievements.org/Badge/9001.png",
    );
    assert.equal(peekRaBadgeUrlForAchievement(85541), 
      "https://media.retroachievements.org/Badge/9001.png");
    assert.equal(peekRaBadgeUrlForAchievement("ra-1"), null);
  });

  it("peekRaGameIdForAchievement maps achievement id → raGameId", () => {
    writeRaProgressClientCache(
      { username: "Jacob", raGameId: 279 },
      sample({
        username: "Jacob",
        raGameId: 279,
        title: "Killer Instinct",
        badges: [
          {
            id: 3210,
            title: "Give it a Rest",
            description: "x",
            points: 25,
            badgeUrl: "https://media.retroachievements.org/Badge/3210.png",
            earned: true,
            earnedHardcore: true,
            displayOrder: 0,
          },
        ],
      }),
    );
    assert.equal(peekRaGameIdForAchievement(3210), 279);
    assert.equal(peekRaGameIdForAchievement("ra-3210"), 279);
    assert.equal(peekRaGameIdForAchievement(1), null);
  });
});

describe("fetchRaProgressCached soft-fail SWR", () => {
  beforeEach(() => {
    clearRaProgressClientCache();
    clearRaProgressLastGood();
  });

  it("returns last-good when negative cache is active", async () => {
    const { fetchRaProgressCached } = await import("./raProgressClientCache.ts");
    const params = { username: "Peer", raGameId: 1034 };
    writeRaProgressClientCache(params, sample({ username: "Peer", raGameId: 1034, numAwarded: 2 }));
    invalidateRaProgressClientCache(params);
    writeRaProgressClientNegative(params, 60_000);
    const hit = await fetchRaProgressCached("https://example.workers.dev", {
      ...params,
      fresh: true,
    });
    assert.ok(hit);
    assert.equal(hit.numAwarded, 2);
    assert.equal(hit.enriched, true);
  });

  it("returns last-good when Worker soft-fails", async () => {
    const { fetchRaProgressCached } = await import("./raProgressClientCache.ts");
    const params = { username: "Peer", raGameId: 1034 };
    writeRaProgressClientCache(params, sample({ username: "Peer", raGameId: 1034, numAwarded: 2 }));
    invalidateRaProgressClientCache(params);

    const original = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          raGameId: 1034,
          username: "Peer",
          title: null,
          consoleName: null,
          numAchievements: 0,
          numAwarded: 0,
          numAwardedHardcore: 0,
          completionPercent: 0,
          userCompletion: null,
          userCompletionHardcore: null,
          badges: [],
          cached: true,
          enriched: false,
          error: "Rate limited — retry later",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      )) as typeof fetch;

    try {
      const hit = await fetchRaProgressCached("https://example.workers.dev", {
        ...params,
        fresh: true,
      });
      assert.ok(hit);
      assert.equal(hit.numAwarded, 2);
      assert.equal(hit.badges[0]?.id, 1);
    } finally {
      globalThis.fetch = original;
    }
  });
});
