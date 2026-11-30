/**
 * Console-style UI navigation SFX (Xbox / PlayStation shell cues).
 * Short Web Audio synth blips — no asset files required.
 *
 * Mute is shared with boot Sound A via desktop `muteBootSound`
 * (Display → Mute UI sounds).
 */

export type UiSfxKind =
  | "moveUp"
  | "moveDown"
  | "moveLeft"
  | "moveRight"
  | "confirm"
  | "back"
  | "guideOpen"
  | "guideClose"
  | "modalOpen"
  | "modalClose";

const MOVE_KINDS = new Set<UiSfxKind>([
  "moveUp",
  "moveDown",
  "moveLeft",
  "moveRight",
]);

/** Min gap between focus-move cues so hold-to-repeat never chatters. */
const MOVE_DEBOUNCE_MS = 95;

let muted = false;
/** When true, skip move ticks under prefers-reduced-motion (confirm/back/guide still play). */
let respectReducedMotion = true;

let sharedCtx: AudioContext | null = null;
let sharedMaster: GainNode | null = null;
let lastMoveAt = 0;

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AC =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AC) return null;
  if (!sharedCtx) {
    sharedCtx = new AC();
    sharedMaster = sharedCtx.createGain();
    sharedMaster.gain.value = 0.42;
    sharedMaster.connect(sharedCtx.destination);
  }
  return sharedCtx;
}

function resumeCtx(ctx: AudioContext): void {
  if (ctx.state === "suspended") {
    void ctx.resume().catch(() => {
      /* autoplay policy */
    });
  }
}

function tone(
  ctx: AudioContext,
  master: GainNode,
  freq: number,
  t0: number,
  dur: number,
  type: OscillatorType,
  gain: number,
): void {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g);
  g.connect(master);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

function playPatch(kind: UiSfxKind, ctx: AudioContext, master: GainNode): void {
  const t = ctx.currentTime + 0.002;

  switch (kind) {
    case "moveUp":
      tone(ctx, master, 620, t, 0.045, "triangle", 0.07);
      tone(ctx, master, 930, t + 0.012, 0.03, "sine", 0.035);
      break;
    case "moveDown":
      tone(ctx, master, 480, t, 0.05, "triangle", 0.07);
      tone(ctx, master, 320, t + 0.014, 0.032, "sine", 0.03);
      break;
    case "moveLeft":
      tone(ctx, master, 520, t, 0.042, "sine", 0.065);
      tone(ctx, master, 390, t + 0.01, 0.028, "triangle", 0.03);
      break;
    case "moveRight":
      tone(ctx, master, 560, t, 0.042, "sine", 0.065);
      tone(ctx, master, 740, t + 0.01, 0.028, "triangle", 0.03);
      break;
    case "confirm":
      // Soft A / Cross — short ascending pair
      tone(ctx, master, 660, t, 0.07, "triangle", 0.1);
      tone(ctx, master, 990, t + 0.04, 0.09, "sine", 0.08);
      break;
    case "back":
      // Soft B / Circle — descending
      tone(ctx, master, 520, t, 0.06, "triangle", 0.08);
      tone(ctx, master, 340, t + 0.035, 0.08, "sine", 0.06);
      break;
    case "guideOpen":
      tone(ctx, master, 280, t, 0.12, "sine", 0.06);
      tone(ctx, master, 560, t + 0.04, 0.1, "triangle", 0.08);
      tone(ctx, master, 840, t + 0.08, 0.12, "sine", 0.05);
      break;
    case "guideClose":
      tone(ctx, master, 840, t, 0.08, "sine", 0.05);
      tone(ctx, master, 560, t + 0.04, 0.09, "triangle", 0.07);
      tone(ctx, master, 280, t + 0.08, 0.11, "sine", 0.05);
      break;
    case "modalOpen":
      tone(ctx, master, 440, t, 0.08, "triangle", 0.07);
      tone(ctx, master, 660, t + 0.05, 0.1, "sine", 0.06);
      break;
    case "modalClose":
      tone(ctx, master, 660, t, 0.07, "sine", 0.055);
      tone(ctx, master, 400, t + 0.045, 0.09, "triangle", 0.05);
      break;
    default:
      break;
  }
}

/** Mute boot + navigation UI sounds (Display setting). */
export function setUiSfxMuted(value: boolean): void {
  muted = Boolean(value);
}

export function getUiSfxMuted(): boolean {
  return muted;
}

/**
 * When enabled (default), focus-move ticks are skipped if the user prefers
 * reduced motion. Confirm / back / Guide / modal cues still play unless muted.
 */
export function setUiSfxRespectReducedMotion(value: boolean): void {
  respectReducedMotion = Boolean(value);
}

/** Play a short console UI cue. Safe to call from rAF / React handlers. */
export function playUiSfx(kind: UiSfxKind): void {
  if (muted) return;
  if (typeof window === "undefined") return;

  if (MOVE_KINDS.has(kind)) {
    if (respectReducedMotion && prefersReducedMotion()) return;
    const now = performance.now();
    if (now - lastMoveAt < MOVE_DEBOUNCE_MS) return;
    lastMoveAt = now;
  }

  const ctx = getCtx();
  if (!ctx || !sharedMaster) return;
  resumeCtx(ctx);
  try {
    playPatch(kind, ctx, sharedMaster);
  } catch {
    /* ignore audio glitches */
  }
}

/** Map gamepad directional actions to move SFX. */
export function playUiSfxForMove(
  direction: "up" | "down" | "left" | "right",
): void {
  const map = {
    up: "moveUp",
    down: "moveDown",
    left: "moveLeft",
    right: "moveRight",
  } as const;
  playUiSfx(map[direction]);
}
