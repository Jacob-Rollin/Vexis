import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  avatarFrameUnlocked,
  avatarFrameUnlockShortLabel,
  normalizeAvatarFrame,
} from "./avatarFrames.ts";

describe("avatarFrameUnlocked", () => {
  it("keeps default open at Sync 1", () => {
    assert.equal(avatarFrameUnlocked("default", 1), true);
  });

  it("locks Sync-gated frames below the threshold", () => {
    assert.equal(avatarFrameUnlocked("indigo-pulse", 1), false);
    assert.equal(avatarFrameUnlocked("cobalt-grid", 2), false);
    assert.equal(avatarFrameUnlocked("16bit-gold", 4), false);
    assert.equal(avatarFrameUnlocked("apex-prism", 9), false);
  });

  it("unlocks frames at or above Sync Level", () => {
    assert.equal(avatarFrameUnlocked("indigo-pulse", 2), true);
    assert.equal(avatarFrameUnlocked("cobalt-grid", 3), true);
    assert.equal(avatarFrameUnlocked("16bit-gold", 5), true);
    assert.equal(avatarFrameUnlocked("apex-prism", 10), true);
  });

  it("unlocks Apex Prism via Apex Medal below Sync 10", () => {
    assert.equal(
      avatarFrameUnlocked("apex-prism", 1, { hasApexMedal: true }),
      true,
    );
    assert.equal(
      avatarFrameUnlocked("indigo-pulse", 1, { hasApexMedal: true }),
      false,
    );
  });
});

describe("normalizeAvatarFrame", () => {
  it("falls back to default for unknown ids", () => {
    assert.equal(normalizeAvatarFrame(null), "default");
    assert.equal(normalizeAvatarFrame("not-a-frame"), "default");
    assert.equal(normalizeAvatarFrame("cobalt-grid"), "cobalt-grid");
  });
});

describe("avatarFrameUnlockShortLabel", () => {
  it("keeps compact Sync / Apex copy", () => {
    assert.equal(
      avatarFrameUnlockShortLabel({
        id: "indigo-pulse",
        label: "Indigo Pulse",
        unlockSyncLevel: 2,
        description: "",
      }),
      "Sync 2",
    );
    assert.equal(
      avatarFrameUnlockShortLabel({
        id: "apex-prism",
        label: "Apex Prism",
        unlockSyncLevel: 10,
        unlockViaApexMedal: true,
        description: "",
      }),
      "Sync 10 · Apex",
    );
  });
});
