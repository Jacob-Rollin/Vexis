/**
 * Shared Web Audio helpers for menu ambient + UI SFX.
 * Ambient uses the same master bus as `uiSfx` so mute/volume stay unified.
 */

import { getUiAudioGraph, resumeUiAudio } from "./uiSfx";

export const AMBIENT_IR_SECONDS = 2.8;
export const AMBIENT_WET = 0.35;
export const AMBIENT_DRY = 1 - AMBIENT_WET;
/** Duck on RetroArch launch / voice. */
export const AMBIENT_DUCK_SECONDS = 0.8;
/** Fade back when returning to shell. */
export const AMBIENT_RISE_SECONDS = 1.5;
export const AMBIENT_CYCLE_SECONDS = 32;
/**
 * Soft UI bed — scales ambient under the shared UI master.
 * Audible atmosphere under SFX (not a competing layer). Tuned ~1.0 for dogfood
 * (master capped; cartridge-wave recipe gains also raised for clear bed).
 */
export const AMBIENT_MASTER_GAIN = 1;
/** Soft pack-switch fade before rebuild (avoids hard cutoff). */
export const AMBIENT_CROSSFADE_SECONDS = 0.4;

export type SoundGraph = {
  ctx: AudioContext;
  master: GainNode;
};

export function getSoundGraph(): SoundGraph | null {
  return getUiAudioGraph();
}

export function resumeSoundEngine(): void {
  resumeUiAudio();
}

/** Stereo IR: decaying noise (~IR_SECONDS), independent L/R for width. */
export function createDecayingNoiseIR(
  ctx: BaseAudioContext,
  seconds: number = AMBIENT_IR_SECONDS,
): AudioBuffer {
  const len = Math.max(1, Math.floor(seconds * ctx.sampleRate));
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let seed = (0x9e3779b9 ^ (ch + 1) * 0x85eb) >>> 0;
    const rnd = () => {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      return (seed | 0) / 0x80000000;
    };
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, 2.4);
      data[i] = rnd() * env;
    }
  }
  return buf;
}

/**
 * Equal-power seam so `AudioBufferSourceNode.loop` has no chop at the wrap.
 * Writes a loop of length `rawLen - seam` into `out`.
 */
function writeSeamlessLoop(
  raw: Float32Array,
  out: Float32Array,
  seam: number,
): void {
  const loopLen = out.length;
  const s = Math.max(1, Math.min(seam, Math.floor(loopLen / 4)));
  for (let i = 0; i < loopLen; i++) {
    if (i < s) {
      const x = s === 1 ? 1 : i / (s - 1);
      const fadeOut = Math.cos((x * Math.PI) / 2);
      const fadeIn = Math.sin((x * Math.PI) / 2);
      // Tail region (raw[loopLen + i]) fades out as head fades in —
      // loopLen-1 → 0 wraps onto consecutive original samples.
      out[i] = raw[i]! * fadeIn + raw[loopLen + i]! * fadeOut;
    } else {
      out[i] = raw[i]!;
    }
  }
}

/**
 * Soft 8-bit / tape hiss — quantized noise, not a melody.
 * Understated cartridge warmth for UI beds. Seamless loop.
 */
export function createTapeHissBuffer(
  ctx: BaseAudioContext,
  seconds = 2.4,
): AudioBuffer {
  const seam = Math.floor(0.08 * ctx.sampleRate);
  const loopLen = Math.max(seam * 4, Math.floor(seconds * ctx.sampleRate));
  const rawLen = loopLen + seam;
  const raw = new Float32Array(rawLen);
  let seed = 0xa5a5a5a5 >>> 0;
  const white = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed | 0) / 0x80000000;
  };
  // Hold each sample for ~4 frames → gentle 8-bit stair, not harsh crunch.
  let held = 0;
  let holdLeft = 0;
  for (let i = 0; i < rawLen; i++) {
    if (holdLeft <= 0) {
      // Quantize to ~5-bit for soft cart warmth (not aggressive crush).
      const q = Math.round(white() * 12) / 12;
      held = q * 0.08;
      holdLeft = 3 + (Math.abs(Math.round(white() * 2)) % 3);
    }
    holdLeft -= 1;
    raw[i] = held;
  }
  const buf = ctx.createBuffer(1, loopLen, ctx.sampleRate);
  writeSeamlessLoop(raw, buf.getChannelData(0), seam);
  return buf;
}

/** Voss-McCartney-ish pink noise — seamless loop buffer. */
export function createPinkNoiseBuffer(
  ctx: BaseAudioContext,
  seconds = 3.2,
): AudioBuffer {
  const seam = Math.floor(0.12 * ctx.sampleRate);
  const loopLen = Math.max(seam * 4, Math.floor(seconds * ctx.sampleRate));
  const rawLen = loopLen + seam;
  const raw = new Float32Array(rawLen);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  let seed = 0xc0ffee >>> 0;
  const white = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed | 0) / 0x80000000;
  };
  for (let i = 0; i < rawLen; i++) {
    const w = white();
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856;
    b4 = 0.55 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.016898;
    const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
    b6 = w * 0.115926;
    raw[i] = pink * 0.11;
  }
  const buf = ctx.createBuffer(1, loopLen, ctx.sampleRate);
  writeSeamlessLoop(raw, buf.getChannelData(0), seam);
  return buf;
}

/**
 * Click-free gain glide. Uses exponentialRamp (floor at 0.0001).
 */
export function exponentialRampGain(
  gain: GainNode,
  ctx: BaseAudioContext,
  target: number,
  seconds: number,
): void {
  const t = ctx.currentTime;
  const to = Math.max(0.0001, target);
  const from = Math.max(0.0001, gain.gain.value);
  gain.gain.cancelScheduledValues(t);
  gain.gain.setValueAtTime(from, t);
  gain.gain.exponentialRampToValueAtTime(to, t + Math.max(0.02, seconds));
}

/** Cents → frequency multiplier. */
export function centsRatio(cents: number): number {
  return Math.pow(2, cents / 1200);
}

/** MIDI-ish note helpers in Hz (C3=48 … B4=71). */
export function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}
