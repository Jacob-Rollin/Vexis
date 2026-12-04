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
  it("DOGFOOD_MIN_VERSION tracks 0.2.52 floor (Convex CSP Failed to fetch fix)", () => {
    assert.equal(DOGFOOD_MIN_VERSION, "0.2.52");
  });

  it("compareSemver orders patch releases", () => {
    assert.equal(compareSemver("0.2.51", "0.2.52"), -1);
    assert.equal(compareSemver("0.2.52", "0.2.52"), 0);
    assert.equal(compareSemver("0.2.53", "0.2.52"), 1);
  });

  it("isBelowDogfoodMin flags pre-0.2.52 installs", () => {
    assert.equal(isBelowDogfoodMin("0.2.50"), true);
    assert.equal(isBelowDogfoodMin("0.2.51"), true);
    assert.equal(isBelowDogfoodMin("0.2.52"), false);
  });

  it("shouldForceUpdate only when below floor and feed is newer", () => {
    assert.equal(
      shouldForceUpdate({
        currentVersion: "0.2.51",
        availableVersion: "0.2.52",
      }),
      true,
    );
    assert.equal(
      shouldForceUpdate({
        currentVersion: "0.2.52",
        availableVersion: "0.2.53",
      }),
      false,
    );
    assert.equal(
      shouldForceUpdate({
        currentVersion: "0.2.52",
        availableVersion: "0.2.52",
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
