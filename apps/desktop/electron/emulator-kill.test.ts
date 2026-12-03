import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isPidAlive,
  RETROARCH_KILL_IMAGES,
  waitUntilPidDead,
} from "./emulator-kill.ts";

describe("emulator hard-kill helpers", () => {
  it("reports the current process as alive", () => {
    assert.equal(isPidAlive(process.pid), true);
  });

  it("reports bogus PIDs as dead", () => {
    assert.equal(isPidAlive(-1), false);
    assert.equal(isPidAlive(0), false);
    assert.equal(isPidAlive(Number.NaN), false);
  });

  it("waitUntilPidDead resolves true for a dead pid", async () => {
    assert.equal(await waitUntilPidDead(-1, 200), true);
  });

  it("lists retroarch.exe for unconditional /IM kill", () => {
    assert.ok(RETROARCH_KILL_IMAGES.includes("retroarch.exe"));
  });
});
