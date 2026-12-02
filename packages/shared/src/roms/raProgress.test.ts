import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  emptyRaProgress,
  raBadgeUrl,
  raProgressQuery,
  raProgressUrl,
} from "./raProgress.ts";

describe("raProgress helpers", () => {
  it("builds query from username + raGameId", () => {
    const q = raProgressQuery({ username: "Jacob", raGameId: 14402 });
    assert.match(q, /u=Jacob/);
    assert.match(q, /raGameId=14402/);
  });

  it("builds absolute worker URL", () => {
    const url = raProgressUrl("https://vexis.example.workers.dev", {
      username: "Max",
      raGameId: 1,
    });
    assert.equal(
      url,
      "https://vexis.example.workers.dev/api/ra-progress?u=Max&raGameId=1",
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
    assert.equal(raBadgeUrl(""), null);
    assert.equal(raBadgeUrl(null), null);
  });

  it("emptyRaProgress merges partials", () => {
    const m = emptyRaProgress({ username: "x", numAwarded: 3 });
    assert.equal(m.username, "x");
    assert.equal(m.numAwarded, 3);
    assert.equal(m.enriched, false);
    assert.deepEqual(m.badges, []);
  });
});
