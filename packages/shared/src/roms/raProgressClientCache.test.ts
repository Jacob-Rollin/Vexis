import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import {
  clearRaProgressClientCache,
  raProgressClientCacheKey,
  readRaProgressClientCache,
  writeRaProgressClientCache,
} from "./raProgressClientCache.ts";
import { emptyRaProgress } from "./raProgress.ts";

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

  it("round-trips within TTL", () => {
    const params = { username: "Jacob", raGameId: 99 };
    const data = emptyRaProgress({
      username: "Jacob",
      raGameId: 99,
      numAwarded: 3,
      numAchievements: 10,
      enriched: true,
    });
    writeRaProgressClientCache(params, data);
    const hit = readRaProgressClientCache(params);
    assert.ok(hit);
    assert.equal(hit.numAwarded, 3);
    assert.equal(hit.cached, true);
  });

  it("misses for a different user (no cross-user bleed)", () => {
    writeRaProgressClientCache(
      { username: "a", raGameId: 1 },
      emptyRaProgress({ username: "a", raGameId: 1, enriched: true }),
    );
    assert.equal(
      readRaProgressClientCache({ username: "b", raGameId: 1 }),
      null,
    );
  });
});
