/**
 * Low-volume ambient menu pad for the console shell / library.
 * Shares mute + volume with UI SFX / boot via `uiSfx` bus.
 * Ducks to silence on game launch; fades back when returning to the shell.
 *
 * Seamless loop: pre-render slightly longer than the loop, then equal-power
 * overlap-add the tail onto the head so BufferSource.loop has no audible seam.
 * Gain only ducks/rises — we never hard-stop the source mid-loop.
 *
 * Sound: warm retro-console beds (selectable packs) — soft major pads /
 * hum / chime sparkle. Not a horror drone.
 */

import {
  DEFAULT_AMBIENT_PAD_PACK,
  normalizeAmbientPadPack,
  type AmbientPadPackId,
} from "./ambientPacks";
import {
  getUiAudioGraph,
  getUiSfxMuted,
  getUiVolume,
  onUiSfxMuteChange,
  onUiVolumeChange,
  resumeUiAudio,
} from "./uiSfx";

/** Soft console bed — keep low; evolving pads carry the character. */
const PAD_GAIN = 0.024;
const DUCK_SECONDS = 0.5;
const RISE_SECONDS = 1.0;
/** Longer loop = room for chord motion without feeling stuck. */
const LOOP_SECONDS = 24;
/** Overlap for seamless splice (seconds). */
const SEAM_SECONDS = 1.5;

let running = false;
let ducked = false;
let padGain: GainNode | null = null;
let filter: BiquadFilterNode | null = null;
let source: AudioBufferSourceNode | null = null;
/** Cache rendered loops per pack + sampleRate. */
const loopBuffers = new Map<string, AudioBuffer>();
let activePack: AmbientPadPackId = DEFAULT_AMBIENT_PAD_PACK;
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

/** Soft warm partial — gentle 2nd harmonic, no harsh buzz. */
function softPartial(phase: number): number {
  return Math.sin(phase) + 0.12 * Math.sin(2 * phase);
}

type Voice = {
  /** Base frequency (Hz). */
  freq: number;
  amp: number;
  phase: number;
  pan: number;
  /** Slow amplitude LFO (Hz) — must divide evenly into 1/LOOP. */
  amHz: number;
  amDepth: number;
  amPhase: number;
  /** Extra swell cycle (Hz) for evolving presence. */
  swellHz: number;
  swellDepth: number;
  swellPhase: number;
  /** Chorus / wave cents drift rate. */
  waveHz: number;
  waveCents: number;
  wavePhase: number;
  /** Which chord lane: 0 = A, 1 = B (crossfaded over the loop). */
  lane: 0 | 1;
};

function voice(
  partial: Omit<Voice, "amHz" | "swellHz" | "waveHz"> &
    Partial<Pick<Voice, "amHz" | "swellHz" | "waveHz">>,
): Voice {
  return {
    amHz: 1 / 24,
    swellHz: 1 / 12,
    waveHz: 1 / 12,
    ...partial,
  };
}

/**
 * Warm major / soft-hum recipes — no minor horror morph.
 * Rates stay integer cycles over LOOP_SECONDS for seamless wrap.
 */
function voicesForPack(pack: AmbientPadPackId): Voice[] {
  switch (pack) {
    case "plaza":
      // Soft chime bed — Gmaj9-ish with gentle sparkle.
      return [
        voice({
          freq: 196.0,
          amp: 0.17,
          phase: 0.2,
          pan: -0.35,
          amDepth: 0.28,
          amPhase: 0.1,
          swellDepth: 0.35,
          swellPhase: 0.2,
          waveCents: 5,
          wavePhase: 0.4,
          lane: 0,
        }),
        voice({
          freq: 246.94,
          amp: 0.13,
          phase: 0.8,
          pan: 0.2,
          amHz: 1 / 12,
          amDepth: 0.32,
          amPhase: 1.0,
          swellHz: 1 / 8,
          swellDepth: 0.4,
          swellPhase: 0.6,
          waveHz: 1 / 8,
          waveCents: 7,
          wavePhase: 1.2,
          lane: 0,
        }),
        voice({
          freq: 392.0,
          amp: 0.09,
          phase: 1.4,
          pan: 0.45,
          amHz: 1 / 8,
          amDepth: 0.4,
          amPhase: 1.8,
          swellHz: 1 / 6,
          swellDepth: 0.5,
          swellPhase: 1.1,
          waveCents: 9,
          wavePhase: 2.0,
          lane: 0,
        }),
        voice({
          freq: 587.33,
          amp: 0.045,
          phase: 0.5,
          pan: -0.15,
          amHz: 1 / 6,
          amDepth: 0.55,
          amPhase: 0.4,
          swellHz: 1 / 4,
          swellDepth: 0.65,
          swellPhase: 2.0,
          waveHz: 1 / 6,
          waveCents: 11,
          wavePhase: 0.7,
          lane: 0,
        }),
        voice({
          freq: 174.61,
          amp: 0.15,
          phase: 0.3,
          pan: 0.3,
          amDepth: 0.3,
          amPhase: 2.2,
          swellDepth: 0.38,
          swellPhase: 1.0,
          waveCents: 6,
          wavePhase: 2.3,
          lane: 1,
        }),
        voice({
          freq: 261.63,
          amp: 0.12,
          phase: 1.1,
          pan: -0.25,
          amHz: 1 / 12,
          amDepth: 0.34,
          amPhase: 0.7,
          swellHz: 1 / 8,
          swellDepth: 0.42,
          swellPhase: 0.3,
          waveHz: 1 / 8,
          waveCents: 8,
          wavePhase: 0.1,
          lane: 1,
        }),
        voice({
          freq: 329.63,
          amp: 0.08,
          phase: 1.9,
          pan: 0.5,
          amHz: 1 / 8,
          amDepth: 0.42,
          amPhase: 1.5,
          swellHz: 1 / 6,
          swellDepth: 0.48,
          swellPhase: 2.4,
          waveCents: 9,
          wavePhase: 1.8,
          lane: 1,
        }),
        voice({
          freq: 523.25,
          amp: 0.04,
          phase: 0.6,
          pan: -0.05,
          amHz: 1 / 6,
          amDepth: 0.5,
          amPhase: 2.8,
          swellHz: 1 / 4,
          swellDepth: 0.6,
          swellPhase: 0.5,
          waveHz: 1 / 6,
          waveCents: 12,
          wavePhase: 2.6,
          lane: 1,
        }),
      ];
    case "arcade-glow":
      // Friendly neon major — Cmaj7 ↔ Gmaj, soft not eerie.
      return [
        voice({
          freq: 130.81,
          amp: 0.18,
          phase: 0.1,
          pan: -0.4,
          amDepth: 0.3,
          amPhase: 0.2,
          swellDepth: 0.4,
          swellPhase: 0.0,
          waveCents: 6,
          wavePhase: 0.5,
          lane: 0,
        }),
        voice({
          freq: 164.81,
          amp: 0.14,
          phase: 0.9,
          pan: 0.15,
          amHz: 1 / 12,
          amDepth: 0.35,
          amPhase: 1.0,
          swellHz: 1 / 8,
          swellDepth: 0.45,
          swellPhase: 0.7,
          waveHz: 1 / 8,
          waveCents: 8,
          wavePhase: 1.3,
          lane: 0,
        }),
        voice({
          freq: 196.0,
          amp: 0.11,
          phase: 1.6,
          pan: 0.4,
          amHz: 1 / 8,
          amDepth: 0.4,
          amPhase: 1.9,
          swellHz: 1 / 6,
          swellDepth: 0.5,
          swellPhase: 1.3,
          waveCents: 9,
          wavePhase: 2.0,
          lane: 0,
        }),
        voice({
          freq: 392.0,
          amp: 0.06,
          phase: 0.4,
          pan: -0.2,
          amHz: 1 / 6,
          amDepth: 0.5,
          amPhase: 0.5,
          swellHz: 1 / 4,
          swellDepth: 0.55,
          swellPhase: 2.1,
          waveHz: 1 / 6,
          waveCents: 11,
          wavePhase: 0.8,
          lane: 0,
        }),
        voice({
          freq: 146.83,
          amp: 0.16,
          phase: 0.35,
          pan: 0.35,
          amDepth: 0.32,
          amPhase: 2.4,
          swellDepth: 0.42,
          swellPhase: 1.0,
          waveCents: 7,
          wavePhase: 2.2,
          lane: 1,
        }),
        voice({
          freq: 220.0,
          amp: 0.12,
          phase: 1.2,
          pan: -0.3,
          amHz: 1 / 12,
          amDepth: 0.36,
          amPhase: 0.8,
          swellHz: 1 / 8,
          swellDepth: 0.48,
          swellPhase: 0.4,
          waveHz: 1 / 8,
          waveCents: 8,
          wavePhase: 0.2,
          lane: 1,
        }),
        voice({
          freq: 293.66,
          amp: 0.09,
          phase: 2.0,
          pan: 0.5,
          amHz: 1 / 8,
          amDepth: 0.42,
          amPhase: 1.5,
          swellHz: 1 / 6,
          swellDepth: 0.52,
          swellPhase: 2.5,
          waveCents: 10,
          wavePhase: 1.7,
          lane: 1,
        }),
        voice({
          freq: 440.0,
          amp: 0.05,
          phase: 0.7,
          pan: -0.1,
          amHz: 1 / 6,
          amDepth: 0.55,
          amPhase: 2.7,
          swellHz: 1 / 4,
          swellDepth: 0.6,
          swellPhase: 0.5,
          waveHz: 1 / 6,
          waveCents: 12,
          wavePhase: 2.5,
          lane: 1,
        }),
      ];
    case "crt-hum":
      // Cozy low hum + open fifths — very soft.
      return [
        voice({
          freq: 65.41,
          amp: 0.22,
          phase: 0.1,
          pan: -0.2,
          amDepth: 0.2,
          amPhase: 0.0,
          swellDepth: 0.25,
          swellPhase: 0.2,
          waveCents: 3,
          wavePhase: 0.3,
          lane: 0,
        }),
        voice({
          freq: 98.0,
          amp: 0.16,
          phase: 0.8,
          pan: 0.25,
          amHz: 1 / 12,
          amDepth: 0.22,
          amPhase: 0.9,
          swellHz: 1 / 8,
          swellDepth: 0.28,
          swellPhase: 0.6,
          waveHz: 1 / 8,
          waveCents: 4,
          wavePhase: 1.1,
          lane: 0,
        }),
        voice({
          freq: 130.81,
          amp: 0.1,
          phase: 1.5,
          pan: 0.35,
          amDepth: 0.25,
          amPhase: 1.7,
          swellDepth: 0.3,
          swellPhase: 1.2,
          waveCents: 5,
          wavePhase: 1.9,
          lane: 0,
        }),
        voice({
          freq: 196.0,
          amp: 0.05,
          phase: 0.4,
          pan: -0.3,
          amHz: 1 / 8,
          amDepth: 0.3,
          amPhase: 0.4,
          swellHz: 1 / 6,
          swellDepth: 0.35,
          swellPhase: 2.0,
          waveCents: 6,
          wavePhase: 0.6,
          lane: 0,
        }),
        voice({
          freq: 82.41,
          amp: 0.18,
          phase: 0.3,
          pan: 0.2,
          amDepth: 0.22,
          amPhase: 2.3,
          swellDepth: 0.28,
          swellPhase: 1.0,
          waveCents: 4,
          wavePhase: 2.1,
          lane: 1,
        }),
        voice({
          freq: 123.47,
          amp: 0.12,
          phase: 1.1,
          pan: -0.35,
          amHz: 1 / 12,
          amDepth: 0.24,
          amPhase: 0.7,
          swellHz: 1 / 8,
          swellDepth: 0.3,
          swellPhase: 0.4,
          waveHz: 1 / 8,
          waveCents: 5,
          wavePhase: 0.2,
          lane: 1,
        }),
        voice({
          freq: 164.81,
          amp: 0.07,
          phase: 1.8,
          pan: 0.4,
          amHz: 1 / 8,
          amDepth: 0.28,
          amPhase: 1.4,
          swellHz: 1 / 6,
          swellDepth: 0.32,
          swellPhase: 2.3,
          waveCents: 6,
          wavePhase: 1.6,
          lane: 1,
        }),
      ];
    case "hearth":
    default:
      // Warmest default — Cmaj7 ↔ Fmaj7 living-room console hearth.
      return [
        voice({
          freq: 130.81,
          amp: 0.2,
          phase: 0.15,
          pan: -0.35,
          amDepth: 0.28,
          amPhase: 0.2,
          swellDepth: 0.35,
          swellPhase: 0.0,
          waveCents: 5,
          wavePhase: 0.4,
          lane: 0,
        }),
        voice({
          freq: 164.81,
          amp: 0.15,
          phase: 0.9,
          pan: 0.2,
          amHz: 1 / 12,
          amDepth: 0.32,
          amPhase: 1.0,
          swellHz: 1 / 8,
          swellDepth: 0.4,
          swellPhase: 0.6,
          waveHz: 1 / 8,
          waveCents: 7,
          wavePhase: 1.2,
          lane: 0,
        }),
        voice({
          freq: 196.0,
          amp: 0.11,
          phase: 1.6,
          pan: 0.4,
          amHz: 1 / 8,
          amDepth: 0.38,
          amPhase: 1.8,
          swellHz: 1 / 6,
          swellDepth: 0.45,
          swellPhase: 1.2,
          waveCents: 8,
          wavePhase: 2.0,
          lane: 0,
        }),
        voice({
          freq: 261.63,
          amp: 0.07,
          phase: 0.5,
          pan: -0.15,
          amHz: 1 / 6,
          amDepth: 0.45,
          amPhase: 0.4,
          swellHz: 1 / 4,
          swellDepth: 0.5,
          swellPhase: 2.0,
          waveHz: 1 / 6,
          waveCents: 9,
          wavePhase: 0.7,
          lane: 0,
        }),
        voice({
          freq: 131.0,
          amp: 0.11,
          phase: 2.3,
          pan: -0.5,
          amDepth: 0.25,
          amPhase: 1.7,
          swellDepth: 0.32,
          swellPhase: 0.8,
          waveCents: 10,
          wavePhase: 2.8,
          lane: 0,
        }),
        voice({
          freq: 174.61,
          amp: 0.17,
          phase: 0.35,
          pan: 0.3,
          amDepth: 0.3,
          amPhase: 2.3,
          swellDepth: 0.38,
          swellPhase: 1.0,
          waveCents: 6,
          wavePhase: 2.2,
          lane: 1,
        }),
        voice({
          freq: 220.0,
          amp: 0.13,
          phase: 1.15,
          pan: -0.25,
          amHz: 1 / 12,
          amDepth: 0.34,
          amPhase: 0.75,
          swellHz: 1 / 8,
          swellDepth: 0.42,
          swellPhase: 0.35,
          waveHz: 1 / 8,
          waveCents: 7,
          wavePhase: 0.15,
          lane: 1,
        }),
        voice({
          freq: 261.63,
          amp: 0.09,
          phase: 1.9,
          pan: 0.45,
          amHz: 1 / 8,
          amDepth: 0.4,
          amPhase: 1.45,
          swellHz: 1 / 6,
          swellDepth: 0.48,
          swellPhase: 2.4,
          waveCents: 8,
          wavePhase: 1.7,
          lane: 1,
        }),
        voice({
          freq: 349.23,
          amp: 0.05,
          phase: 0.65,
          pan: -0.1,
          amHz: 1 / 6,
          amDepth: 0.48,
          amPhase: 2.6,
          swellHz: 1 / 4,
          swellDepth: 0.55,
          swellPhase: 0.5,
          waveHz: 1 / 6,
          waveCents: 10,
          wavePhase: 2.5,
          lane: 1,
        }),
      ];
  }
}

/**
 * Console-like evolving pad: layered soft synth voices with wavey chorus,
 * slow chord crossfade, and independent swells. Whisper of air only —
 * warm beds, not a noise drone.
 */
function buildLoopBuffer(
  ctx: AudioContext,
  pack: AmbientPadPackId,
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const loopLen = Math.max(1, Math.floor(LOOP_SECONDS * sampleRate));
  const seam = Math.min(
    Math.max(2, Math.floor(SEAM_SECONDS * sampleRate)),
    Math.floor(loopLen / 4),
  );
  // Pre-roll warms one-pole filters so the loop body isn't fighting cold-start.
  const preRoll = Math.floor(2.0 * sampleRate);
  const genLen = preRoll + loopLen + seam;

  const genL = new Float32Array(genLen);
  const genR = new Float32Array(genLen);

  const noiseL = makeNoise(0x5f3759df ^ pack.length * 0x9e37);
  const noiseR = makeNoise(0x9e3779b9 ^ pack.charCodeAt(0) * 0x85eb);
  let airL1 = 0;
  let airL2 = 0;
  let airR1 = 0;
  let airR2 = 0;
  const airCoef = pack === "crt-hum" ? 0.028 : 0.018;

  const voices = voicesForPack(pack);

  for (let i = 0; i < genLen; i++) {
    // Time relative to loop body so LFOs land on integer cycles at the wrap.
    const t = (i - preRoll) / sampleRate;
    const loopPhase = (t / LOOP_SECONDS) * Math.PI * 2;

    // Global wavey breath + slow stereo sway (integer cycles / loop).
    const breath =
      0.88 +
      0.08 * Math.sin(loopPhase) +
      0.04 * Math.sin(loopPhase * 2 + 0.9) +
      0.025 * Math.sin(loopPhase * 3 + 1.7);
    const drift =
      0.18 * Math.sin(loopPhase + 0.6) +
      0.08 * Math.sin(loopPhase * 2 + 2.1);

    // Equal-power chord lane morph: A → B → A over one loop.
    const morph = 0.5 + 0.5 * Math.sin(loopPhase - Math.PI / 2);
    const laneA = Math.cos((morph * Math.PI) / 2);
    const laneB = Math.sin((morph * Math.PI) / 2);

    // Slow brightness wave (more air mid-swell, darker at rest).
    const bright =
      0.55 +
      0.35 * Math.sin(loopPhase * 2 + 0.4) +
      0.15 * Math.sin(loopPhase + 1.3);

    let sampleL = 0;
    let sampleR = 0;

    for (const v of voices) {
      const laneGain = v.lane === 0 ? laneA : laneB;
      if (laneGain < 0.02) continue;

      const am =
        1 -
        v.amDepth * 0.5 +
        v.amDepth * 0.5 * Math.sin(2 * Math.PI * v.amHz * t + v.amPhase);
      // Raised-cosine swell so voices bloom and recede (evolving, not stuck).
      const swellRaw = Math.sin(2 * Math.PI * v.swellHz * t + v.swellPhase);
      const swell = 1 - v.swellDepth + v.swellDepth * (0.5 + 0.5 * swellRaw);
      const wave =
        1 +
        (v.waveCents / 1200) *
          Math.sin(2 * Math.PI * v.waveHz * t + v.wavePhase);
      const phase = 2 * Math.PI * v.freq * wave * t + v.phase;
      const tone = softPartial(phase) * v.amp * am * swell * laneGain;

      const panL = 0.5 * (1 - v.pan);
      const panR = 0.5 * (1 + v.pan);
      sampleL += tone * panL;
      sampleR += tone * panR;
    }

    // Whisper of filtered air — texture only, never the bed.
    const nL = noiseL();
    const nR = noiseR();
    airL1 += airCoef * (nL - airL1);
    airL2 += airCoef * (airL1 - airL2);
    airR1 += airCoef * (nR - airR1);
    airR2 += airCoef * (airR1 - airR2);
    const airAmt = 0.028 * (0.6 + 0.4 * bright);
    sampleL += airL2 * airAmt;
    sampleR += airR2 * airAmt;

    // Brightness tilt: blend a darker one-pole of the pad with the dry mix.
    // (Applied per-sample via mild attenuation of "presence" — voices already
    // carry most motion; this softens peaks when bright is low.)
    const presence = 0.75 + 0.35 * bright;
    const panL = (1 - drift) * breath * presence;
    const panR = (1 + drift) * breath * presence;
    genL[i] = sampleL * panL;
    genR[i] = sampleR * panR;
  }

  // Soft one-pole lowpass pass with a slow cutoff wave — classic evolving-pad
  // "filter breathe". Timebase is relative to the loop body (after pre-roll).
  const filtL = new Float32Array(genLen);
  const filtR = new Float32Array(genLen);
  let lpL = 0;
  let lpR = 0;
  for (let i = 0; i < genLen; i++) {
    const tLoop = (i - preRoll) / sampleRate;
    const loopPhase = (tLoop / LOOP_SECONDS) * Math.PI * 2;
    // Cutoff wanders ~600–1800 Hz feel via coef (approx).
    const open = 0.5 + 0.5 * Math.sin(loopPhase * 2 + 0.3);
    const coef = 0.012 + 0.038 * open;
    lpL += coef * (genL[i]! - lpL);
    lpR += coef * (genR[i]! - lpR);
    // Mix a little dry highs back in when open — soft shimmer, not hiss.
    const dry = 0.18 * open;
    filtL[i] = lpL * (1 - dry) + genL[i]! * dry;
    filtR[i] = lpR * (1 - dry) + genR[i]! * dry;
  }

  // Overlap-add on the warmed body: blend tail onto head for a true seamless wrap.
  const out = ctx.createBuffer(2, loopLen, sampleRate);
  const L = out.getChannelData(0);
  const R = out.getChannelData(1);
  const body = preRoll;

  for (let i = 0; i < loopLen; i++) {
    if (i < seam) {
      const x = seam === 1 ? 1 : i / (seam - 1);
      const fadeIn = Math.sin((x * Math.PI) / 2);
      const fadeOut = Math.cos((x * Math.PI) / 2);
      L[i] =
        filtL[body + i]! * fadeIn + filtL[body + loopLen + i]! * fadeOut;
      R[i] =
        filtR[body + i]! * fadeIn + filtR[body + loopLen + i]! * fadeOut;
    } else {
      L[i] = filtL[body + i]!;
      R[i] = filtR[body + i]!;
    }
  }

  // Soft normalize — leave headroom; live filter + PAD_GAIN do the rest.
  let peak = 0.0001;
  for (let i = 0; i < loopLen; i++) {
    peak = Math.max(peak, Math.abs(L[i]!), Math.abs(R[i]!));
  }
  const norm = 0.7 / peak;
  for (let i = 0; i < loopLen; i++) {
    L[i]! *= norm;
    R[i]! *= norm;
  }

  return out;
}

function bufferKey(pack: AmbientPadPackId, sampleRate: number): string {
  return `${pack}@${sampleRate}`;
}

function ensureLoopBuffer(
  ctx: AudioContext,
  pack: AmbientPadPackId,
): AudioBuffer {
  const key = bufferKey(pack, ctx.sampleRate);
  const cached = loopBuffers.get(key);
  if (cached) return cached;
  const buf = buildLoopBuffer(ctx, pack);
  loopBuffers.set(key, buf);
  return buf;
}

function buildPad(): void {
  const graph = getUiAudioGraph();
  if (!graph) return;
  const { ctx, master } = graph;
  resumeUiAudio();

  tearDownNodes();

  padGain = ctx.createGain();
  padGain.gain.value = 0.0001;

  // Gentle shelf — hearth/plaza a bit brighter; crt-hum darker.
  filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value =
    activePack === "crt-hum"
      ? 1400
      : activePack === "plaza"
        ? 2800
        : activePack === "arcade-glow"
          ? 2600
          : 2200;
  filter.Q.value = 0.5;

  const buf = ensureLoopBuffer(ctx, activePack);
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
    // Yield so boot / first pad SFX aren't blocked by the ~24s buffer render.
    void Promise.resolve().then(() => {
      if (!running || (padGain && source)) return;
      buildPad();
    });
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

export function getAmbientPadPack(): AmbientPadPackId {
  return activePack;
}

/**
 * Select / preview an ambient pack. Rebuilds the loop when the id changes
 * (fade via tearDown + rise). Idempotent for the same pack while running.
 */
export function setAmbientPadPack(
  pack: AmbientPadPackId | string,
  opts?: { preview?: boolean },
): AmbientPadPackId {
  const next = normalizeAmbientPadPack(pack);
  const changed = next !== activePack;
  activePack = next;
  if (typeof window === "undefined") return next;
  if (!running && !opts?.preview) return next;
  // Preview from Settings should start the bed if the shell hasn't yet.
  if (!running && opts?.preview) {
    startAmbientPad();
    return next;
  }
  if (changed && running) {
    // Rebuild with the new recipe — gain ramps in buildPad.
    void Promise.resolve().then(() => {
      if (!running || activePack !== next) return;
      buildPad();
    });
  }
  return next;
}
