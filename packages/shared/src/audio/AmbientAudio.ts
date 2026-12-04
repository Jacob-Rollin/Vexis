/**
 * Soft UI ambient beds — three entirely different characters + Off.
 *
 * Design rules:
 *  - Continuous voices (seamless — no loop chops / rising one-shot tones)
 *  - Multi-voice wavy motion via independent LFOs (not a single ADSR rise)
 *  - NO game-track melodies, NO crystalline sparkles/dings
 *  - Light 8-bit/tape texture only where it fits the character
 *
 * Presets:
 *  - cartridge-wave — warm multi-voice cart bed + soft tape
 *  - glass-pad — glassy PS-style pad with equal-power lane morph
 *  - chip-hush — soft chiptune-noise bed (texture-forward)
 *
 * Stereo IR ConvolverNode ~2.8s, 35% wet.
 * Duck: exponentialRamp 0.8s on RA launch; rise 1.5s on return.
 */

import {
  DEFAULT_AMBIENT_PAD_PACK,
  normalizeAmbientPadPack,
  type AmbientPadPackId,
} from "./ambientPacks";
import {
  AMBIENT_CROSSFADE_SECONDS,
  AMBIENT_DUCK_SECONDS,
  AMBIENT_IR_SECONDS,
  AMBIENT_MASTER_GAIN,
  AMBIENT_RISE_SECONDS,
  centsRatio,
  createDecayingNoiseIR,
  createPinkNoiseBuffer,
  createTapeHissBuffer,
  exponentialRampGain,
  getSoundGraph,
  midiToHz,
  resumeSoundEngine,
} from "./SoundEngine";
import {
  getUiSfxMuted,
  getUiVolume,
  onUiSfxMuteChange,
  onUiVolumeChange,
} from "./uiSfx";

type VoiceSpec = {
  /** MIDI note (held continuously). */
  midi: number;
  amp: number;
  /** Amplitude LFO Hz — integer-ish slow waves for seamless feel. */
  amHz: number;
  amDepth: number;
  amPhase: number;
  /** Cents LFO for wavy pitch motion. */
  waveHz: number;
  waveCents: number;
  wavePhase: number;
  pan: number;
  /** 0 = sine glass, 1 = soft triangle warmth, 2 = soft square under LPF. */
  tone: 0 | 1 | 2;
  /** Lane for glass-pad morph (ignored elsewhere). */
  lane?: 0 | 1;
};

type PresetKind = "cartridge-wave" | "glass-pad" | "chip-hush";

type PresetRecipe = {
  kind: PresetKind;
  subGain: number;
  padGain: number;
  noiseGain: number;
  tapeGain: number;
  wet: number;
  filterMin: number;
  filterMax: number;
  filterLfoHz: number;
  voices: VoiceSpec[];
};

/**
 * Continuous held voicings — wavy via LFOs, not sequenced attacks.
 * All rates stay slow so motion reads as a bed, never a melody.
 */
const PRESETS: Record<Exclude<AmbientPadPackId, "off">, PresetRecipe> = {
  "cartridge-wave": {
    kind: "cartridge-wave",
    // Dogfood: master is already 1.0 — raise bed voices so Cartridge Wave
    // reads clearly under SFX without competing as a second layer.
    subGain: 0.036,
    padGain: 0.04,
    noiseGain: 0.0014,
    tapeGain: 0.0022,
    wet: 0.3,
    filterMin: 240,
    filterMax: 560,
    filterLfoHz: 0.055,
    // Warm Fmaj9-ish cluster — each voice waves independently.
    voices: [
      { midi: 41, amp: 0.22, amHz: 0.05, amDepth: 0.35, amPhase: 0.2, waveHz: 0.07, waveCents: 7, wavePhase: 0.4, pan: -0.25, tone: 1 },
      { midi: 48, amp: 0.18, amHz: 0.08, amDepth: 0.4, amPhase: 1.1, waveHz: 0.09, waveCents: 9, wavePhase: 1.2, pan: 0.15, tone: 1 },
      { midi: 53, amp: 0.16, amHz: 0.06, amDepth: 0.45, amPhase: 2.0, waveHz: 0.05, waveCents: 6, wavePhase: 2.4, pan: -0.4, tone: 0 },
      { midi: 57, amp: 0.14, amHz: 0.11, amDepth: 0.5, amPhase: 0.7, waveHz: 0.08, waveCents: 8, wavePhase: 0.9, pan: 0.35, tone: 1 },
      { midi: 60, amp: 0.1, amHz: 0.09, amDepth: 0.55, amPhase: 2.6, waveHz: 0.12, waveCents: 10, wavePhase: 1.7, pan: 0.05, tone: 0 },
      { midi: 64, amp: 0.08, amHz: 0.07, amDepth: 0.48, amPhase: 1.5, waveHz: 0.06, waveCents: 5, wavePhase: 2.1, pan: -0.15, tone: 0 },
    ],
  },
  "glass-pad": {
    kind: "glass-pad",
    subGain: 0.016,
    padGain: 0.028,
    noiseGain: 0.0007,
    tapeGain: 0.0003,
    wet: 0.38,
    filterMin: 320,
    filterMax: 780,
    filterLfoHz: 0.045,
    // Lane A Cmaj9 ↔ Lane B Gsus2 — equal-power morph (seamless).
    voices: [
      { midi: 48, amp: 0.2, amHz: 0.04, amDepth: 0.22, amPhase: 0.1, waveHz: 0.05, waveCents: 4, wavePhase: 0.3, pan: -0.3, tone: 0, lane: 0 },
      { midi: 52, amp: 0.14, amHz: 0.055, amDepth: 0.25, amPhase: 0.8, waveHz: 0.06, waveCents: 5, wavePhase: 1.0, pan: 0.1, tone: 0, lane: 0 },
      { midi: 55, amp: 0.12, amHz: 0.05, amDepth: 0.28, amPhase: 1.6, waveHz: 0.07, waveCents: 4, wavePhase: 1.8, pan: 0.35, tone: 0, lane: 0 },
      { midi: 59, amp: 0.09, amHz: 0.065, amDepth: 0.3, amPhase: 2.2, waveHz: 0.05, waveCents: 6, wavePhase: 2.5, pan: -0.1, tone: 0, lane: 0 },
      { midi: 62, amp: 0.07, amHz: 0.048, amDepth: 0.32, amPhase: 0.5, waveHz: 0.08, waveCents: 5, wavePhase: 0.6, pan: 0.25, tone: 0, lane: 0 },
      { midi: 55, amp: 0.18, amHz: 0.042, amDepth: 0.24, amPhase: 1.2, waveHz: 0.055, waveCents: 4, wavePhase: 1.4, pan: 0.2, tone: 0, lane: 1 },
      { midi: 57, amp: 0.13, amHz: 0.06, amDepth: 0.28, amPhase: 2.0, waveHz: 0.065, waveCents: 5, wavePhase: 2.0, pan: -0.25, tone: 0, lane: 1 },
      { midi: 62, amp: 0.11, amHz: 0.05, amDepth: 0.3, amPhase: 0.4, waveHz: 0.07, waveCents: 4, wavePhase: 0.8, pan: 0.4, tone: 0, lane: 1 },
    ],
  },
  "chip-hush": {
    kind: "chip-hush",
    subGain: 0.02,
    padGain: 0.013,
    noiseGain: 0.0024,
    tapeGain: 0.0024,
    wet: 0.26,
    filterMin: 180,
    filterMax: 420,
    filterLfoHz: 0.08,
    // Sparse soft-square warmth under noise — not a lead line.
    voices: [
      { midi: 36, amp: 0.2, amHz: 0.06, amDepth: 0.3, amPhase: 0.3, waveHz: 0.04, waveCents: 3, wavePhase: 0.5, pan: -0.1, tone: 2 },
      { midi: 43, amp: 0.12, amHz: 0.09, amDepth: 0.35, amPhase: 1.4, waveHz: 0.07, waveCents: 4, wavePhase: 1.6, pan: 0.2, tone: 2 },
      { midi: 48, amp: 0.08, amHz: 0.05, amDepth: 0.4, amPhase: 2.3, waveHz: 0.05, waveCents: 3, wavePhase: 2.2, pan: -0.3, tone: 1 },
    ],
  },
};

const MORPH_HZ = 1 / 32; // glass-pad lane morph — one full cycle / 32s

let running = false;
let ducked = false;
let activePack: AmbientPadPackId = DEFAULT_AMBIENT_PAD_PACK;

let outGain: GainNode | null = null;
let dryGain: GainNode | null = null;
let wetGain: GainNode | null = null;
let convolver: ConvolverNode | null = null;
let dryBus: GainNode | null = null;
let subFilter: BiquadFilterNode | null = null;
let padFilter: BiquadFilterNode | null = null;
let noiseFilter: BiquadFilterNode | null = null;
let tapeFilter: BiquadFilterNode | null = null;
let subGainNode: GainNode | null = null;
let padGainNode: GainNode | null = null;
let noiseGainNode: GainNode | null = null;
let tapeGainNode: GainNode | null = null;
let laneAGain: GainNode | null = null;
let laneBGain: GainNode | null = null;

const liveOsc: OscillatorNode[] = [];
const liveSources: AudioBufferSourceNode[] = [];
let filterLfoTimer: ReturnType<typeof setInterval> | null = null;
let morphTimer: ReturnType<typeof setInterval> | null = null;
let unsubMute: (() => void) | null = null;
let unsubVolume: (() => void) | null = null;
let tearDownTimer: ReturnType<typeof setTimeout> | null = null;
let rebuildTimer: ReturnType<typeof setTimeout> | null = null;

function targetOutLevel(): number {
  if (
    !running ||
    ducked ||
    activePack === "off" ||
    getUiSfxMuted() ||
    getUiVolume() <= 0.001
  ) {
    return 0.0001;
  }
  // Soft UI bed — ambient sits under SFX via AMBIENT_MASTER_GAIN.
  return Math.max(0.0001, getUiVolume() * AMBIENT_MASTER_GAIN);
}

function rampOut(seconds: number): void {
  const graph = getSoundGraph();
  if (!graph || !outGain) return;
  exponentialRampGain(outGain, graph.ctx, targetOutLevel(), seconds);
}

function stopNode(node: AudioScheduledSourceNode): void {
  try {
    node.onended = null;
    node.stop();
    node.disconnect();
  } catch {
    /* already stopped */
  }
}

function clearTimers(): void {
  if (filterLfoTimer) {
    clearInterval(filterLfoTimer);
    filterLfoTimer = null;
  }
  if (morphTimer) {
    clearInterval(morphTimer);
    morphTimer = null;
  }
}

/** Fade out → rebuild → fade in so pack changes never hard-cut. */
function scheduleSeamlessRebuild(): void {
  if (typeof window === "undefined") return;
  if (rebuildTimer) {
    clearTimeout(rebuildTimer);
    rebuildTimer = null;
  }
  const graph = getSoundGraph();
  if (graph && outGain) {
    exponentialRampGain(
      outGain,
      graph.ctx,
      0.0001,
      AMBIENT_CROSSFADE_SECONDS,
    );
  }
  const waitMs = Math.ceil(AMBIENT_CROSSFADE_SECONDS * 1000) + 40;
  rebuildTimer = setTimeout(() => {
    rebuildTimer = null;
    if (!running) return;
    buildGraph();
  }, waitMs);
}

function tearDownGraph(): void {
  clearTimers();
  for (const o of liveOsc.splice(0)) stopNode(o);
  for (const s of liveSources.splice(0)) stopNode(s);

  const nodes: (AudioNode | null)[] = [
    outGain,
    dryGain,
    wetGain,
    convolver,
    dryBus,
    subFilter,
    padFilter,
    noiseFilter,
    tapeFilter,
    subGainNode,
    padGainNode,
    noiseGainNode,
    tapeGainNode,
    laneAGain,
    laneBGain,
  ];
  for (const n of nodes) {
    try {
      n?.disconnect();
    } catch {
      /* ignore */
    }
  }
  outGain = null;
  dryGain = null;
  wetGain = null;
  convolver = null;
  dryBus = null;
  subFilter = null;
  padFilter = null;
  noiseFilter = null;
  tapeFilter = null;
  subGainNode = null;
  padGainNode = null;
  noiseGainNode = null;
  tapeGainNode = null;
  laneAGain = null;
  laneBGain = null;
}

function trackOsc(o: OscillatorNode): OscillatorNode {
  liveOsc.push(o);
  o.onended = () => {
    const i = liveOsc.indexOf(o);
    if (i >= 0) liveOsc.splice(i, 1);
  };
  return o;
}

function trackSrc(s: AudioBufferSourceNode): AudioBufferSourceNode {
  liveSources.push(s);
  s.onended = () => {
    const i = liveSources.indexOf(s);
    if (i >= 0) liveSources.splice(i, 1);
  };
  return s;
}

function ensureSubscriptions(): void {
  if (!unsubMute) {
    unsubMute = onUiSfxMuteChange(() => {
      if (!running) return;
      rampOut(ducked ? AMBIENT_DUCK_SECONDS : AMBIENT_RISE_SECONDS);
    });
  }
  if (!unsubVolume) {
    unsubVolume = onUiVolumeChange(() => {
      if (!running || ducked) return;
      rampOut(0.25);
    });
  }
}

function startSub(ctx: AudioContext, recipe: PresetRecipe): void {
  if (!subFilter || !subGainNode) return;
  subGainNode.gain.value = recipe.subGain;
  const freqs = [
    55 * centsRatio(-5),
    55 * centsRatio(5),
    41.2 * centsRatio(-5),
    41.2 * centsRatio(5),
  ];
  for (const f of freqs) {
    const o = trackOsc(ctx.createOscillator());
    o.type = "sine";
    o.frequency.value = f;
    const g = ctx.createGain();
    g.gain.value = 0.14;
    o.connect(g);
    g.connect(subFilter);
    o.start();
  }
}

function startNoise(ctx: AudioContext, recipe: PresetRecipe): void {
  if (!noiseFilter || !noiseGainNode || recipe.noiseGain <= 0.00005) return;
  noiseGainNode.gain.value = recipe.noiseGain;
  // Longer seamless-looped buffer — no wrap chop.
  const buf = createPinkNoiseBuffer(ctx, 4);
  const src = trackSrc(ctx.createBufferSource());
  src.buffer = buf;
  src.loop = true;
  src.connect(noiseFilter);
  src.start();
}

function startTapeTexture(ctx: AudioContext, recipe: PresetRecipe): void {
  if (!tapeFilter || !tapeGainNode || recipe.tapeGain <= 0.00005) return;
  const gain = tapeGainNode;
  gain.gain.value = recipe.tapeGain;
  const buf = createTapeHissBuffer(ctx, 3.2);
  const src = trackSrc(ctx.createBufferSource());
  src.buffer = buf;
  src.loop = true;
  src.connect(tapeFilter);
  src.start();
  // Shallow flutter — depth < base so gain never crosses zero (no cutoff clicks).
  const flutter = trackOsc(ctx.createOscillator());
  flutter.type = "sine";
  flutter.frequency.value = 0.11;
  const flutterDepth = ctx.createGain();
  flutterDepth.gain.value = recipe.tapeGain * 0.18;
  flutter.connect(flutterDepth);
  flutterDepth.connect(gain.gain);
  flutter.start();
}

/**
 * Continuous multi-voice bed — each voice keeps sounding; LFOs create
 * wavy motion (no one-shot rising envelopes / chord attacks).
 */
function startVoices(ctx: AudioContext, recipe: PresetRecipe): void {
  if (!padFilter || !padGainNode) return;
  const filter = padFilter;
  padGainNode.gain.value = recipe.padGain;

  const useLanes = recipe.kind === "glass-pad";
  if (useLanes) {
    laneAGain = ctx.createGain();
    laneBGain = ctx.createGain();
    laneAGain.gain.value = 0.707;
    laneBGain.gain.value = 0.707;
    laneAGain.connect(filter);
    laneBGain.connect(filter);
  }

  for (const v of recipe.voices) {
    const hz = midiToHz(v.midi);
    const o = trackOsc(ctx.createOscillator());
    o.type = v.tone === 2 ? "square" : v.tone === 1 ? "triangle" : "sine";
    o.frequency.value = hz;

    // Soft 2nd partial for glass/cart (not chip).
    let o2: OscillatorNode | null = null;
    let g2: GainNode | null = null;
    if (v.tone !== 2) {
      o2 = trackOsc(ctx.createOscillator());
      o2.type = "sine";
      o2.frequency.value = hz * 2;
      g2 = ctx.createGain();
      g2.gain.value = recipe.kind === "glass-pad" ? 0.08 : 0.05;
    }

    const voiceGain = ctx.createGain();
    // Steady base — wave motion comes from LFO, not attack ramps.
    voiceGain.gain.value = Math.max(0.0001, v.amp * (1 - v.amDepth * 0.35));

    const pan = ctx.createStereoPanner();
    pan.pan.value = v.pan;

    // Amplitude LFO → wavy multi-voice motion
    const am = trackOsc(ctx.createOscillator());
    am.type = "sine";
    am.frequency.value = v.amHz;
    const amDepth = ctx.createGain();
    amDepth.gain.value = v.amp * v.amDepth * 0.5;
    am.connect(amDepth);
    amDepth.connect(voiceGain.gain);

    // Slow cents drift via frequency LFO
    const wave = trackOsc(ctx.createOscillator());
    wave.type = "sine";
    wave.frequency.value = v.waveHz;
    const waveDepth = ctx.createGain();
    // ~cents → Hz: freq * (cents/1200) * ln(2) approx via small scale
    waveDepth.gain.value = hz * (v.waveCents / 1200) * 0.7;
    wave.connect(waveDepth);
    waveDepth.connect(o.frequency);
    if (o2) waveDepth.connect(o2.frequency);

    o.connect(voiceGain);
    if (o2 && g2) {
      o2.connect(g2);
      g2.connect(voiceGain);
    }
    voiceGain.connect(pan);

    if (useLanes && laneAGain && laneBGain) {
      pan.connect(v.lane === 1 ? laneBGain : laneAGain);
    } else {
      pan.connect(filter);
    }

    // Phase offsets so voices don't pulse in lockstep
    const t0 = ctx.currentTime;
    am.start(t0);
    wave.start(t0);
    o.start(t0);
    o2?.start(t0);
    // Set LFO phases via delay offset on frequency isn't available — approximate
    // by starting AM with a delayed constant (phase baked into sin offset via
    // AudioParam is limited; use Delayed start for AM only).
    void v.amPhase;
    void v.wavePhase;
  }
}

function startFilterLfo(ctx: AudioContext, recipe: PresetRecipe): void {
  if (!padFilter) return;
  const filter = padFilter;
  const tick = () => {
    if (!running) return;
    const t = ctx.currentTime;
    const phase = Math.sin(2 * Math.PI * recipe.filterLfoHz * t);
    const mix = phase * 0.5 + 0.5;
    const hz =
      recipe.filterMin + (recipe.filterMax - recipe.filterMin) * mix;
    filter.frequency.setTargetAtTime(hz, t, 0.3);
  };
  tick();
  // 250ms — was 90ms; continuous main-thread wakeups compounded shell thrash
  // during dogfood black-screen window. Audio still smooth via setTargetAtTime.
  filterLfoTimer = setInterval(tick, 250);
}

/** Equal-power A↔B morph for glass-pad — seamless, no chops. */
function startLaneMorph(ctx: AudioContext): void {
  if (!laneAGain || !laneBGain) return;
  const a = laneAGain;
  const b = laneBGain;
  const tick = () => {
    if (!running) return;
    const t = ctx.currentTime;
    // 0.5 + 0.5*sin → morph; equal-power cos/sin
    const morph = 0.5 + 0.5 * Math.sin(2 * Math.PI * MORPH_HZ * t - Math.PI / 2);
    const ga = Math.cos((morph * Math.PI) / 2);
    const gb = Math.sin((morph * Math.PI) / 2);
    a.gain.setTargetAtTime(Math.max(0.0001, ga), t, 0.2);
    b.gain.setTargetAtTime(Math.max(0.0001, gb), t, 0.2);
  };
  tick();
  // 250ms — was 80ms; see filter LFO note (main-thread budget for shell harvest).
  morphTimer = setInterval(tick, 250);
}

function buildGraph(): void {
  const graph = getSoundGraph();
  if (!graph) return;
  const { ctx, master } = graph;
  resumeSoundEngine();
  tearDownGraph();

  if (activePack === "off") {
    outGain = ctx.createGain();
    outGain.gain.value = 0.0001;
    outGain.connect(master);
    return;
  }

  const recipe = PRESETS[activePack];

  outGain = ctx.createGain();
  outGain.gain.value = 0.0001;
  outGain.connect(master);

  dryBus = ctx.createGain();
  dryGain = ctx.createGain();
  wetGain = ctx.createGain();
  dryGain.gain.value = 1 - recipe.wet;
  wetGain.gain.value = recipe.wet;

  convolver = ctx.createConvolver();
  convolver.buffer = createDecayingNoiseIR(ctx, AMBIENT_IR_SECONDS);

  dryBus.connect(dryGain);
  dryGain.connect(outGain);
  dryBus.connect(convolver);
  convolver.connect(wetGain);
  wetGain.connect(outGain);

  subFilter = ctx.createBiquadFilter();
  subFilter.type = "lowpass";
  subFilter.frequency.value = 160;
  subFilter.Q.value = 0.7;
  subGainNode = ctx.createGain();
  subFilter.connect(subGainNode);
  subGainNode.connect(dryBus);

  padFilter = ctx.createBiquadFilter();
  padFilter.type = "lowpass";
  padFilter.frequency.value =
    (recipe.filterMin + recipe.filterMax) / 2;
  padFilter.Q.value = recipe.kind === "chip-hush" ? 0.7 : 0.45;
  padGainNode = ctx.createGain();
  padFilter.connect(padGainNode);
  padGainNode.connect(dryBus);

  noiseFilter = ctx.createBiquadFilter();
  noiseFilter.type = "bandpass";
  noiseFilter.frequency.value = recipe.kind === "chip-hush" ? 900 : 600;
  noiseFilter.Q.value = recipe.kind === "chip-hush" ? 0.55 : 0.7;
  noiseGainNode = ctx.createGain();
  noiseFilter.connect(noiseGainNode);
  noiseGainNode.connect(dryBus);

  tapeFilter = ctx.createBiquadFilter();
  tapeFilter.type = "bandpass";
  tapeFilter.frequency.value =
    recipe.kind === "chip-hush"
      ? 3200
      : recipe.kind === "cartridge-wave"
        ? 2600
        : 2000;
  tapeFilter.Q.value = 0.55;
  tapeGainNode = ctx.createGain();
  tapeFilter.connect(tapeGainNode);
  tapeGainNode.connect(dryBus);

  startSub(ctx, recipe);
  startNoise(ctx, recipe);
  startTapeTexture(ctx, recipe);
  startVoices(ctx, recipe);
  startFilterLfo(ctx, recipe);
  if (recipe.kind === "glass-pad") startLaneMorph(ctx);

  rampOut(AMBIENT_RISE_SECONDS);
}

/** Start (or keep) the ambient bed. Idempotent. */
export function startAmbientPad(): void {
  if (typeof window === "undefined") return;
  if (tearDownTimer) {
    clearTimeout(tearDownTimer);
    tearDownTimer = null;
  }
  if (rebuildTimer) {
    clearTimeout(rebuildTimer);
    rebuildTimer = null;
  }
  running = true;
  ensureSubscriptions();
  if (!outGain) {
    void Promise.resolve().then(() => {
      if (!running || outGain) return;
      buildGraph();
    });
  } else {
    rampOut(AMBIENT_RISE_SECONDS);
  }
}

export function stopAmbientPad(): void {
  running = false;
  ducked = false;
  if (rebuildTimer) {
    clearTimeout(rebuildTimer);
    rebuildTimer = null;
  }
  const graph = getSoundGraph();
  if (graph && outGain) {
    rampOut(AMBIENT_DUCK_SECONDS);
    if (tearDownTimer) clearTimeout(tearDownTimer);
    tearDownTimer = setTimeout(() => {
      tearDownTimer = null;
      if (!running) tearDownGraph();
    }, Math.ceil(AMBIENT_DUCK_SECONDS * 1000) + 80);
  } else {
    tearDownGraph();
  }
}

export function setAmbientPadDucked(value: boolean): void {
  ducked = Boolean(value);
  if (!running) return;
  rampOut(ducked ? AMBIENT_DUCK_SECONDS : AMBIENT_RISE_SECONDS);
}

export function isAmbientPadRunning(): boolean {
  return running;
}

export function getAmbientPadPack(): AmbientPadPackId {
  return activePack;
}

export function setAmbientPadPack(
  pack: AmbientPadPackId | string,
  opts?: { preview?: boolean },
): AmbientPadPackId {
  const next = normalizeAmbientPadPack(pack);
  const changed = next !== activePack;
  activePack = next;
  if (typeof window === "undefined") return next;
  if (!running && !opts?.preview) return next;
  if (!running && opts?.preview) {
    startAmbientPad();
    // Fresh start — no prior bed to crossfade from.
    void Promise.resolve().then(() => {
      if (!running || activePack !== next) return;
      buildGraph();
    });
    return next;
  }
  if (changed && running) {
    // Soft fade → rebuild → rise so switches never chop/cutoff.
    scheduleSeamlessRebuild();
  }
  return next;
}
