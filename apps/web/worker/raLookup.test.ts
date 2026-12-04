import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canonicalizeRaGameId,
  normalizeRaMatchTitle,
  pickRaGameIdFromList,
  resolveRaConsoleId,
} from "./raLookup.ts";

describe("resolveRaConsoleId", () => {
  it("maps N64 extension and system labels", () => {
    assert.equal(resolveRaConsoleId(".z64", null), 2);
    assert.equal(resolveRaConsoleId("z64", "ignored"), 2);
    assert.equal(resolveRaConsoleId(".n64", null), 2);
    assert.equal(resolveRaConsoleId(".v64", null), 2);
    assert.equal(resolveRaConsoleId(null, "N64"), 2);
    assert.equal(resolveRaConsoleId(null, "Nintendo 64"), 2);
    assert.equal(resolveRaConsoleId(null, "nintendo64"), 2);
    assert.equal(resolveRaConsoleId(null, "Ultra 64"), 2);
  });

  it("maps NES / SNES / Genesis", () => {
    assert.equal(resolveRaConsoleId(".nes", null), 7);
    assert.equal(resolveRaConsoleId(".sfc", null), 3);
    assert.equal(resolveRaConsoleId(null, "genesis"), 1);
  });
});

describe("normalizeRaMatchTitle", () => {
  it("strips RA subset markers and punctuation", () => {
    assert.equal(
      normalizeRaMatchTitle("Super Mario 64"),
      "super mario 64",
    );
    assert.equal(
      normalizeRaMatchTitle("~Hack~ Super Mario 64"),
      "super mario 64",
    );
  });
});

describe("pickRaGameIdFromList", () => {
  const list = [
    { ID: 1004, Title: "Super Mario 64", NumAchievements: 113 },
    { ID: 9001, Title: "~Hack~ Super Mario 64 Multiplayer", NumAchievements: 20 },
    { ID: 9002, Title: "Super Mario 64: The Green Stars", NumAchievements: 80 },
    { ID: 777, Title: "Mario Kart 64", NumAchievements: 60 },
  ];

  it("exact-matches Super Mario 64 and skips hacks", () => {
    assert.equal(pickRaGameIdFromList(list, "Super Mario 64"), 1004);
  });

  it("returns null when nothing is close", () => {
    assert.equal(pickRaGameIdFromList(list, "Celeste"), null);
  });

  it("allows subset titles when the query asks for one", () => {
    assert.equal(
      pickRaGameIdFromList(list, "~Hack~ Super Mario 64 Multiplayer"),
      9001,
    );
  });
});

describe("canonicalizeRaGameId", () => {
  it("maps Killer Instinct USA untested hash id to the 53-cheev set", () => {
    assert.equal(canonicalizeRaGameId(1_100_000_279), 279);
    assert.equal(canonicalizeRaGameId(279), 279);
    assert.equal(canonicalizeRaGameId(1_000_000_279), 279);
    assert.equal(canonicalizeRaGameId(0), null);
    assert.equal(canonicalizeRaGameId(null), null);
  });
});
