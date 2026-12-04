import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isLegacyAppwriteProfile, type LocalProfile } from "./localProfiles.ts";

function base(
  overrides: Partial<LocalProfile> = {},
): LocalProfile {
  return {
    userId: "user_1",
    displayName: "Player",
    username: "player",
    email: "",
    avatarUrl: null,
    avatarPoolId: null,
    lastUsedAt: "2026-12-04T00:00:00.000Z",
    ...overrides,
  };
}

describe("isLegacyAppwriteProfile", () => {
  it("keeps explicitly tagged Convex chips", () => {
    assert.equal(
      isLegacyAppwriteProfile(
        base({ backend: "convex", email: "old@example.com" }),
      ),
      false,
    );
  });

  it("drops explicitly tagged Appwrite chips", () => {
    assert.equal(
      isLegacyAppwriteProfile(base({ backend: "appwrite" })),
      true,
    );
  });

  it("treats untagged email chips as Appwrite-era", () => {
    assert.equal(
      isLegacyAppwriteProfile(base({ email: "jacob@example.com" })),
      true,
    );
  });

  it("keeps untagged username-only Convex-era chips", () => {
    assert.equal(isLegacyAppwriteProfile(base({ email: "" })), false);
  });
});
