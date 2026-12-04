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
  it("DOGFOOD_MIN_VERSION tracks 0.2.49 floor (post-migration dogfood)", () => {
    assert.equal(DOGFOOD_MIN_VERSION, "0.2.49");
  });

  it("compareSemver orders patch releases", () => {
    assert.equal(compareSemver("0.2.48", "0.2.49"), -1);
    assert.equal(compareSemver("0.2.49", "0.2.49"), 0);
    assert.equal(compareSemver("0.2.50", "0.2.49"), 1);
  });

  it("isBelowDogfoodMin flags pre-0.2.49 installs", () => {
    assert.equal(isBelowDogfoodMin("0.2.47"), true);
    assert.equal(isBelowDogfoodMin("0.2.48"), true);
    assert.equal(isBelowDogfoodMin("0.2.49"), false);
  });

  it("shouldForceUpdate only when below floor and feed is newer", () => {
    assert.equal(
      shouldForceUpdate({
        currentVersion: "0.2.48",
        availableVersion: "0.2.49",
      }),
      true,
    );
    assert.equal(
      shouldForceUpdate({
        currentVersion: "0.2.49",
        availableVersion: "0.2.50",
      }),
      false,
    );
    assert.equal(
      shouldForceUpdate({
        currentVersion: "0.2.49",
        availableVersion: "0.2.49",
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
    assert.equal(
      isPortableBuild({ PORTABLE_EXECUTABLE_FILE: "C:\\Vexis\\Vexis.exe" }),
      true,
    );
  });
});
