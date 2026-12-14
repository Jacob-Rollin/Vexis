import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CARTRIDGE_BLOW_WINDOW_MS,
  EMPTY_CARTRIDGE_BLOW,
  EMPTY_WINDOW_SHOPPER,
  WINDOW_SHOPPER_FILTER_IDS,
  deserializeWindowShopper,
  isMemoryCardFull,
  serializeWindowShopper,
  stepCartridgeBlowExit,
  stepCartridgeBlowLaunch,
  stepWindowShopperFilter,
  stepWindowShopperPreview,
} from "./easterEggMedals.ts";

describe("cartridge blow", () => {
  it("awards after 3 same-game relaunches within 2 minutes", () => {
    const t0 = 1_000_000;
    let state = EMPTY_CARTRIDGE_BLOW;
    let r = stepCartridgeBlowLaunch(state, "game-a", t0);
    state = r.state;
    assert.equal(r.complete, false);
    // Open #1 starts streak; complete only after open #4 (3 relaunches).
    let opens = 1;

    for (let i = 1; i <= 3; i++) {
      r = stepCartridgeBlowExit(state, t0 + i * 10_000);
      state = r.state;
      r = stepCartridgeBlowLaunch(state, "game-a", t0 + i * 10_000 + 1);
      state = r.state;
      opens += 1;
      assert.equal(r.complete, i >= 3, `relaunch ${i}`);
    }
    assert.equal(opens, 4);
    assert.equal(state.relaunchCount, 3);
  });

  it("resets when the game changes", () => {
    const t0 = 2_000_000;
    let state = EMPTY_CARTRIDGE_BLOW;
    state = stepCartridgeBlowLaunch(state, "a", t0).state;
    state = stepCartridgeBlowExit(state, t0 + 1_000).state;
    state = stepCartridgeBlowLaunch(state, "a", t0 + 2_000).state;
    state = stepCartridgeBlowExit(state, t0 + 3_000).state;
    const switched = stepCartridgeBlowLaunch(state, "b", t0 + 4_000);
    assert.equal(switched.state.relaunchCount, 0);
    assert.equal(switched.state.gameId, "b");
    assert.equal(switched.complete, false);
  });

  it("resets when the 2-minute window expires", () => {
    const t0 = 3_000_000;
    let state = EMPTY_CARTRIDGE_BLOW;
    state = stepCartridgeBlowLaunch(state, "a", t0).state;
    state = stepCartridgeBlowExit(state, t0 + 1_000).state;
    state = stepCartridgeBlowLaunch(state, "a", t0 + 2_000).state;
    state = stepCartridgeBlowExit(state, t0 + 3_000).state;
    const late = stepCartridgeBlowLaunch(
      state,
      "a",
      t0 + CARTRIDGE_BLOW_WINDOW_MS + 1,
    );
    assert.equal(late.state.relaunchCount, 0);
    assert.equal(late.complete, false);
  });
});

describe("memory card full", () => {
  it("requires slots 0–2 all filled", () => {
    assert.equal(
      isMemoryCardFull([
        { slot: 0, exists: true },
        { slot: 1, exists: true },
        { slot: 2, exists: false },
      ]),
      false,
    );
    assert.equal(
      isMemoryCardFull([
        { slot: 0, exists: true },
        { slot: 1, exists: true },
        { slot: 2, exists: true },
      ]),
      true,
    );
  });
});

describe("window shopper", () => {
  it("needs every filter tab plus 3 previews", () => {
    let state = EMPTY_WINDOW_SHOPPER;
    for (const id of WINDOW_SHOPPER_FILTER_IDS) {
      const step = stepWindowShopperFilter(state, id);
      state = step.state;
      assert.equal(step.complete, false);
    }
    state = stepWindowShopperPreview(state, "e1").state;
    state = stepWindowShopperPreview(state, "e2").state;
    const done = stepWindowShopperPreview(state, "e3");
    assert.equal(done.complete, true);
  });

  it("round-trips sessionStorage JSON", () => {
    let state = EMPTY_WINDOW_SHOPPER;
    state = stepWindowShopperFilter(state, "nes").state;
    state = stepWindowShopperPreview(state, "abc").state;
    const json = serializeWindowShopper(state);
    const back = deserializeWindowShopper(json);
    assert.equal(back.filters.has("nes"), true);
    assert.equal(back.previews.has("abc"), true);
  });
});
