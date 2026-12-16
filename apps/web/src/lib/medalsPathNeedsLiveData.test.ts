import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { medalsPathNeedsLiveData } from "./medalsPathNeedsLiveData.ts";

describe("medalsPathNeedsLiveData", () => {
  it("enables Profile and Medals routes", () => {
    assert.equal(medalsPathNeedsLiveData("/profile"), true);
    assert.equal(medalsPathNeedsLiveData("/profile/jacob"), true);
    assert.equal(medalsPathNeedsLiveData("/profile-shell"), true);
    assert.equal(medalsPathNeedsLiveData("/medals"), true);
    assert.equal(medalsPathNeedsLiveData("/medals/"), true);
  });

  it("skips companion pages that do not paint unlocks", () => {
    assert.equal(medalsPathNeedsLiveData("/"), false);
    assert.equal(medalsPathNeedsLiveData("/messages"), false);
    assert.equal(medalsPathNeedsLiveData("/multiplayer"), false);
    assert.equal(medalsPathNeedsLiveData("/login"), false);
    assert.equal(medalsPathNeedsLiveData(null), false);
    assert.equal(medalsPathNeedsLiveData(undefined), false);
  });
});
