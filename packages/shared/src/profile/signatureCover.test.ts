import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveSignatureGameCover } from "./signatureCover.ts";

describe("resolveSignatureGameCover", () => {
  it("prefers stored https cover", () => {
    assert.equal(
      resolveSignatureGameCover({
        signatureCover: "https://cdn.example/cover.png",
        signatureTitle: "GoldenEye 007",
        shelf: [
          {
            title: "GoldenEye 007",
            cover_art_url: "https://cdn.example/other.png",
          },
        ],
      }),
      "https://cdn.example/cover.png",
    );
  });

  it("rejects local schemes and falls back to shelf https", () => {
    assert.equal(
      resolveSignatureGameCover({
        signatureCover: "vexis-art://local/abc",
        signatureTitle: "GoldenEye 007",
        shelf: [
          {
            title: "GoldenEye 007",
            cover_art_url: "https://cdn.example/goldeneye.png",
          },
        ],
      }),
      "https://cdn.example/goldeneye.png",
    );
  });

  it("falls back to local remote cover by title", () => {
    assert.equal(
      resolveSignatureGameCover({
        signatureCover: null,
        signatureTitle: "Metal Gear Solid",
        localGames: [
          {
            title: "Metal Gear Solid",
            coverArtUrl: "vexis-art://local/mgs",
            coverRemoteUrl: "https://cdn.example/mgs.png",
          },
        ],
      }),
      "https://cdn.example/mgs.png",
    );
  });

  it("returns null when only local schemes exist", () => {
    assert.equal(
      resolveSignatureGameCover({
        signatureCover: "vexis-art://local/abc",
        signatureTitle: "GoldenEye 007",
        localGames: [
          {
            title: "GoldenEye 007",
            coverArtUrl: "vexis-art://local/ge",
          },
        ],
      }),
      null,
    );
  });
});
