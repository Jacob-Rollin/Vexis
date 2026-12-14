import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  avatarColorUnlocked,
  avatarFrameUnlocked,
  avatarFrameUnlockShortLabel,
  avatarFxUnlocked,
  normalizeAvatarFrame,
  parseAvatarFrame,
  resolvePersistedAvatarFrame,
  serializeAvatarFrame,
} from "./avatarFrames.ts";

describe("parseAvatarFrame", () => {
  it("maps legacy presets", () => {
    assert.deepEqual(parseAvatarFrame("indigo-pulse"), {
      color: "indigo",
      fx: ["pulse"],
    });
    assert.deepEqual(parseAvatarFrame("cobalt-grid"), {
      color: "cobalt",
      fx: [],
    });
    assert.deepEqual(parseAvatarFrame("16bit-gold"), {
      color: "gold",
      fx: [],
    });
    assert.deepEqual(parseAvatarFrame("apex-prism"), {
      color: "prism",
      fx: [],
    });
    assert.deepEqual(parseAvatarFrame(null), { color: null, fx: [] });
  });

  it("parses packed color + modifiers", () => {
    assert.deepEqual(parseAvatarFrame("indigo+pulse+crt"), {
      color: "indigo",
      fx: ["pulse", "crt"],
    });
    assert.deepEqual(parseAvatarFrame("crt"), {
      color: null,
      fx: ["crt"],
    });
  });
});

describe("unlocks", () => {
  it("keeps Sync 1 ringless", () => {
    assert.equal(avatarFrameUnlocked("default", 1), true);
    assert.equal(avatarColorUnlocked("indigo", 1), false);
    assert.equal(avatarFxUnlocked("pulse", 2), false);
    assert.equal(avatarFxUnlocked("pulse", 3), true);
    assert.equal(avatarFxUnlocked("crt", 4), false);
    assert.equal(avatarFxUnlocked("crt", 5), true);
    assert.equal(avatarFxUnlocked("sparkle", 9), false);
    assert.equal(avatarFxUnlocked("sparkle", 10), true);
  });

  it("unlocks prism via Apex Medal", () => {
    assert.equal(avatarColorUnlocked("prism", 1, { hasApexMedal: true }), true);
    assert.equal(avatarColorUnlocked("gold", 1, { hasApexMedal: true }), false);
  });
});

describe("normalizeAvatarFrame", () => {
  it("canonicalizes packed strings", () => {
    assert.equal(normalizeAvatarFrame(null), "default");
    assert.equal(normalizeAvatarFrame("indigo-pulse"), "indigo+pulse");
    assert.equal(normalizeAvatarFrame("cobalt-grid"), "cobalt");
  });
});

describe("resolvePersistedAvatarFrame", () => {
  it("strips locked pulse below Sync 3 and CRT below 5", () => {
    assert.equal(
      resolvePersistedAvatarFrame("indigo+pulse+crt", 2),
      "indigo",
    );
    assert.equal(
      resolvePersistedAvatarFrame("indigo+pulse+crt", 3),
      "indigo+pulse",
    );
    assert.equal(
      resolvePersistedAvatarFrame("indigo+pulse+crt", 5),
      "indigo+pulse+crt",
    );
  });

  it("drops pulse without a color", () => {
    assert.equal(resolvePersistedAvatarFrame("pulse+crt", 10), "crt");
  });

  it("does not auto-stack sparkle onto CRT", () => {
    assert.equal(resolvePersistedAvatarFrame("indigo+crt", 10), "indigo+crt");
    assert.equal(
      serializeAvatarFrame({ color: "indigo", fx: ["crt"] }),
      "indigo+crt",
    );
  });

  it("persists packed color + effect (not legacy-only ids)", () => {
    // Dogfood bug: Edit Profile chrome looked saved until remount when the
    // server only accepted legacy presets (indigo-pulse) and dropped indigo.
    assert.equal(resolvePersistedAvatarFrame("indigo", 2), "indigo");
    assert.equal(
      resolvePersistedAvatarFrame("indigo+pulse", 3),
      "indigo+pulse",
    );
    assert.equal(
      resolvePersistedAvatarFrame("cobalt+crt", 5),
      "cobalt+crt",
    );
    assert.equal(
      serializeAvatarFrame(parseAvatarFrame("indigo+pulse")),
      "indigo+pulse",
    );
  });
});

describe("avatarFrameUnlockShortLabel", () => {
  it("keeps compact Sync / Apex copy", () => {
    assert.equal(
      avatarFrameUnlockShortLabel({ unlockSyncLevel: 2 }),
      "Sync 2",
    );
    assert.equal(
      avatarFrameUnlockShortLabel({
        unlockSyncLevel: 10,
        unlockViaApexMedal: true,
      }),
      "Sync 10 · Apex",
    );
  });
});
