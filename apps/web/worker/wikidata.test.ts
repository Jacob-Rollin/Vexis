import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  pickWikidataSearchHit,
  resolveWikidataPlatformId,
  yearFromWikidataTime,
} from "./wikidata.ts";

describe("resolveWikidataPlatformId", () => {
  it("maps N64", () => {
    assert.equal(resolveWikidataPlatformId(".z64", null), "Q184839");
    assert.equal(resolveWikidataPlatformId(null, "N64"), "Q184839");
    assert.equal(resolveWikidataPlatformId(null, "Ultra 64"), "Q184839");
    assert.equal(resolveWikidataPlatformId(null, "nintendo64"), "Q184839");
  });
});

describe("pickWikidataSearchHit", () => {
  it("prefers base Super Mario 64 over DS remake", () => {
    const hit = pickWikidataSearchHit(
      [
        {
          id: "Q216995",
          label: "Super Mario 64",
          description: "1996 three-dimensional platform video game developed by Nintendo",
        },
        {
          id: "Q1142888",
          label: "Super Mario 64 DS",
          description: "2004 platform video game developed by Nintendo",
        },
      ],
      "Super Mario 64",
    );
    assert.equal(hit?.id, "Q216995");
  });
});

describe("yearFromWikidataTime", () => {
  it("extracts year", () => {
    assert.equal(yearFromWikidataTime("+1996-06-23T00:00:00Z"), "1996");
  });
});
