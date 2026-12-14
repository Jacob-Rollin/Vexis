import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  EMPTY_KONAMI_PAD,
  KONAMI_SEQUENCE,
  KONAMI_STICK_DEADZONE,
  konamiPadEvent,
  sampleKonamiPad,
  stepKonami,
  stepKonamiKey,
  stepKonamiPadEvent,
  type KonamiPadHeld,
  type KonamiToken,
} from "./konami.ts";

function play(tokens: KonamiToken[]) {
  let index = 0;
  let complete = false;
  for (const token of tokens) {
    const next = stepKonami(index, token);
    index = next.index;
    complete = next.complete;
  }
  return { index, complete };
}

describe("stepKonami", () => {
  it("completes the full sequence", () => {
    const result = play([...KONAMI_SEQUENCE]);
    assert.equal(result.complete, true);
    assert.equal(result.index, 0);
  });

  it("resets on a wrong button", () => {
    const afterTwoUp = play(["ArrowUp", "ArrowUp"]);
    assert.equal(afterTwoUp.index, 2);
    const wrong = stepKonami(afterTwoUp.index, "KeyA");
    assert.equal(wrong.complete, false);
    assert.equal(wrong.index, 0);
  });

  it("restarts at 1 when the wrong token is ArrowUp", () => {
    const mid = play(["ArrowUp", "ArrowUp", "ArrowDown"]);
    const next = stepKonami(mid.index, "ArrowUp");
    assert.equal(next.index, 1);
    assert.equal(next.complete, false);
  });
});

describe("konamiPadEvent", () => {
  it("emits one rising-edge token and ignores holds", () => {
    const idle = EMPTY_KONAMI_PAD;
    const heldUp: KonamiPadHeld = { ...idle, up: true };
    assert.equal(konamiPadEvent(idle, heldUp), "ArrowUp");
    assert.equal(konamiPadEvent(heldUp, heldUp), null);
  });

  it("maps B then A as KeyB / KeyA", () => {
    const idle = EMPTY_KONAMI_PAD;
    assert.equal(konamiPadEvent(idle, { ...idle, b: true }), "KeyB");
    assert.equal(konamiPadEvent(idle, { ...idle, a: true }), "KeyA");
  });

  it("treats extra buttons and double-taps as wrong (reset), not Pad Pilot", () => {
    const idle = EMPTY_KONAMI_PAD;
    assert.equal(konamiPadEvent(idle, { ...idle, extra: true }), "wrong");
    assert.equal(
      konamiPadEvent(idle, { ...idle, up: true, right: true }),
      "wrong",
    );
  });
});

describe("stepKonamiKey", () => {
  it("resets on a non-sequence key", () => {
    const mid = play(["ArrowUp", "ArrowUp"]);
    const next = stepKonamiKey(mid.index, "KeyQ");
    assert.equal(next.index, 0);
    assert.equal(next.complete, false);
  });
});

describe("stepKonamiPadEvent", () => {
  it("completes D-pad then B then A; idle holds do not reset", () => {
    let index = 0;
    let complete = false;
    const press = (token: KonamiToken) => {
      const held: KonamiPadHeld = { ...EMPTY_KONAMI_PAD };
      if (token === "ArrowUp") held.up = true;
      if (token === "ArrowDown") held.down = true;
      if (token === "ArrowLeft") held.left = true;
      if (token === "ArrowRight") held.right = true;
      if (token === "KeyB") held.b = true;
      if (token === "KeyA") held.a = true;
      const rise = konamiPadEvent(EMPTY_KONAMI_PAD, held);
      const stepped = stepKonamiPadEvent(index, rise);
      index = stepped.index;
      complete = stepped.complete;
      const hold = stepKonamiPadEvent(
        index,
        konamiPadEvent(held, held),
      );
      assert.equal(hold.index, index);
      assert.equal(hold.complete, false);
    };
    for (const token of KONAMI_SEQUENCE) press(token);
    assert.equal(complete, true);
    assert.equal(index, 0);
  });

  it("resets on wrong extra button without touching Pad Pilot medals", () => {
    const mid = play(["ArrowUp", "ArrowUp"]);
    const next = stepKonamiPadEvent(mid.index, "wrong");
    assert.equal(next.index, 0);
    assert.equal(next.complete, false);
  });
});

function fakePad(opts: {
  pressed?: number[];
  axes?: number[];
}): Gamepad {
  const buttons = Array.from({ length: 17 }, (_, i) => {
    const on = opts.pressed?.includes(i) ?? false;
    return { pressed: on, touched: on, value: on ? 1 : 0 };
  });
  return {
    buttons,
    axes: opts.axes ?? [0, 0],
  } as Gamepad;
}

describe("sampleKonamiPad", () => {
  it("maps Standard Gamepad D-pad 12–15, B=1, A=0", () => {
    assert.equal(sampleKonamiPad(fakePad({ pressed: [12] })).up, true);
    assert.equal(sampleKonamiPad(fakePad({ pressed: [13] })).down, true);
    assert.equal(sampleKonamiPad(fakePad({ pressed: [14] })).left, true);
    assert.equal(sampleKonamiPad(fakePad({ pressed: [15] })).right, true);
    assert.equal(sampleKonamiPad(fakePad({ pressed: [1] })).b, true);
    assert.equal(sampleKonamiPad(fakePad({ pressed: [0] })).a, true);
  });

  it("uses the same 0.55 stick deadzone as Pad Pilot", () => {
    const shy = KONAMI_STICK_DEADZONE;
    assert.equal(sampleKonamiPad(fakePad({ axes: [0, -(shy - 0.01)] })).up, false);
    assert.equal(sampleKonamiPad(fakePad({ axes: [0, -(shy + 0.01)] })).up, true);
    assert.equal(sampleKonamiPad(fakePad({ axes: [shy + 0.01, 0] })).right, true);
  });
});
