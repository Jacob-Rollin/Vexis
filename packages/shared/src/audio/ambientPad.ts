/**
 * Low-volume ambient menu pad for the console shell / library.
 * Shares mute + volume with UI SFX / boot via `uiSfx` bus.
 * Ducks to silence on game launch; fades back when returning to the shell.
 *
 * Seamless loop: pre-render slightly longer than the loop, then equal-power
 * overlap-add the tail onto the head so BufferSource.loop has no audible seam.
 * Gain only ducks/rises — we never hard-stop the source mid-loop.
 */

import {
  getUiAudioGraph,
  getUiSfxMuted,
  getUiVolume,
  onUiSfxMuteChange,
  onUiVolumeChange,
  resumeUiAudio,
} from "./uiSfx";

/** Soft console bed — keep low; content is noise-led, not a sine drone. */
const PAD_GAIN = 0.026;
const DUCK_SECONDS = 0.5;
const RISE_SECONDS = 1.0;
/** Loop length (seconds). Longer = fewer seams; keep build cost modest. */
const LOOP_SECONDS = 16;
/** Overlap used to splice the loop (seconds). Noise beds need ~1s+. */
const SEAM_SECONDS = 1.25;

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

/** Deterministic xorshift32 — stable across rebuilds, no Math.random pops. */
function makeNoise(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state | 0) / 0x80000000;
  };
}

/**
 * Warm living-room bed: soft filtered noise layers + barely-there mid pads,
 * with gentle stereo drift. Built via overlap-add so the loop point is
 * continuous (no double-ended splice, no phase cliff).
 */
function buildLoopBuffer(ctx: AudioContext): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const loopLen = Math.max(1, Math.floor(LOOP_SECONDS * sampleRate));
  const seam = Math.min(
    Math.max(2, Math.floor(SEAM_SECONDS * sampleRate)),
    Math.floor(loopLen / 4),
  );
  const genLen = loopLen + seam;

  const genL = new Float32Array(genLen);
  const genR = new Float32Array(genLen);

  const noiseL = makeNoise(0x5f3759df);
  const noiseR = makeNoise(0x9e3779b9);

  // Multi-pole lowpass state for a brownish deep bed.
  let deepL1 = 0;
  let deepL2 = 0;
  let deepL3 = 0;
  let deepR1 = 0;
  let deepR2 = 0;
  let deepR3 = 0;
  const deepCoef = 0.0048;

  // Mid air (softer pink-ish).
  let midL1 = 0;
  let midL2 = 0;
  let midR1 = 0;
  let midR2 = 0;
  const midCoef = 0.018;

  // High dust (very quiet).
  let hiL = 0;
  let hiR = 0;
  const hiCoef = 0.08;

  // Soft mid pad voices — quiet, detuned pairs for slow beating (not a buzz drone).
  // Amplitudes stay well under the noise bed so TV speakers don't hum.
  const pads: {
    freq: number;
    amp: number;
    phase: number;
    pan: number;
    amHz: number;
    amDepth: number;
  }[] = [
    { freq: 146.83, amp: 0.055, phase: 0.2, pan: -0.35, amHz: 0.0625, amDepth: 0.22 }, // D3
    { freq: 147.1, amp: 0.045, phase: 1.1, pan: -0.2, amHz: 0.0625, amDepth: 0.18 }, // D3 detune
    { freq: 220.0, amp: 0.04, phase: 0.6, pan: 0.3, amHz: 0.125, amDepth: 0.25 }, // A3
    { freq: 220.35, amp: 0.032, phase: 2.4, pan: 0.45, amHz: 0.125, amDepth: 0.2 }, // A3 detune
    { freq: 329.63, amp: 0.018, phase: 0.9, pan: -0.1, amHz: 0.0625, amDepth: 0.3 }, // E4 air
  ];

  for (let i = 0; i < genLen; i++) {
    const t = i / sampleRate;

    // Motion periods divide LOOP_SECONDS evenly → continuous after overlap-add.
    const breath =
      0.94 +
      0.06 * Math.sin((t / LOOP_SECONDS) * Math.PI * 2) +
      0.025 * Math.sin((t / (LOOP_SECONDS / 2)) * Math.PI * 2 + 0.8);
    const drift =
      0.12 * Math.sin((t / LOOP_SECONDS) * Math.PI * 2 + 1.2) +
      0.06 * Math.sin((t / (LOOP_SECONDS / 2)) * Math.PI * 2 + 0.3);

    // --- Deep brownish bed ---
    const nL = noiseL();
    const nR = noiseR();
    deepL1 += deepCoef * (nL - deepL1);
    deepL2 += deepCoef * (deepL1 - deepL2);
    deepL3 += deepCoef * (deepL2 - deepL3);
    deepR1 += deepCoef * (nR - deepR1);
    deepR2 += deepCoef * (deepR1 - deepR2);
    deepR3 += deepCoef * (deepR2 - deepR3);

    // --- Mid air ---
    midL1 += midCoef * (nL - midL1);
    midL2 += midCoef * (midL1 - midL2);
    midR1 += midCoef * (nR - midR1);
    midR2 += midCoef * (midR1 - midR2);
    // Highpassed-ish mid = mid1 - mid2 residue kept soft.
    const airL = midL1 - midL2 * 0.85;
    const airR = midR1 - midR2 * 0.85;

    // --- High dust ---
    hiL += hiCoef * (nL - hiL);
    hiR += hiCoef * (nR - hiR);
    const dustL = nL - hiL;
    const dustR = nR - hiR;

    let sampleL =
      deepL3 * 0.55 + airL * 0.22 + dustL * 0.035;
    let sampleR =
      deepR3 * 0.55 + airR * 0.22 + dustR * 0.035;

    // --- Soft tonal pads (supporting, not the main texture) ---
    for (const p of pads) {
      const am =
        1 -
        p.amDepth * 0.5 +
        p.amDepth * 0.5 * Math.sin(2 * Math.PI * p.amHz * t + p.phase);
      const s = Math.sin(2 * Math.PI * p.freq * t + p.phase) * p.amp * am;
      const panL = 0.5 * (1 - p.pan);
      const panR = 0.5 * (1 + p.pan);
      sampleL += s * panL;
      sampleR += s * panR;
    }

    // Gentle stereo drift + breath.
    const panL = (1 - drift) * breath;
    const panR = (1 + drift) * breath;
    genL[i] = sampleL * panL;
    genR[i] = sampleR * panR;
  }

  // Overlap-add: blend gen[loopLen .. loopLen+seam) onto the head so
  // sample loopLen-1 → sample 0 is the natural continuation (true seamless).
  const out = ctx.createBuffer(2, loopLen, sampleRate);
  const L = out.getChannelData(0);
  const R = out.getChannelData(1);

  for (let i = 0; i < loopLen; i++) {
    if (i < seam) {
      const x = seam === 1 ? 1 : i / (seam - 1);
      const fadeIn = Math.sin((x * Math.PI) / 2);
      const fadeOut = Math.cos((x * Math.PI) / 2);
      const headL = genL[i]!;
      const headR = genR[i]!;
      const tailL = genL[loopLen + i]!;
      const tailR = genR[loopLen + i]!;
      L[i] = headL * fadeIn + tailL * fadeOut;
      R[i] = headR * fadeIn + tailR * fadeOut;
    } else {
      L[i] = genL[i]!;
      R[i] = genR[i]!;
    }
  }

  // Soft normalize — leave headroom; live filter + PAD_GAIN do the rest.
  let peak = 0.0001;
  for (let i = 0; i < loopLen; i++) {
    peak = Math.max(peak, Math.abs(L[i]!), Math.abs(R[i]!));
  }
  const norm = 0.72 / peak;
  for (let i = 0; i < loopLen; i++) {
    L[i]! *= norm;
    R[i]! *= norm;
  }

  return out;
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

  // Warmth shelf — cut brightness so the bed stays console-soft on TV speakers.
  filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 980;
  filter.Q.value = 0.55;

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
