import assert from "node:assert/strict";
import { afterEach, before, describe, it } from "node:test";
import {
  clearDurableJson,
  durableCacheKey,
  readDurableJson,
  writeDurableJson,
  ownMedalsSwrKey,
  ownProfileSwrKey,
} from "./staticBlobCache.ts";
import { clearTtlJson } from "./ttlStorage.ts";

describe("staticBlobCache", () => {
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
    clearDurableJson("medalCatalog");
    clearTtlJson(ownProfileSwrKey("u1"));
    clearTtlJson(ownMedalsSwrKey("u1"));
  });

  it("keys namespaces without cross-bleed", () => {
    writeDurableJson("medalCatalog", [{ id: "a" }]);
    writeDurableJson("storeCatalog", { games: [] });
    assert.deepEqual(readDurableJson("medalCatalog"), [{ id: "a" }]);
    assert.notEqual(
      durableCacheKey("medalCatalog"),
      durableCacheKey("storeCatalog"),
    );
  });

  it("scopes own profile SWR keys by userId", () => {
    assert.notEqual(ownProfileSwrKey("u1"), ownProfileSwrKey("u2"));
    assert.notEqual(ownMedalsSwrKey("u1"), ownMedalsSwrKey("u2"));
  });
});
