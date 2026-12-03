import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  clearSessionAwardedGate,
  markAwardedThisSession,
  wasAwardedThisSession,
  unmarkAwardedThisSession,
} from "./sessionAwardGate.ts";
import {
  localUnlockedStorageKey,
  persistLocalUnlockedMedal,
  readLocalUnlockedMedals,
} from "./localUnlocked.ts";

describe("session award gate", () => {
  afterEach(() => {
    clearSessionAwardedGate();
  });

  it("short-circuits duplicate awardMedal keys for the session", () => {
    assert.equal(wasAwardedThisSession("u1", "sys_first_boot"), false);
    markAwardedThisSession("u1", "sys_first_boot");
    assert.equal(wasAwardedThisSession("u1", "sys_first_boot"), true);
    unmarkAwardedThisSession("u1", "sys_first_boot");
    assert.equal(wasAwardedThisSession("u1", "sys_first_boot"), false);
  });

  it("scopes awardKey separately from bare medalId", () => {
    markAwardedThisSession("u1", "bounty-x", "bounty-x:2026-W01");
    assert.equal(wasAwardedThisSession("u1", "bounty-x"), false);
    assert.equal(
      wasAwardedThisSession("u1", "bounty-x", "bounty-x:2026-W01"),
      true,
    );
  });
});

describe("local unlocked cache", () => {
  afterEach(() => {
    try {
      globalThis.localStorage?.removeItem(localUnlockedStorageKey("u1"));
    } catch {
      // ignore
    }
  });

  it("round-trips medal ids through localStorage", () => {
    if (typeof globalThis.localStorage === "undefined") {
      const store = new Map<string, string>();
      // @ts-expect-error test shim
      globalThis.localStorage = {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
      };
      // @ts-expect-error test shim
      globalThis.window = globalThis;
    }
    persistLocalUnlockedMedal("u1", "sys_first_boot");
    persistLocalUnlockedMedal("u1", "sys_set_avatar");
    const ids = readLocalUnlockedMedals("u1");
    assert.ok(ids.includes("sys_first_boot"));
    assert.ok(ids.includes("sys_set_avatar"));
  });
});
