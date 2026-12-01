import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  emptyGameMetadata,
  gameMetadataQuery,
  gameMetadataUrl,
} from "./gameMetadata.ts";

describe("gameMetadata helpers", () => {
  it("builds query from title + system + hashes", () => {
    const q = gameMetadataQuery({
      title: "Super Mario 64",
      system: "N64",
      extension: ".z64",
      md5: "ABC",
      raGameId: 1001,
    });
    assert.match(q, /title=Super\+Mario\+64/);
    assert.match(q, /system=N64/);
    assert.match(q, /extension=\.z64/);
    assert.match(q, /md5=abc/);
    assert.match(q, /raGameId=1001/);
  });

  it("builds absolute worker URL", () => {
    const url = gameMetadataUrl("https://vexis.example.workers.dev", {
      title: "Celeste",
    });
    assert.equal(
      url,
      "https://vexis.example.workers.dev/api/game-metadata?title=Celeste",
    );
  });

  it("emptyGameMetadata merges partials", () => {
    const m = emptyGameMetadata({ title: "X", screenshots: ["a"] });
    assert.equal(m.title, "X");
    assert.deepEqual(m.screenshots, ["a"]);
    assert.equal(m.coverUrl, null);
    assert.equal(m.enriched, false);
  });
});
