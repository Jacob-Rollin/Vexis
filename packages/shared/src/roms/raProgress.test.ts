import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  emptyRaProgress,
  healRaBadgeArtUrl,
  isMangledRaBadgeUrl,
  raBadgeUrl,
  raProgressQuery,
  raProgressUrl,
} from "./raProgress.ts";

describe("raProgress helpers", () => {
  it("builds query from username + raGameId", () => {
    const q = raProgressQuery({ username: "Jacob", raGameId: 14402 });
    assert.match(q, /u=Jacob/);
    assert.match(q, /raGameId=14402/);
    assert.doesNotMatch(q, /fresh=/);
  });

  it("canonicalizes Connect virtual game ids (KI USA → 279)", () => {
    const q = raProgressQuery({
      username: "Rollin21",
      raGameId: 1_100_000_279,
    });
    assert.match(q, /raGameId=279/);
    assert.doesNotMatch(q, /raGameId=1100000279/);
  });

  it("adds fresh=1 when requested for award sync", () => {
    const q = raProgressQuery({
      username: "Rollin21",
      raGameId: 14402,
      fresh: true,
    });
    assert.match(q, /u=Rollin21/);
    assert.match(q, /raGameId=14402/);
    assert.match(q, /fresh=1/);
  });

  it("builds absolute worker URL", () => {
    const origin = "https://example.workers.dev";
    const url = raProgressUrl(origin, {
      username: "Max",
      raGameId: 1,
    });
    assert.equal(url, `${origin}/api/ra-progress?u=Max&raGameId=1`);
    const freshUrl = raProgressUrl(origin, {
      username: "Max",
      raGameId: 1,
      fresh: true,
    });
    assert.equal(
      freshUrl,
      `${origin}/api/ra-progress?u=Max&raGameId=1&fresh=1`,
    );
  });

  it("raBadgeUrl builds absolute media CDN urls", () => {
    assert.equal(
      raBadgeUrl("85541"),
      "https://media.retroachievements.org/Badge/85541.png",
    );
    assert.equal(
      raBadgeUrl("85541", { locked: true }),
      "https://media.retroachievements.org/Badge/85541_lock.png",
    );
    assert.equal(
      raBadgeUrl("/Badge/85541.png"),
      "https://media.retroachievements.org/Badge/85541.png",
    );
    assert.equal(
      raBadgeUrl("https://media.retroachievements.org/Badge/x.png"),
      "https://media.retroachievements.org/Badge/x.png",
    );
    assert.equal(
      raBadgeUrl("https://retroachievements.org/Badge/x.png"),
      "https://media.retroachievements.org/Badge/x.png",
    );
    assert.equal(raBadgeUrl(""), null);
    assert.equal(raBadgeUrl(null), null);
  });

  it("healRaBadgeArtUrl fixes bare names and mangled httpsArtUrl paths", () => {
    assert.equal(
      healRaBadgeArtUrl("85541"),
      "https://media.retroachievements.org/Badge/85541.png",
    );
    assert.equal(
      healRaBadgeArtUrl("https://media.retroachievements.org/85541"),
      "https://media.retroachievements.org/Badge/85541.png",
    );
    assert.equal(
      healRaBadgeArtUrl("https://media.retroachievements.org/Badge/9.png"),
      "https://media.retroachievements.org/Badge/9.png",
    );
    assert.equal(healRaBadgeArtUrl(""), null);
    assert.equal(healRaBadgeArtUrl(null), null);
    assert.equal(isMangledRaBadgeUrl("85541"), true);
    assert.equal(
      isMangledRaBadgeUrl("https://media.retroachievements.org/85541"),
      true,
    );
    assert.equal(
      isMangledRaBadgeUrl("https://media.retroachievements.org/Badge/9.png"),
      false,
    );
  });

  it("emptyRaProgress merges partials", () => {
    const m = emptyRaProgress({ username: "x", numAwarded: 3 });
    assert.equal(m.username, "x");
    assert.equal(m.numAwarded, 3);
    assert.equal(m.enriched, false);
    assert.deepEqual(m.badges, []);
  });
});
