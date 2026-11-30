import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_AVATAR_SRC,
  resolveAvatarSrc,
} from "./resolveAvatarSrc.ts";

/** Must match packages/shared/src/appwrite/constants.ts */
const PROJECT = "6b0cc6c7002339fafca8";

describe("resolveAvatarSrc", () => {
  it("maps pool ids and relative paths to absolute /avatars/", () => {
    assert.equal(resolveAvatarSrc("avatar-22"), "/avatars/avatar-22.png");
    assert.equal(
      resolveAvatarSrc("./avatars/avatar-07.png"),
      "/avatars/avatar-07.png",
    );
    assert.equal(resolveAvatarSrc("04"), "/avatars/avatar-04.png");
    assert.equal(resolveAvatarSrc(null), DEFAULT_AVATAR_SRC);
  });

  it("appends project= to Appwrite storage URLs missing it", () => {
    const bare =
      "https://nyc.cloud.appwrite.io/v1/storage/buckets/avatars/files/abc/view";
    assert.equal(resolveAvatarSrc(bare), `${bare}?project=${PROJECT}`);
  });

  it("leaves complete Appwrite view URLs unchanged", () => {
    const full = `https://nyc.cloud.appwrite.io/v1/storage/buckets/avatars/files/abc/view?project=${PROJECT}`;
    assert.equal(resolveAvatarSrc(full), full);
  });
});
