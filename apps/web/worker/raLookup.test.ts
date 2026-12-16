import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canonicalizeRaGameId,
  normalizeRaMatchTitle,
  pickRaGameIdFromList,
  pickSgdbSearchGameId,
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

  it("prefers PS2 system over .iso → PS1 extension default", () => {
    assert.equal(resolveRaConsoleId(".iso", "PS2"), 21);
    assert.equal(resolveRaConsoleId(".chd", "PlayStation 2"), 21);
    assert.equal(resolveRaConsoleId(".cue", "PS1"), 12);
    assert.equal(resolveRaConsoleId(".iso", null), 12);
    assert.equal(resolveRaConsoleId(null, "PS2"), 21);
    assert.equal(resolveRaConsoleId(".iso", "PSP"), 41);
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

  it("does not collapse numbered sequels onto the base title", () => {
    const gt = [
      { ID: 1, Title: "Gran Turismo", NumAchievements: 50 },
      { ID: 3, Title: "Gran Turismo 3: A-Spec", NumAchievements: 80 },
      { ID: 4, Title: "Gran Turismo 4", NumAchievements: 90 },
    ];
    assert.equal(pickRaGameIdFromList(gt, "Gran Turismo 3 A-Spec"), 3);
    assert.equal(pickRaGameIdFromList(gt, "Gran Turismo 4"), 4);
    // Sequel query with only the base title on the list → no false hit.
    assert.equal(
      pickRaGameIdFromList(
        [{ ID: 1, Title: "Gran Turismo", NumAchievements: 99 }],
        "Gran Turismo 3 A-Spec",
      ),
      null,
    );
  });

  it("does not collapse distinct subtitles onto the base title", () => {
    const gta = [
      { ID: 10, Title: "Grand Theft Auto", NumAchievements: 40 },
      { ID: 11, Title: "Grand Theft Auto: Vice City", NumAchievements: 70 },
      { ID: 12, Title: "Grand Theft Auto: San Andreas", NumAchievements: 80 },
    ];
    assert.equal(
      pickRaGameIdFromList(gta, "Grand Theft Auto San Andreas"),
      12,
    );
    assert.equal(
      pickRaGameIdFromList(gta, "Grand Theft Auto - Vice City"),
      11,
    );
    assert.equal(
      pickRaGameIdFromList(
        [{ ID: 10, Title: "Grand Theft Auto", NumAchievements: 99 }],
        "Grand Theft Auto San Andreas",
      ),
      null,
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

describe("pickSgdbSearchGameId", () => {
  it("prefers exact sequel over franchise hub first hit", () => {
    const data = [
      { id: 1, name: "Gran Turismo" },
      { id: 3, name: "Gran Turismo 3: A-Spec" },
      { id: 4, name: "Gran Turismo 4" },
    ];
    assert.equal(pickSgdbSearchGameId(data, "Gran Turismo 3 A-Spec"), 3);
    assert.equal(pickSgdbSearchGameId(data, "Gran Turismo 4"), 4);
  });

  it("rejects base-title-only collapse for distinct subtitles", () => {
    const data = [{ id: 10, name: "Grand Theft Auto" }];
    assert.equal(
      pickSgdbSearchGameId(data, "Grand Theft Auto San Andreas"),
      null,
    );
  });

  it("matches San Andreas when present", () => {
    const data = [
      { id: 10, name: "Grand Theft Auto" },
      { id: 12, name: "Grand Theft Auto: San Andreas" },
    ];
    assert.equal(
      pickSgdbSearchGameId(data, "Grand Theft Auto - San Andreas"),
      12,
    );
  });
});
