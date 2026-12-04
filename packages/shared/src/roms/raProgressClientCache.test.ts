import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import {
  clearRaProgressClientCache,
  invalidateRaProgressClientCache,
  raProgressClientCacheKey,
  readRaProgressClientCache,
  readRaProgressClientNegative,
  writeRaProgressClientCache,
  writeRaProgressClientNegative,
} from "./raProgressClientCache.ts";

describe("raProgressClientCache", () => {
  beforeEach(() => {
    clearRaProgressClientCache();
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
    writeRaProgressClientCache(params, {
      raGameId: 99,
      username: "Jacob",
      title: null,
      consoleName: null,
      numAchievements: 10,
      numAwarded: 3,
      numAwardedHardcore: 2,
      completionPercent: 30,
      userCompletion: null,
      userCompletionHardcore: null,
      badges: [],
      cached: false,
      enriched: true,
    });
    const hit = readRaProgressClientCache(params);
    assert.ok(hit);
    assert.equal(hit.numAwarded, 3);
    assert.equal(hit.cached, true);
  });

  it("invalidate drops a single user+game entry", () => {
    const params = { username: "Rollin21", raGameId: 14402 };
    writeRaProgressClientCache(params, {
      raGameId: 14402,
      username: "Rollin21",
      title: null,
      consoleName: null,
      numAchievements: 21,
      numAwarded: 2,
      numAwardedHardcore: 2,
      completionPercent: 10,
      userCompletion: null,
      userCompletionHardcore: null,
      badges: [],
      cached: false,
      enriched: true,
    });
    invalidateRaProgressClientCache(params);
    assert.equal(readRaProgressClientCache(params), null);
  });

  it("misses for a different user (no cross-user bleed)", () => {
    writeRaProgressClientCache(
      { username: "a", raGameId: 1 },
      {
        raGameId: 1,
        username: "a",
        title: null,
        consoleName: null,
        numAchievements: 1,
        numAwarded: 0,
        numAwardedHardcore: 0,
        completionPercent: 0,
        userCompletion: null,
        userCompletionHardcore: null,
        badges: [],
        cached: false,
        enriched: true,
      },
    );
    assert.equal(
      readRaProgressClientCache({ username: "b", raGameId: 1 }),
      null,
    );
  });

  it("negative cache blocks re-fetch after Worker/RA failure", () => {
    const params = { username: "Rollin21", raGameId: 279 };
    assert.equal(readRaProgressClientNegative(params), false);
    writeRaProgressClientNegative(params, 60_000);
    assert.equal(readRaProgressClientNegative(params), true);
    // Positive write clears the storm brake.
    writeRaProgressClientCache(params, {
      raGameId: 279,
      username: "Rollin21",
      title: null,
      consoleName: null,
      numAchievements: 1,
      numAwarded: 0,
      numAwardedHardcore: 0,
      completionPercent: 0,
      userCompletion: null,
      userCompletionHardcore: null,
      badges: [],
      cached: false,
      enriched: true,
    });
    assert.equal(readRaProgressClientNegative(params), false);
  });

  it("invalidate clears negative entries too", () => {
    const params = { username: "Jacob", raGameId: 12 };
    writeRaProgressClientNegative(params, 60_000);
    invalidateRaProgressClientCache(params);
    assert.equal(readRaProgressClientNegative(params), false);
  });
});
