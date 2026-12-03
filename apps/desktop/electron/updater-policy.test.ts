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
  it("DOGFOOD_MIN_VERSION tracks post-#194 floor (0.2.43)", () => {
    assert.equal(DOGFOOD_MIN_VERSION, "0.2.43");
  });

  it("compareSemver orders patch releases", () => {
    assert.equal(compareSemver("0.2.42", "0.2.43"), -1);
    assert.equal(compareSemver("0.2.43", "0.2.43"), 0);
    assert.equal(compareSemver("0.2.44", "0.2.43"), 1);
  });

  it("isBelowDogfoodMin flags pre-0.2.43 installs", () => {
    assert.equal(isBelowDogfoodMin("0.2.42"), true);
    assert.equal(isBelowDogfoodMin("0.2.43"), false);
    assert.equal(isBelowDogfoodMin("0.2.44"), false);
  });

  it("shouldForceUpdate only when below floor and feed is newer", () => {
    assert.equal(
      shouldForceUpdate({
        currentVersion: "0.2.42",
        availableVersion: "0.2.43",
      }),
      true,
    );
    assert.equal(
      shouldForceUpdate({
        currentVersion: "0.2.43",
        availableVersion: "0.2.44",
      }),
      false,
    );
    assert.equal(
      shouldForceUpdate({
        currentVersion: "0.2.43",
        availableVersion: "0.2.43",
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
