import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveGamepadSlot } from "./gamepadSlot.ts";

function fakePad(
  index: number,
  connected = true,
): Gamepad {
  return {
    index,
    connected,
    id: `pad-${index}`,
    mapping: "standard",
    axes: [],
    buttons: [],
    timestamp: 0,
  } as Gamepad;
}

describe("resolveGamepadSlot", () => {
  it("prefers the remembered index when that slot is live", () => {
    const pads = [null, fakePad(1), fakePad(2)];
    const resolved = resolveGamepadSlot(pads, 2);
    assert.equal(resolved.index, 2);
    assert.equal(resolved.pad?.index, 2);
  });

  it("clears a stale preferred index and adopts the first live pad", () => {
    const pads = [null, fakePad(1), null];
    const resolved = resolveGamepadSlot(pads, 0);
    assert.equal(resolved.index, 1);
    assert.equal(resolved.pad?.index, 1);
  });

  it("skips connected:false ghosts left after disconnect", () => {
    const pads = [fakePad(0, false), fakePad(1, true)];
    const resolved = resolveGamepadSlot(pads, 0);
    assert.equal(resolved.index, 1);
  });

  it("returns null when every slot is empty", () => {
    const resolved = resolveGamepadSlot([null, null, null], 1);
    assert.equal(resolved.pad, null);
    assert.equal(resolved.index, null);
  });
});
