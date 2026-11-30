/**
 * Low-volume ambient menu pad for the console shell / library.
 * Shares mute + volume with UI SFX / boot via `uiSfx` bus.
 * Ducks to silence on game launch; fades back when returning to the shell.
 *
 * Seamless loop: a pre-rendered AudioBuffer with equal-power edge crossfade,
 * played via BufferSourceNode.loop. Gain only ducks/rises — we never hard-stop
 * the source mid-loop (avoids clicks / buzz on restart).
 */

import {
  getUiAudioGraph,
  getUiSfxMuted,
  getUiVolume,
  onUiSfxMuteChange,
  onUiVolumeChange,
  resumeUiAudio,
} from "./uiSfx";

const PAD_GAIN = 0.038;
const DUCK_SECONDS = 0.5;
const RISE_SECONDS = 1.0;
/** Loop length — long enough that the bed feels continuous, short enough to build fast. */
const LOOP_SECONDS = 12;
/** Equal-power crossfade at the loop seam (seconds). */
const SEAM_SECONDS = 0.55;

let running = false;
let ducked = false;
let padGain: GainNode | null = null;
let filter: BiquadFilterNode | null = null;
let source: AudioBufferSourceNode | null = null;
let loopBuffer: AudioBuffer | null = null;
let unsubMute: (() => void) | null = null;
let unsubVolume: (() => void) | null = null;
let tearDownTimer: ReturnType<typeof setTimeout> | null = null;

function targetPadLevel(): number {
  if (!running || ducked || getUiSfxMuted() || getUiVolume() <= 0.001) {
    return 0.0001;
  }
  return Math.max(0.0001, PAD_GAIN * getUiVolume());
}

function rampPad(seconds: number): void {
  const graph = getUiAudioGraph();
  if (!graph || !padGain) return;
  const { ctx } = graph;
  const t = ctx.currentTime;
  const level = targetPadLevel();
  const current = Math.max(0.0001, padGain.gain.value);
  padGain.gain.cancelScheduledValues(t);
  padGain.gain.setValueAtTime(current, t);
  // setTargetAtTime avoids the exponentialRamp zero-crossing click.
  const tau = Math.max(0.04, seconds / 3);
  padGain.gain.setTargetAtTime(level, t, tau);
}

function tearDownNodes(): void {
  if (tearDownTimer) {
    clearTimeout(tearDownTimer);
    tearDownTimer = null;
  }
  if (source) {
    try {
      source.onended = null;
      source.stop();
      source.disconnect();
    } catch {
      /* already stopped */
    }
  }
  source = null;
  if (filter) {
    try {
      filter.disconnect();
    } catch {
      /* ignore */
    }
  }
  filter = null;
  if (padGain) {
    try {
      padGain.disconnect();
    } catch {
      /* ignore */
    }
  }
  padGain = null;
}

/**
 * Soft living-room bed: layered sines + gentle filtered noise, with an
 * equal-power crossfade at the ends so BufferSource.loop is click-free.
 */
function buildLoopBuffer(ctx: AudioContext): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const total = Math.max(1, Math.floor(LOOP_SECONDS * sampleRate));
  const seam = Math.min(
    Math.floor(SEAM_SECONDS * sampleRate),
    Math.floor(total / 4),
  );
  const buffer = ctx.createBuffer(2, total, sampleRate);
  const L = buffer.getChannelData(0);
  const R = buffer.getChannelData(1);

  // Soft harmonic stack (sines only — triangles buzz on TV speakers).
  const voices: { freq: number; amp: number; phase: number; pan: number }[] = [
    { freq: 82.41, amp: 0.42, phase: 0.1, pan: -0.15 }, // E2
    { freq: 123.47, amp: 0.28, phase: 1.3, pan: 0.12 }, // B2
    { freq: 164.81, amp: 0.22, phase: 0.7, pan: -0.05 }, // E3
    { freq: 196.0, amp: 0.1, phase: 2.1, pan: 0.2 }, // G3
    { freq: 246.94, amp: 0.06, phase: 0.4, pan: -0.25 }, // B3 (air)
  ];

  // Deterministic soft noise (no Math.random pops between builds).
  let noiseState = 0x12345678;
  const nextNoise = () => {
    noiseState ^= noiseState << 13;
    noiseState ^= noiseState >>> 17;
    noiseState ^= noiseState << 5;
    return (noiseState | 0) / 0x80000000;
  };

  // One-pole lowpass on noise for a soft bed.
  let noiseLpL = 0;
  let noiseLpR = 0;
  const noiseCoef = 0.012;

  for (let i = 0; i < total; i++) {
    const t = i / sampleRate;
    // Slow amplitude breath (period = loop) — continuous at seam via crossfade.
    const breath = 0.92 + 0.08 * Math.sin((t / LOOP_SECONDS) * Math.PI * 2);

    let sampleL = 0;
    let sampleR = 0;
    for (const v of voices) {
      // Tiny detuned shimmer via slow FM (sub-audio) — no scheduled ramp cliffs.
      const vibr =
        1 + 0.0018 * Math.sin(2 * Math.PI * (0.07 + v.phase * 0.01) * t + v.phase);
      const s = Math.sin(2 * Math.PI * v.freq * vibr * t + v.phase) * v.amp;
      const panL = 0.5 * (1 - v.pan);
      const panR = 0.5 * (1 + v.pan);
      sampleL += s * panL;
      sampleR += s * panR;
    }

    const n = nextNoise();
    noiseLpL += noiseCoef * (n - noiseLpL);
    noiseLpR += noiseCoef * (nextNoise() - noiseLpR);
    sampleL = (sampleL + noiseLpL * 0.045) * breath;
    sampleR = (sampleR + noiseLpR * 0.045) * breath;

    L[i] = sampleL;
    R[i] = sampleR;
  }

  // Equal-power crossfade: mix end into start so loop point is continuous.
  if (seam > 1) {
    for (let i = 0; i < seam; i++) {
      const x = i / (seam - 1);
      // Equal-power: cos/sin keep energy flat across the splice.
      const fadeIn = Math.sin((x * Math.PI) / 2);
      const fadeOut = Math.cos((x * Math.PI) / 2);
      const end = total - seam + i;
      const startL = L[i]!;
      const startR = R[i]!;
      const endL = L[end]!;
      const endR = R[end]!;
      L[i] = startL * fadeIn + endL * fadeOut;
      R[i] = startR * fadeIn + endR * fadeOut;
      L[end] = endL * fadeIn + startL * fadeOut;
      R[end] = endR * fadeIn + startR * fadeOut;
    }
  }

  // Soft normalize to avoid clipping after mix.
  let peak = 0.0001;
  for (let i = 0; i < total; i++) {
    peak = Math.max(peak, Math.abs(L[i]!), Math.abs(R[i]!));
  }
  const norm = 0.85 / peak;
  for (let i = 0; i < total; i++) {
    L[i]! *= norm;
    R[i]! *= norm;
  }

  return buffer;
}

function ensureLoopBuffer(ctx: AudioContext): AudioBuffer {
  if (!loopBuffer || loopBuffer.sampleRate !== ctx.sampleRate) {
    loopBuffer = buildLoopBuffer(ctx);
  }
  return loopBuffer;
}

function buildPad(): void {
  const graph = getUiAudioGraph();
  if (!graph) return;
  const { ctx, master } = graph;
  resumeUiAudio();

  tearDownNodes();

  padGain = ctx.createGain();
  padGain.gain.value = 0.0001;

  filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 1400;
  filter.Q.value = 0.7;

  const buf = ensureLoopBuffer(ctx);
  source = ctx.createBufferSource();
  source.buffer = buf;
  source.loop = true;
  source.connect(filter);
  filter.connect(padGain);
  padGain.connect(master);
  source.start(0);

  rampPad(RISE_SECONDS);
}

function ensureSubscriptions(): void {
  if (!unsubMute) {
    unsubMute = onUiSfxMuteChange(() => {
      if (!running) return;
      if (getUiSfxMuted()) {
        rampPad(DUCK_SECONDS);
      } else if (!ducked) {
        rampPad(RISE_SECONDS);
      }
    });
  }
  if (!unsubVolume) {
    unsubVolume = onUiVolumeChange(() => {
      if (!running || ducked) return;
      rampPad(0.25);
    });
  }
}

/** Start (or keep) the ambient menu pad. Idempotent — never hard-restarts a live loop. */
export function startAmbientPad(): void {
  if (typeof window === "undefined") return;
  if (tearDownTimer) {
    clearTimeout(tearDownTimer);
    tearDownTimer = null;
  }
  running = true;
  ensureSubscriptions();
  if (!padGain || !source) {
    buildPad();
  } else {
    rampPad(RISE_SECONDS);
  }
}

/** Fade out and dispose the pad (shell unmount). */
export function stopAmbientPad(): void {
  running = false;
  ducked = false;
  const graph = getUiAudioGraph();
  if (graph && padGain) {
    rampPad(DUCK_SECONDS);
    if (tearDownTimer) clearTimeout(tearDownTimer);
    tearDownTimer = setTimeout(() => {
      tearDownTimer = null;
      if (!running) tearDownNodes();
    }, Math.ceil(DUCK_SECONDS * 1000) + 80);
  } else {
    tearDownNodes();
  }
}

/**
 * Duck pad to silence (game launch) or restore (return to shell).
 * Keeps the looped buffer warm — gain only — for a click-free fade-in.
 */
export function setAmbientPadDucked(value: boolean): void {
  ducked = Boolean(value);
  if (!running) return;
  rampPad(ducked ? DUCK_SECONDS : RISE_SECONDS);
}

export function isAmbientPadRunning(): boolean {
  return running;
}
