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
  it("DOGFOOD_MIN_VERSION tracks 0.2.60 floor (Convex usage + setup finish cut)", () => {
    assert.equal(DOGFOOD_MIN_VERSION, "0.2.60");
  });

  it("compareSemver orders patch releases", () => {
    assert.equal(compareSemver("0.2.58", "0.2.59"), -1);
    assert.equal(compareSemver("0.2.59", "0.2.59"), 0);
    assert.equal(compareSemver("0.2.60", "0.2.59"), 1);
  });

  it("isBelowDogfoodMin flags pre-0.2.60 installs", () => {
    assert.equal(isBelowDogfoodMin("0.2.58"), true);
    assert.equal(isBelowDogfoodMin("0.2.59"), true);
    assert.equal(isBelowDogfoodMin("0.2.60"), false);
  });

  it("shouldForceUpdate only when below floor and feed is newer", () => {
    assert.equal(
      shouldForceUpdate({
        currentVersion: "0.2.59",
        availableVersion: "0.2.60",
      }),
      true,
    );
    assert.equal(
      shouldForceUpdate({
        currentVersion: "0.2.60",
        availableVersion: "0.2.61",
      }),
      false,
    );
    assert.equal(
      shouldForceUpdate({
        currentVersion: "0.2.60",
        availableVersion: "0.2.60",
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
