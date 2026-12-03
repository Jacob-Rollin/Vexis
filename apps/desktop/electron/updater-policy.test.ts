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
  it("DOGFOOD_MIN_VERSION tracks 0.2.46 floor (#207 dogfood polish)", () => {
    assert.equal(DOGFOOD_MIN_VERSION, "0.2.46");
  });

  it("compareSemver orders patch releases", () => {
    assert.equal(compareSemver("0.2.45", "0.2.46"), -1);
    assert.equal(compareSemver("0.2.46", "0.2.46"), 0);
    assert.equal(compareSemver("0.2.47", "0.2.46"), 1);
  });

  it("isBelowDogfoodMin flags pre-0.2.46 installs", () => {
    assert.equal(isBelowDogfoodMin("0.2.45"), true);
    assert.equal(isBelowDogfoodMin("0.2.46"), false);
    assert.equal(isBelowDogfoodMin("0.2.47"), false);
  });

  it("shouldForceUpdate only when below floor and feed is newer", () => {
    assert.equal(
      shouldForceUpdate({
        currentVersion: "0.2.45",
        availableVersion: "0.2.46",
      }),
      true,
    );
    assert.equal(
      shouldForceUpdate({
        currentVersion: "0.2.46",
        availableVersion: "0.2.47",
      }),
      false,
    );
    assert.equal(
      shouldForceUpdate({
        currentVersion: "0.2.46",
        availableVersion: "0.2.46",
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
