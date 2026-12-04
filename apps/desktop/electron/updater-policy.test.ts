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
  it("DOGFOOD_MIN_VERSION tracks 0.2.62 floor (CF ra-progress + pad/library polish cut)", () => {
    assert.equal(DOGFOOD_MIN_VERSION, "0.2.62");
  });

  it("compareSemver orders patch releases", () => {
    assert.equal(compareSemver("0.2.59", "0.2.60"), -1);
    assert.equal(compareSemver("0.2.60", "0.2.60"), 0);
    assert.equal(compareSemver("0.2.62", "0.2.61"), 1);
  });

  it("isBelowDogfoodMin flags pre-0.2.62 installs", () => {
    assert.equal(isBelowDogfoodMin("0.2.60"), true);
    assert.equal(isBelowDogfoodMin("0.2.61"), true);
    assert.equal(isBelowDogfoodMin("0.2.62"), false);
  });

  it("shouldForceUpdate only when below floor and feed is newer", () => {
    assert.equal(
      shouldForceUpdate({
        currentVersion: "0.2.61",
        availableVersion: "0.2.62",
      }),
      true,
    );
    assert.equal(
      shouldForceUpdate({
        currentVersion: "0.2.62",
        availableVersion: "0.2.63",
      }),
      false,
    );
    assert.equal(
      shouldForceUpdate({
        currentVersion: "0.2.62",
        availableVersion: "0.2.62",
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
