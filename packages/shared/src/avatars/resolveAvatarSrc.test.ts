import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_AVATAR_SRC,
  canonicalPoolAvatarSrc,
  extractPoolAvatarSrc,
  isFileProtocolRenderer,
  poolSrcFromLegacyUploadName,
  renderableAvatarSrc,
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

  it("canonicalizes Electron asset and file:// pool paths", () => {
    assert.equal(
      resolveAvatarSrc("file:///tmp/app/avatars/avatar-15.png"),
      "/avatars/avatar-15.png",
    );
    assert.equal(
      resolveAvatarSrc("./avatars/avatar-03.png"),
      "/avatars/avatar-03.png",
    );
    assert.equal(
      resolveAvatarSrc("/avatars/avatar-11.png"),
      "/avatars/avatar-11.png",
    );
  });

  it("appends project= to Appwrite storage URLs missing it", () => {
    const bare =
      "https://nyc.cloud.appwrite.io/v1/storage/buckets/avatars/files/abc/view";
    assert.equal(resolveAvatarSrc(bare), `${bare}?project=${PROJECT}`);
  });

  it("leaves complete Appwrite view URLs unchanged (never remaps to pool)", () => {
    const full = `https://nyc.cloud.appwrite.io/v1/storage/buckets/avatars/files/abc/view?project=${PROJECT}`;
    assert.equal(resolveAvatarSrc(full), full);
    assert.equal(extractPoolAvatarSrc(full), null);
  });
});

describe("canonicalPoolAvatarSrc", () => {
  it("stores stable public paths from picker ids", () => {
    assert.equal(canonicalPoolAvatarSrc("22"), "/avatars/avatar-22.png");
    assert.equal(canonicalPoolAvatarSrc("avatar-07"), "/avatars/avatar-07.png");
    assert.equal(canonicalPoolAvatarSrc(3), "/avatars/avatar-03.png");
    assert.equal(canonicalPoolAvatarSrc(null), DEFAULT_AVATAR_SRC);
  });
});

describe("extractPoolAvatarSrc", () => {
  it("pulls pool id from messy stored values", () => {
    assert.equal(
      extractPoolAvatarSrc("./avatars/avatar-09.png"),
      "/avatars/avatar-09.png",
    );
    assert.equal(extractPoolAvatarSrc("avatar-09"), "/avatars/avatar-09.png");
    assert.equal(extractPoolAvatarSrc("09"), "/avatars/avatar-09.png");
    assert.equal(extractPoolAvatarSrc(null), null);
    assert.equal(
      extractPoolAvatarSrc("vexis-avatar-06.png"),
      "/avatars/avatar-06.png",
    );
  });
});

describe("poolSrcFromLegacyUploadName", () => {
  it("maps old pool Storage filenames only", () => {
    assert.equal(
      poolSrcFromLegacyUploadName("vexis-avatar-32.png"),
      "/avatars/avatar-32.png",
    );
    assert.equal(poolSrcFromLegacyUploadName("crop.webp"), null);
    assert.equal(poolSrcFromLegacyUploadName("avatar-11.png"), null);
  });
});

describe("renderableAvatarSrc", () => {
  it("keeps canonical absolute pool paths outside file://", () => {
    assert.equal(isFileProtocolRenderer(), false);
    assert.equal(
      renderableAvatarSrc("/avatars/avatar-11.png"),
      "/avatars/avatar-11.png",
    );
    assert.equal(renderableAvatarSrc("avatar-11"), "/avatars/avatar-11.png");
  });

  it("rewrites pool paths for packaged Electron file://", () => {
    const prev = globalThis.window;
    // Minimal stub — only protocol is read.
    (globalThis as { window?: { location: { protocol: string } } }).window = {
      location: { protocol: "file:" },
    };
    try {
      assert.equal(isFileProtocolRenderer(), true);
      assert.equal(
        renderableAvatarSrc("/avatars/avatar-11.png"),
        "./avatars/avatar-11.png",
      );
      assert.equal(
        renderableAvatarSrc(DEFAULT_AVATAR_SRC),
        "./avatars/avatar-01.png",
      );
      // Storage URLs stay absolute https (friends still load custom uploads).
      const full =
        "https://nyc.cloud.appwrite.io/v1/storage/buckets/avatars/files/abc/view?project=6b0cc6c7002339fafca8";
      assert.equal(renderableAvatarSrc(full), full);
    } finally {
      if (prev === undefined) {
        Reflect.deleteProperty(globalThis, "window");
      } else {
        (globalThis as { window?: unknown }).window = prev;
      }
    }
  });
});
