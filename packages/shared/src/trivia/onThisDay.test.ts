import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getOnThisDay, onThisDayKey } from "./onThisDay.ts";

describe("onThisDay", () => {
  it("formats local MM-DD keys", () => {
    assert.equal(onThisDayKey(new Date(2026, 11, 2)), "12-02");
  });

  it("returns a deterministic hardware fact for Dec 2", () => {
    const a = getOnThisDay(new Date(2026, 11, 2, 12, 0, 0));
    const b = getOnThisDay(new Date(2026, 11, 2, 18, 0, 0));
    assert.equal(a.mmdd, "12-02");
    assert.equal(a.year, "1994");
    assert.match(a.text, /32X/i);
    assert.equal(a.text, b.text);
  });

  it("never returns empty text", () => {
    for (let month = 0; month < 12; month++) {
      const entry = getOnThisDay(new Date(2026, month, 15));
      assert.ok(entry.text.trim().length > 8);
      assert.ok(entry.year.length >= 4);
    }
  });
});
