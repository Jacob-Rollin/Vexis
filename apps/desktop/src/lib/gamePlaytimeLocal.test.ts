import assert from "node:assert/strict";
import { describe, it, before, beforeEach } from "node:test";
import {
  formatGamePlayHours,
  formatGamePlayHoursPlayed,
  gamePlaytimeKey,
  getGamePlaySeconds,
  recordGamePlaySession,
} from "./gamePlaytimeLocal.ts";

const USER = "user-test-1";

before(() => {
  if (typeof globalThis.localStorage !== "undefined") return;
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    value: {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => {
        store.set(k, String(v));
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
      clear: () => store.clear(),
    },
    configurable: true,
  });
});

function clearStore(): void {
  localStorage.clear();
}

describe("gamePlaytimeKey", () => {
  it("prefers content sha1 over path-like library id", () => {
    assert.equal(
      gamePlaytimeKey({
        id: "abcdef0123456789",
        contentSha1: "DEADBEEF",
        raGameId: 1446,
      }),
      "sha1:deadbeef",
    );
  });

  it("falls through sha1 → md5 → crc → ra → remote → id", () => {
    assert.equal(gamePlaytimeKey({ contentMd5: "ABC" }), "md5:abc");
    assert.equal(gamePlaytimeKey({ contentCrc32: "FF00" }), "crc32:ff00");
    assert.equal(gamePlaytimeKey({ raGameId: 1446 }), "ra:1446");
    assert.equal(
      gamePlaytimeKey({ remoteGameId: "store-1" }),
      "remote:store-1",
    );
    assert.equal(gamePlaytimeKey({ id: "lib-1" }), "id:lib-1");
    assert.equal(gamePlaytimeKey({}), null);
  });

  it("rejects non-positive raGameId", () => {
    assert.equal(gamePlaytimeKey({ raGameId: 0 }), null);
    assert.equal(gamePlaytimeKey({ raGameId: -1, id: "x" }), "id:x");
  });
});

describe("recordGamePlaySession", () => {
  beforeEach(clearStore);

  it("accumulates seconds under content identity across re-adds", () => {
    const first = { id: "path-a", contentSha1: "abc123" };
    const reAdd = { id: "path-b", contentSha1: "ABC123" };
    assert.equal(recordGamePlaySession(USER, first, 3600), 3600);
    assert.equal(recordGamePlaySession(USER, reAdd, 1800), 5400);
    assert.equal(getGamePlaySeconds(USER, { contentSha1: "abc123" }), 5400);
    assert.equal(getGamePlaySeconds(USER, reAdd), 5400);
  });

  it("ignores zero / negative elapsed", () => {
    const game = { id: "g1" };
    assert.equal(recordGamePlaySession(USER, game, 0), 0);
    assert.equal(recordGamePlaySession(USER, game, -5), 0);
  });
});

describe("formatGamePlayHours", () => {
  it("formats Attract-style hours", () => {
    assert.equal(formatGamePlayHours(0), null);
    assert.equal(formatGamePlayHours(60), "<0.1 hrs");
    assert.equal(formatGamePlayHours(3600 * 4.2), "4.2 hrs");
    assert.equal(formatGamePlayHours(3600 * 12.4), "12 hrs");
    assert.equal(formatGamePlayHoursPlayed(3600 * 4.2), "4.2 hrs played");
  });
});
