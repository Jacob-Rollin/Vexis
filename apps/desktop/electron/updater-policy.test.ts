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
  it("DOGFOOD_MIN_VERSION tracks 0.2.50 floor (blank-auth boot fix)", () => {
    assert.equal(DOGFOOD_MIN_VERSION, "0.2.50");
  });

  it("compareSemver orders patch releases", () => {
    assert.equal(compareSemver("0.2.49", "0.2.50"), -1);
    assert.equal(compareSemver("0.2.50", "0.2.50"), 0);
    assert.equal(compareSemver("0.2.51", "0.2.50"), 1);
  });

  it("isBelowDogfoodMin flags pre-0.2.50 installs", () => {
    assert.equal(isBelowDogfoodMin("0.2.48"), true);
    assert.equal(isBelowDogfoodMin("0.2.49"), true);
    assert.equal(isBelowDogfoodMin("0.2.50"), false);
  });

  it("shouldForceUpdate only when below floor and feed is newer", () => {
    assert.equal(
      shouldForceUpdate({
        currentVersion: "0.2.49",
        availableVersion: "0.2.50",
      }),
      true,
    );
    assert.equal(
      shouldForceUpdate({
        currentVersion: "0.2.50",
        availableVersion: "0.2.51",
      }),
      false,
    );
    assert.equal(
      shouldForceUpdate({
        currentVersion: "0.2.50",
        availableVersion: "0.2.50",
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
