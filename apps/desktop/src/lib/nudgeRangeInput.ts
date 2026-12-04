/**
 * Pad Left/Right nudges for controlled `<input type="range">`.
 * Uses the prototype value setter + input/change events so React controlled
 * fields update (plain `el.value = …` leaves state stuck — same as OSK).
 */

export type NudgeRangeDirection = "left" | "right";

export type NudgeRangeResult =
  | { ok: true; previous: number; next: number }
  | { ok: false; reason: "missing" | "disabled" | "at-min" | "at-max" };

function isRangeInput(el: Element): el is HTMLInputElement {
  // Duck-type first so Node unit tests without a DOM global still work;
  // instanceof covers real browser / Electron inputs.
  const maybe = el as HTMLInputElement;
  if (maybe && maybe.type === "range" && typeof maybe.value === "string") {
    return true;
  }
  return (
    typeof HTMLInputElement !== "undefined" &&
    el instanceof HTMLInputElement &&
    el.type === "range"
  );
}

/** Prefer a range input itself; otherwise the first range descendant. */
export function resolveRangeInput(
  el: Element | null | undefined,
): HTMLInputElement | null {
  if (!el) return null;
  if (isRangeInput(el)) return el;
  return el.querySelector?.('input[type="range"]') ?? null;
}

/**
 * Next value after one pad step. Default step is max(attrStep, 5) so volume
 * at step=1 still moves in snappy 5% ticks.
 */
export function computeRangeNudge(
  current: number,
  min: number,
  max: number,
  attrStep: number,
  direction: NudgeRangeDirection,
  stepOverride?: number,
): { next: number; stepped: boolean } {
  const lo = Number.isFinite(min) ? min : 0;
  const hi = Number.isFinite(max) ? max : 100;
  const baseStep = Number.isFinite(attrStep) && attrStep > 0 ? attrStep : 1;
  const step =
    stepOverride && stepOverride > 0
      ? stepOverride
      : Math.max(baseStep, 5);
  const cur = Number.isFinite(current) ? current : lo;
  const next =
    direction === "right"
      ? Math.min(hi, cur + step)
      : Math.max(lo, cur - step);
  return { next, stepped: next !== cur };
}

/**
 * Write a range value the way React expects for controlled inputs.
 * Mirrors OnScreenKeyboard `setNativeValue` (prototype setter + events).
 */
export function setRangeInputValue(el: HTMLInputElement, value: number): void {
  const next = String(value);
  const protoSetter =
    typeof HTMLInputElement !== "undefined"
      ? Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")
          ?.set
      : undefined;
  if (protoSetter) {
    protoSetter.call(el, next);
  } else {
    el.value = next;
  }
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

/**
 * Nudge a focused range control one pad step.
 * Accepts the focused node or a wrapper that contains the range.
 */
export function nudgeRangeInput(
  el: Element | null | undefined,
  direction: NudgeRangeDirection,
  opts?: { step?: number },
): NudgeRangeResult {
  const input = resolveRangeInput(el);
  if (!input) return { ok: false, reason: "missing" };
  if (input.disabled) return { ok: false, reason: "disabled" };

  const { next, stepped } = computeRangeNudge(
    Number(input.value),
    Number(input.min),
    Number(input.max),
    Number(input.step),
    direction,
    opts?.step,
  );

  if (!stepped) {
    return {
      ok: false,
      reason: direction === "right" ? "at-max" : "at-min",
    };
  }

  const previous = Number(input.value);
  setRangeInputValue(input, next);
  return {
    ok: true,
    previous: Number.isFinite(previous) ? previous : next,
    next,
  };
}
