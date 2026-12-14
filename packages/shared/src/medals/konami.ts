/** Code Breaker (`sys_konami`) — keyboard + Standard Gamepad mapping. */

export const KONAMI_SEQUENCE = [
  "ArrowUp",
  "ArrowUp",
  "ArrowDown",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "ArrowLeft",
  "ArrowRight",
  "KeyB",
  "KeyA",
] as const;

export type KonamiToken = (typeof KONAMI_SEQUENCE)[number];

const TOKEN_SET = new Set<string>(KONAMI_SEQUENCE);

export function isKonamiToken(value: string): value is KonamiToken {
  return TOKEN_SET.has(value);
}

export type KonamiStep = { index: number; complete: boolean };

/**
 * Advance or reset. Wrong token resets; a wrong token that is the first
 * step (`ArrowUp`) restarts at 1 — same as the keyboard listener.
 */
export function stepKonami(
  index: number,
  token: KonamiToken,
): KonamiStep {
  const expected = KONAMI_SEQUENCE[index] ?? KONAMI_SEQUENCE[0];
  if (token === expected) {
    const next = index + 1;
    if (next >= KONAMI_SEQUENCE.length) {
      return { index: 0, complete: true };
    }
    return { index: next, complete: false };
  }
  return {
    index: token === KONAMI_SEQUENCE[0] ? 1 : 0,
    complete: false,
  };
}

/** Keyboard `e.code`. Non-sequence keys reset (same as MedalRuntime). */
export function stepKonamiKey(index: number, code: string): KonamiStep {
  if (!isKonamiToken(code)) return { index: 0, complete: false };
  return stepKonami(index, code);
}

/** Pad poll: idle/hold is a no-op; extra/chord is a reset. */
export function stepKonamiPadEvent(
  index: number,
  event: KonamiToken | "wrong" | null,
): KonamiStep {
  if (event == null) return { index, complete: false };
  if (event === "wrong") return { index: 0, complete: false };
  return stepKonami(index, event);
}

/** Same 0.55 deadzone as shell pad nav / Pad Pilot. */
export const KONAMI_STICK_DEADZONE = 0.55;

export type KonamiPadHeld = {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  a: boolean;
  b: boolean;
  extra: boolean;
};

export function sampleKonamiPad(pad: Gamepad): KonamiPadHeld {
  const buttons = pad.buttons;
  const axes = pad.axes;
  const stickX = axes[0] ?? 0;
  const stickY = axes[1] ?? 0;
  const dz = KONAMI_STICK_DEADZONE;
  const extraIdx = [2, 3, 4, 5, 6, 7, 8, 9, 16];
  let extra = false;
  for (const i of extraIdx) {
    if (buttons[i]?.pressed) {
      extra = true;
      break;
    }
  }
  return {
    up: Boolean(buttons[12]?.pressed) || stickY < -dz,
    down: Boolean(buttons[13]?.pressed) || stickY > dz,
    left: Boolean(buttons[14]?.pressed) || stickX < -dz,
    right: Boolean(buttons[15]?.pressed) || stickX > dz,
    a: Boolean(buttons[0]?.pressed),
    b: Boolean(buttons[1]?.pressed),
    extra,
  };
}

function rise(prev: boolean, next: boolean): boolean {
  return next && !prev;
}

/**
 * Rising-edge token for one poll. `null` = hold / idle (do not reset).
 * `wrong` = extra face/shoulder/start or two cheat buttons in the same frame.
 */
export function konamiPadEvent(
  prev: KonamiPadHeld,
  next: KonamiPadHeld,
): KonamiToken | "wrong" | null {
  const rose: KonamiToken[] = [];
  if (rise(prev.up, next.up)) rose.push("ArrowUp");
  if (rise(prev.down, next.down)) rose.push("ArrowDown");
  if (rise(prev.left, next.left)) rose.push("ArrowLeft");
  if (rise(prev.right, next.right)) rose.push("ArrowRight");
  if (rise(prev.b, next.b)) rose.push("KeyB");
  if (rise(prev.a, next.a)) rose.push("KeyA");
  const extraRose = rise(prev.extra, next.extra);
  if (extraRose || rose.length > 1) return "wrong";
  if (rose.length === 1) return rose[0]!;
  return null;
}

export const EMPTY_KONAMI_PAD: KonamiPadHeld = {
  up: false,
  down: false,
  left: false,
  right: false,
  a: false,
  b: false,
  extra: false,
};
