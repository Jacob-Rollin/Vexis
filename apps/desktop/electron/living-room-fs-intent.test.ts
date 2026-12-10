import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import {
  _resetLivingRoomFsUserIntentForTests,
  didUserLeaveLivingRoomFs,
  isUserWindowed,
  noteLivingRoomFsUserIntent,
  shouldEnsureLivingRoomFullscreen,
} from "./living-room-fs-intent.ts";

describe("living-room-fs-intent", () => {
  beforeEach(() => {
    _resetLivingRoomFsUserIntentForTests();
  });

  it("allows soft-ensure when living-room wants FS and window is windowed", () => {
    assert.equal(
      shouldEnsureLivingRoomFullscreen({
        wantLivingRoom: true,
        alreadyFullscreen: false,
      }),
      true,
    );
  });

  it("skips soft-ensure when already fullscreen", () => {
    assert.equal(
      shouldEnsureLivingRoomFullscreen({
        wantLivingRoom: true,
        alreadyFullscreen: true,
      }),
      false,
    );
  });

  it("skips soft-ensure after intentional F11 leave", () => {
    noteLivingRoomFsUserIntent(false);
    assert.equal(didUserLeaveLivingRoomFs(), true);
    assert.equal(isUserWindowed(), true);
    assert.equal(
      shouldEnsureLivingRoomFullscreen({
        wantLivingRoom: true,
        alreadyFullscreen: false,
      }),
      false,
    );
  });

  it("allows soft-ensure again after intentional F11 back to FS", () => {
    noteLivingRoomFsUserIntent(false);
    noteLivingRoomFsUserIntent(true);
    assert.equal(didUserLeaveLivingRoomFs(), false);
    assert.equal(
      shouldEnsureLivingRoomFullscreen({
        wantLivingRoom: true,
        alreadyFullscreen: false,
      }),
      true,
    );
  });

  it("never ensures when living-room preference is off", () => {
    assert.equal(
      shouldEnsureLivingRoomFullscreen({
        wantLivingRoom: false,
        alreadyFullscreen: false,
        userLeft: false,
      }),
      false,
    );
  });
});
