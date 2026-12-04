import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isUsefulWorkerMetadata } from "./worker-metadata-useful.ts";

describe("isUsefulWorkerMetadata", () => {
  it("rejects empty / thin Worker payloads", () => {
    assert.equal(isUsefulWorkerMetadata(null), false);
    assert.equal(
      isUsefulWorkerMetadata({
        coverUrl: null,
        bannerUrl: null,
        titleScreenUrl: null,
        raGameId: null,
        developer: null,
        publisher: null,
        genre: null,
        year: null,
        description: null,
        screenshots: [],
      }),
      false,
    );
  });

  it("accepts cover, RA id, or screenshots", () => {
    assert.equal(
      isUsefulWorkerMetadata({
        coverUrl: "https://cdn.example/box.png",
        bannerUrl: null,
        titleScreenUrl: null,
        raGameId: null,
        developer: null,
        publisher: null,
        genre: null,
        year: null,
        description: null,
        screenshots: [],
      }),
      true,
    );
    assert.equal(
      isUsefulWorkerMetadata({
        coverUrl: null,
        bannerUrl: null,
        titleScreenUrl: null,
        raGameId: 10003,
        developer: null,
        publisher: null,
        genre: null,
        year: null,
        description: null,
        screenshots: [],
      }),
      true,
    );
    assert.equal(
      isUsefulWorkerMetadata({
        coverUrl: null,
        bannerUrl: null,
        titleScreenUrl: null,
        raGameId: null,
        developer: null,
        publisher: null,
        genre: null,
        year: null,
        description: null,
        screenshots: ["https://cdn.example/snap.png"],
      }),
      true,
    );
  });
});
