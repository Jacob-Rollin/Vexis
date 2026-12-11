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
  it("DOGFOOD_MIN_VERSION tracks 0.2.87 floor (#315 Friends medal + Guide zero-Z + Controllers)", () => {
    assert.equal(DOGFOOD_MIN_VERSION, "0.2.87");
  });

  it("compareSemver orders patch releases", () => {
    assert.equal(compareSemver("0.2.59", "0.2.60"), -1);
    assert.equal(compareSemver("0.2.60", "0.2.60"), 0);
    assert.equal(compareSemver("0.2.79", "0.2.78"), 1);
  });

  it("isBelowDogfoodMin flags pre-0.2.87 installs", () => {
    assert.equal(isBelowDogfoodMin("0.2.69"), true);
    assert.equal(isBelowDogfoodMin("0.2.86"), true);
    assert.equal(isBelowDogfoodMin("0.2.87"), false);
  });

  it("shouldForceUpdate only when below floor and feed is newer", () => {
    assert.equal(
      shouldForceUpdate({
        currentVersion: "0.2.86",
        availableVersion: "0.2.87",
      }),
      true,
    );
    assert.equal(
      shouldForceUpdate({
        currentVersion: "0.2.87",
        availableVersion: "0.2.87",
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
