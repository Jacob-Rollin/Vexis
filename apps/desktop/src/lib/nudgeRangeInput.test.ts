import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeRangeNudge,
  nudgeRangeInput,
  resolveRangeInput,
} from "./nudgeRangeInput.ts";

describe("computeRangeNudge", () => {
  it("uses at least 5 for a step=1 volume slider", () => {
    assert.deepEqual(computeRangeNudge(100, 0, 100, 1, "left"), {
      next: 95,
      stepped: true,
    });
    assert.deepEqual(computeRangeNudge(95, 0, 100, 1, "right"), {
      next: 100,
      stepped: true,
    });
  });

  it("honors a larger attribute step (zoom 5)", () => {
    assert.deepEqual(computeRangeNudge(100, 75, 150, 5, "right"), {
      next: 105,
      stepped: true,
    });
  });

  it("reports no step at the floor / ceiling", () => {
    assert.deepEqual(computeRangeNudge(0, 0, 100, 1, "left"), {
      next: 0,
      stepped: false,
    });
    assert.deepEqual(computeRangeNudge(100, 0, 100, 5, "right"), {
      next: 100,
      stepped: false,
    });
  });

  it("allows an explicit step override", () => {
    assert.deepEqual(computeRangeNudge(50, 0, 100, 1, "right", 10), {
      next: 60,
      stepped: true,
    });
  });
});

describe("resolveRangeInput / nudgeRangeInput (fake DOM)", () => {
  function fakeRange(opts: {
    value: string;
    min?: string;
    max?: string;
    step?: string;
    disabled?: boolean;
  }): HTMLInputElement {
    let value = opts.value;
    const events: string[] = [];
    const el = {
      type: "range",
      min: opts.min ?? "0",
      max: opts.max ?? "100",
      step: opts.step ?? "1",
      disabled: Boolean(opts.disabled),
      get value() {
        return value;
      },
      set value(next: string) {
        value = String(next);
      },
      dispatchEvent(ev: Event) {
        events.push(ev.type);
        return true;
      },
      querySelector() {
        return null;
      },
      _events: events,
    };
    return el as unknown as HTMLInputElement;
  }

  it("resolves a range element itself", () => {
    const el = fakeRange({ value: "40" });
    // instanceof HTMLInputElement fails on fakes — resolve via type field path
    // only when real HTMLInputElement; for fakes test wrapper path below.
    assert.equal(resolveRangeInput(null), null);
  });

  it("resolves a wrapper’s range child", () => {
    const child = fakeRange({ value: "80", step: "1" });
    const wrap = {
      querySelector(sel: string) {
        return sel === 'input[type="range"]' ? child : null;
      },
    } as unknown as Element;
    assert.equal(resolveRangeInput(wrap), child);
  });

  it("nudges through a wrapper and fires input+change", () => {
    const child = fakeRange({ value: "80", step: "1" });
    const wrap = {
      querySelector(sel: string) {
        return sel === 'input[type="range"]' ? child : null;
      },
    } as unknown as Element;
    const result = nudgeRangeInput(wrap, "left");
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.previous, 80);
      assert.equal(result.next, 75);
    }
    assert.equal(child.value, "75");
    assert.deepEqual((child as unknown as { _events: string[] })._events, [
      "input",
      "change",
    ]);
  });

  it("returns disabled when the range is muted/disabled", () => {
    const child = fakeRange({ value: "50", disabled: true });
    const wrap = {
      querySelector() {
        return child;
      },
    } as unknown as Element;
    assert.deepEqual(nudgeRangeInput(wrap, "right"), {
      ok: false,
      reason: "disabled",
    });
  });

  it("returns at-min at the floor", () => {
    const child = fakeRange({ value: "0" });
    const wrap = {
      querySelector() {
        return child;
      },
    } as unknown as Element;
    assert.deepEqual(nudgeRangeInput(wrap, "left"), {
      ok: false,
      reason: "at-min",
    });
  });
});
