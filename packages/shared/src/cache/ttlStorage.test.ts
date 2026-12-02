import assert from "node:assert/strict";
import { afterEach, before, describe, it } from "node:test";
import {
  clearTtlJson,
  readTtlJson,
  writeTtlJson,
} from "./ttlStorage.ts";

const KEY = "vexis.test.ttl";

describe("ttlStorage", () => {
  before(() => {
    if (typeof (globalThis as { localStorage?: Storage }).localStorage !== "undefined") {
      return;
    }
    const map = new Map<string, string>();
    const mock: Storage = {
      get length() {
        return map.size;
      },
      clear() {
        map.clear();
      },
      getItem(key: string) {
        return map.has(key) ? map.get(key)! : null;
      },
      key(index: number) {
        return [...map.keys()][index] ?? null;
      },
      removeItem(key: string) {
        map.delete(key);
      },
      setItem(key: string, value: string) {
        map.set(key, String(value));
      },
    };
    Object.defineProperty(globalThis, "localStorage", {
      value: mock,
      configurable: true,
    });
  });

  afterEach(() => {
    clearTtlJson(KEY);
  });

  it("round-trips data within TTL and matching app version", () => {
    writeTtlJson(KEY, { hello: "world" }, {
      appVersion: "1.0.0",
      ttlMs: 60_000,
    });
    assert.deepEqual(readTtlJson<{ hello: string }>(KEY, "1.0.0"), {
      hello: "world",
    });
  });

  it("busts cache when app version changes", () => {
    writeTtlJson(KEY, { n: 1 }, { appVersion: "1.0.0", ttlMs: 60_000 });
    assert.equal(readTtlJson(KEY, "1.0.1"), null);
  });

  it("expires after ttl", () => {
    writeTtlJson(KEY, { n: 1 }, { appVersion: "1.0.0", ttlMs: 0 });
    assert.equal(readTtlJson(KEY, "1.0.0"), null);
  });
});
