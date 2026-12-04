import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  RA_PROGRESS_NEG_TTL_SECONDS,
  RA_PROGRESS_USER_RATE_LIMIT,
  raProgressMustHonorNegativeCache,
  raProgressRateExceeded,
  raProgressSoftFailPayload,
} from "./raProgressGuard.ts";

describe("raProgressGuard", () => {
  it("trips rate limit above the Free-tier ceiling", () => {
    assert.equal(raProgressRateExceeded(RA_PROGRESS_USER_RATE_LIMIT), false);
    assert.equal(raProgressRateExceeded(RA_PROGRESS_USER_RATE_LIMIT + 1), true);
  });

  it("always honors negative cache even when fresh=1", () => {
    assert.equal(raProgressMustHonorNegativeCache(true), true);
    assert.equal(raProgressMustHonorNegativeCache(false), true);
  });

  it("builds a soft-fail body clients already understand", () => {
    const body = raProgressSoftFailPayload("Rollin21", 14402, "upstream");
    assert.equal(body.enriched, false);
    assert.equal(body.raGameId, 14402);
    assert.equal(body.error, "upstream");
    assert.equal(body.badges.length, 0);
    assert.ok(RA_PROGRESS_NEG_TTL_SECONDS >= 30);
  });
});
