import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DOGFOOD_MIN_VERSION,
  compareSemver,
  isBelowDogfoodMin,
  isPortableBuild,
  shouldForceUpdate,
} from "./updater-policy.ts";

describe("updater dogfood policy", () => {
  it("DOGFOOD_MIN_VERSION tracks 0.2.73 floor (#276 Attract + toast + local playtime)", () => {
    assert.equal(DOGFOOD_MIN_VERSION, "0.2.73");
  });

  it("compareSemver orders patch releases", () => {
    assert.equal(compareSemver("0.2.59", "0.2.60"), -1);
    assert.equal(compareSemver("0.2.60", "0.2.60"), 0);
    assert.equal(compareSemver("0.2.73", "0.2.72"), 1);
  });

  it("isBelowDogfoodMin flags pre-0.2.73 installs", () => {
    assert.equal(isBelowDogfoodMin("0.2.69"), true);
    assert.equal(isBelowDogfoodMin("0.2.72"), true);
    assert.equal(isBelowDogfoodMin("0.2.73"), false);
  });

  it("shouldForceUpdate only when below floor and feed is newer", () => {
    assert.equal(
      shouldForceUpdate({
        currentVersion: "0.2.72",
        availableVersion: "0.2.73",
      }),
      true,
    );
    assert.equal(
      shouldForceUpdate({
        currentVersion: "0.2.73",
        availableVersion: "0.2.73",
      }),
      false,
    );
  });

  it("isPortableBuild reads electron-builder portable env", () => {
    assert.equal(isPortableBuild({}), false);
    assert.equal(
      isPortableBuild({ PORTABLE_EXECUTABLE_DIR: "C:\\VexisPortable" }),
      true,
    );
  });
});
