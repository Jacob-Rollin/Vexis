import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  readConvexAuthBundleFromLocalStorage,
  userIdFromAccessToken,
} from "./convexAuthTokens.ts";

function fakeJwt(sub: string): string {
  const header = Buffer.from(
    JSON.stringify({ alg: "HS256", typ: "JWT" }),
  ).toString("base64url");
  const payload = Buffer.from(JSON.stringify({ sub })).toString("base64url");
  return `${header}.${payload}.sig`;
}

describe("convexAuthTokens", () => {
  it("decodes user id from access token sub", () => {
    assert.equal(userIdFromAccessToken(fakeJwt("user_abc")), "user_abc");
    assert.equal(userIdFromAccessToken("not-a-jwt"), null);
  });

  it("reads namespaced Convex Auth keys from storage", () => {
    const store = new Map<string, string>();
    const storage = {
      get length() {
        return store.size;
      },
      key(i: number) {
        return [...store.keys()][i] ?? null;
      },
      getItem(k: string) {
        return store.has(k) ? store.get(k)! : null;
      },
      setItem(k: string, v: string) {
        store.set(k, v);
      },
      removeItem(k: string) {
        store.delete(k);
      },
      clear() {
        store.clear();
      },
    } as Storage;

    const access = fakeJwt("jh7abc");
    storage.setItem("__convexAuthJWT_httpsuncommonfly691convexcloud", access);
    storage.setItem(
      "__convexAuthRefreshToken_httpsuncommonfly691convexcloud",
      "refresh-1",
    );

    const bundle = readConvexAuthBundleFromLocalStorage(storage);
    assert.ok(bundle);
    assert.equal(bundle.userId, "jh7abc");
    assert.equal(bundle.accessToken, access);
    assert.equal(bundle.refreshToken, "refresh-1");
  });
});
