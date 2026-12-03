/**
 * Console-style UI navigation SFX (Xbox / PlayStation shell cues).
 * Short Web Audio synth blips — no asset files required.
 *
 * Mute is shared with boot Sound A via desktop `muteBootSound`
 * (Display → Mute UI sounds). Volume is shared via `uiVolume` (Guide + Display).
 * Pack swap: Indigo (default) / 16-Bit Chiptune / Off — see `sfxPacks`.
 */

import {
  DEFAULT_UI_SFX_PACK,
  type UiSfxPackId,
  normalizeUiSfxPack,
} from "./sfxPacks";

export type UiSfxKind =
  | "moveUp"
  | "moveDown"
  | "moveLeft"
  | "moveRight"
  | "tabLeft"
  | "tabRight"
  | "confirm"
  | "back"
  | "launch"
  | "medalUnlock"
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

const TAB_KINDS = new Set<UiSfxKind>(["tabLeft", "tabRight"]);

/** Min gap between focus-move cues so hold-to-repeat never chatters. */
const MOVE_DEBOUNCE_MS = 95;
/** Min gap between LB/RB tab cues. */
const TAB_DEBOUNCE_MS = 140;

let muted = false;
/** 0–1 master level for UI SFX + ambient pad (applied under mute). */
let volume = 1;
/** When true, skip move ticks under prefers-reduced-motion (confirm/back/guide still play). */
let respectReducedMotion = true;
/** Active SFX pack — `off` silences playUiSfx without flipping mute checkbox. */
let sfxPack: UiSfxPackId = DEFAULT_UI_SFX_PACK;

type PackListener = (pack: UiSfxPackId) => void;
const packListeners = new Set<PackListener>();

let sharedCtx: AudioContext | null = null;
let sharedMaster: GainNode | null = null;
let lastMoveAt = 0;
let lastTabAt = 0;

type MuteListener = (muted: boolean) => void;
type VolumeListener = (volume: number) => void;
const muteListeners = new Set<MuteListener>();
const volumeListeners = new Set<VolumeListener>();

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

function applyMasterGain(): void {
  if (!sharedMaster || !sharedCtx) return;
  const target = muted ? 0.0001 : Math.max(0.0001, 0.42 * volume);
  const t = sharedCtx.currentTime;
  sharedMaster.gain.cancelScheduledValues(t);
  sharedMaster.gain.setTargetAtTime(target, t, 0.02);
}

/**
 * Shared Web Audio graph for UI SFX + ambient pad.
 * Safe to call from the renderer; returns null outside the browser.
 */
export function getUiAudioGraph(): {
  ctx: AudioContext;
  master: GainNode;
} | null {
  const ctx = getCtx();
  if (!ctx || !sharedMaster) return null;
  return { ctx, master: sharedMaster };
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
    sharedMaster.gain.value = muted ? 0.0001 : 0.42 * volume;
    sharedMaster.connect(sharedCtx.destination);
  }
  return sharedCtx;
}

export function resumeUiAudio(): void {
  void resumeUiAudioAsync();
}

/** Awaitable resume — call before scheduling short one-shot cues. */
export async function resumeUiAudioAsync(): Promise<AudioContext | null> {
  const ctx = getCtx();
  if (!ctx) return null;
  if (ctx.state === "suspended") {
    try {
      await ctx.resume();
    } catch {
      /* autoplay policy */
    }
  }
  return ctx;
}

let unlockInstalled = false;

/**
 * Belts-and-suspenders unlock for environments that still suspend AudioContext
 * until a real user gesture (gamepad alone does not count). Idempotent.
 */
export function installUiAudioUnlock(): void {
  if (typeof window === "undefined" || unlockInstalled) return;
  unlockInstalled = true;
  const unlock = () => {
    void resumeUiAudioAsync();
  };
  window.addEventListener("pointerdown", unlock, { passive: true });
  window.addEventListener("keydown", unlock, { passive: true });
  window.addEventListener("touchstart", unlock, { passive: true });
  // Best-effort immediate resume (Electron autoplayPolicy / already-gestured).
  unlock();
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

/** Soft noise burst for shoulder / tab switches (distinct from D-pad ticks). */
function noiseBurst(
  ctx: AudioContext,
  master: GainNode,
  t0: number,
  dur: number,
  gain: number,
  bandHz: number,
): void {
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(bandHz, t0);
  filter.Q.value = 2.4;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter);
  filter.connect(g);
  g.connect(master);
  src.start(t0);
  src.stop(t0 + dur + 0.02);
}

function playPatchIndigo(
  kind: UiSfxKind,
  ctx: AudioContext,
  master: GainNode,
): void {
  const t = ctx.currentTime + 0.002;

  switch (kind) {
    case "moveUp":
      tone(ctx, master, 640, t, 0.04, "triangle", 0.072);
      tone(ctx, master, 960, t + 0.01, 0.028, "sine", 0.032);
      break;
    case "moveDown":
      tone(ctx, master, 460, t, 0.045, "triangle", 0.072);
      tone(ctx, master, 300, t + 0.012, 0.03, "sine", 0.028);
      break;
    case "moveLeft":
      tone(ctx, master, 500, t, 0.038, "sine", 0.068);
      tone(ctx, master, 375, t + 0.009, 0.026, "triangle", 0.028);
      break;
    case "moveRight":
      tone(ctx, master, 545, t, 0.038, "sine", 0.068);
      tone(ctx, master, 760, t + 0.009, 0.026, "triangle", 0.028);
      break;
    case "tabLeft":
      noiseBurst(ctx, master, t, 0.055, 0.055, 280);
      tone(ctx, master, 220, t, 0.07, "sine", 0.05);
      tone(ctx, master, 330, t + 0.02, 0.05, "triangle", 0.03);
      break;
    case "tabRight":
      noiseBurst(ctx, master, t, 0.055, 0.055, 360);
      tone(ctx, master, 260, t, 0.07, "sine", 0.05);
      tone(ctx, master, 390, t + 0.02, 0.05, "triangle", 0.03);
      break;
    case "confirm":
      tone(ctx, master, 660, t, 0.07, "triangle", 0.1);
      tone(ctx, master, 990, t + 0.04, 0.09, "sine", 0.08);
      break;
    case "launch":
      tone(ctx, master, 520, t, 0.08, "triangle", 0.09);
      tone(ctx, master, 780, t + 0.045, 0.1, "sine", 0.085);
      tone(ctx, master, 1170, t + 0.1, 0.14, "sine", 0.055);
      break;
    case "medalUnlock":
      // Harmonic E5 → G5 → B5 chime (Recently Earned).
      tone(ctx, master, 659.25, t, 0.1, "sine", 0.1);
      tone(ctx, master, 783.99, t + 0.09, 0.11, "sine", 0.09);
      tone(ctx, master, 987.77, t + 0.18, 0.16, "triangle", 0.07);
      break;
    case "back":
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

/** Square-wave / arpeggio envelopes for the 16-Bit Chiptune pack. */
function playPatchChiptune(
  kind: UiSfxKind,
  ctx: AudioContext,
  master: GainNode,
): void {
  const t = ctx.currentTime + 0.002;

  switch (kind) {
    case "moveUp":
      tone(ctx, master, 880, t, 0.035, "square", 0.055);
      break;
    case "moveDown":
      tone(ctx, master, 440, t, 0.04, "square", 0.055);
      break;
    case "moveLeft":
      tone(ctx, master, 660, t, 0.032, "square", 0.05);
      break;
    case "moveRight":
      tone(ctx, master, 740, t, 0.032, "square", 0.05);
      break;
    case "tabLeft":
      tone(ctx, master, 220, t, 0.05, "square", 0.045);
      tone(ctx, master, 330, t + 0.04, 0.04, "square", 0.035);
      break;
    case "tabRight":
      tone(ctx, master, 330, t, 0.05, "square", 0.045);
      tone(ctx, master, 440, t + 0.04, 0.04, "square", 0.035);
      break;
    case "confirm":
      tone(ctx, master, 523, t, 0.05, "square", 0.07);
      tone(ctx, master, 659, t + 0.05, 0.05, "square", 0.06);
      tone(ctx, master, 784, t + 0.1, 0.07, "square", 0.05);
      break;
    case "launch":
      tone(ctx, master, 392, t, 0.06, "square", 0.065);
      tone(ctx, master, 523, t + 0.05, 0.06, "square", 0.06);
      tone(ctx, master, 659, t + 0.1, 0.08, "square", 0.05);
      tone(ctx, master, 784, t + 0.16, 0.1, "square", 0.04);
      break;
    case "medalUnlock":
      tone(ctx, master, 523, t, 0.06, "square", 0.065);
      tone(ctx, master, 659, t + 0.08, 0.06, "square", 0.055);
      tone(ctx, master, 784, t + 0.16, 0.08, "square", 0.05);
      tone(ctx, master, 988, t + 0.24, 0.1, "square", 0.04);
      break;
    case "back":
      tone(ctx, master, 659, t, 0.05, "square", 0.055);
      tone(ctx, master, 392, t + 0.05, 0.07, "square", 0.045);
      break;
    case "guideOpen":
      tone(ctx, master, 262, t, 0.07, "square", 0.05);
      tone(ctx, master, 392, t + 0.06, 0.07, "square", 0.05);
      tone(ctx, master, 523, t + 0.12, 0.09, "square", 0.04);
      break;
    case "guideClose":
      tone(ctx, master, 523, t, 0.06, "square", 0.045);
      tone(ctx, master, 392, t + 0.05, 0.06, "square", 0.04);
      tone(ctx, master, 262, t + 0.1, 0.08, "square", 0.035);
      break;
    case "modalOpen":
      tone(ctx, master, 440, t, 0.05, "square", 0.05);
      tone(ctx, master, 554, t + 0.05, 0.07, "square", 0.045);
      break;
    case "modalClose":
      tone(ctx, master, 554, t, 0.05, "square", 0.045);
      tone(ctx, master, 349, t + 0.05, 0.07, "square", 0.04);
      break;
    default:
      break;
  }
}

function playPatch(kind: UiSfxKind, ctx: AudioContext, master: GainNode): void {
  if (sfxPack === "chiptune") {
    playPatchChiptune(kind, ctx, master);
    return;
  }
  playPatchIndigo(kind, ctx, master);
}

/** Select UI SFX pack (`off` skips cues; mute still applies when pack is audible). */
export function setUiSfxPack(pack: UiSfxPackId | string): void {
  const next = normalizeUiSfxPack(pack);
  if (next === sfxPack) return;
  sfxPack = next;
  for (const fn of packListeners) {
    try {
      fn(sfxPack);
    } catch {
      /* ignore */
    }
  }
}

export function getUiSfxPack(): UiSfxPackId {
  return sfxPack;
}

export function onUiSfxPackChange(listener: PackListener): () => void {
  packListeners.add(listener);
  return () => {
    packListeners.delete(listener);
  };
}

/** Mute boot + navigation UI sounds + ambient pad (Display setting). */
export function setUiSfxMuted(value: boolean): void {
  const next = Boolean(value);
  if (next === muted) {
    applyMasterGain();
    return;
  }
  muted = next;
  applyMasterGain();
  for (const fn of muteListeners) {
    try {
      fn(muted);
    } catch {
      /* ignore */
    }
  }
}

export function getUiSfxMuted(): boolean {
  return muted;
}

/** Subscribe to mute changes (ambient pad, etc.). Returns unsubscribe. */
export function onUiSfxMuteChange(listener: MuteListener): () => void {
  muteListeners.add(listener);
  return () => {
    muteListeners.delete(listener);
  };
}

/**
 * Master UI audio level 0–1 (SFX + ambient). Independent of mute checkbox.
 * Persisted as desktop `uiVolume`.
 */
export function setUiVolume(value: number): void {
  const next = Number.isFinite(value)
    ? Math.min(1, Math.max(0, value))
    : 1;
  if (Math.abs(next - volume) < 0.001) {
    applyMasterGain();
    return;
  }
  volume = next;
  applyMasterGain();
  for (const fn of volumeListeners) {
    try {
      fn(volume);
    } catch {
      /* ignore */
    }
  }
}

export function getUiVolume(): number {
  return volume;
}

export function onUiVolumeChange(listener: VolumeListener): () => void {
  volumeListeners.add(listener);
  return () => {
    volumeListeners.delete(listener);
  };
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
  if (sfxPack === "off") return;
  if (muted || volume <= 0.001) return;
  if (typeof window === "undefined") return;

  if (MOVE_KINDS.has(kind)) {
    if (respectReducedMotion && prefersReducedMotion()) return;
    const now = performance.now();
    if (now - lastMoveAt < MOVE_DEBOUNCE_MS) return;
    lastMoveAt = now;
  }

  if (TAB_KINDS.has(kind)) {
    if (respectReducedMotion && prefersReducedMotion()) return;
    const now = performance.now();
    if (now - lastTabAt < TAB_DEBOUNCE_MS) return;
    lastTabAt = now;
  }

  const ctx = getCtx();
  if (!ctx || !sharedMaster) return;

  // If still suspended, resume then play — scheduling into a suspended context
  // drops short cues (they expire before the graph ever runs).
  if (ctx.state === "suspended") {
    const master = sharedMaster;
    void ctx
      .resume()
      .then(() => {
        if (muted || volume <= 0.001 || !sharedMaster) return;
        try {
          playPatch(kind, ctx, master);
        } catch {
          /* ignore */
        }
      })
      .catch(() => {
        /* autoplay policy */
      });
    return;
  }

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

/** Map LB/RB tab switches to distinct shoulder SFX. */
export function playUiSfxForTab(direction: "left" | "right"): void {
  playUiSfx(direction === "left" ? "tabLeft" : "tabRight");
}
