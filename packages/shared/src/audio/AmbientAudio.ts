/**
 * PS5 / Switch-style menu ambient — live Web Audio graph.
 * Soft lush UI bed (Exspirare Dreamy Loop direction) — NO game-track
 * melodies, NO crystalline sparkles/dings.
 *
 * Layers (32s cycle):
 *  1. Sub-bass drone 55 / 41.2 Hz ±5¢ → 160 Hz LPF (quiet bed)
 *  2. Lush glass pad maj9 / sus2 (C3–B4), long atk/rel, gentle pans,
 *     0.07 Hz LFO on LPF ~220–620 Hz
 *  3. Whisper pink noise BP @600 Hz Q0.7 (very low gain)
 *  4. Optional understated 8-bit/tape hiss (texture only — never melodic)
 *
 * Stereo IR ConvolverNode ~2.8s decaying noise, 35% wet.
 * Duck: exponentialRamp 0.8s on RA launch; rise 1.5s on return.
 */

import {
  DEFAULT_AMBIENT_PAD_PACK,
  normalizeAmbientPadPack,
  type AmbientPadPackId,
} from "./ambientPacks";
import {
  AMBIENT_CYCLE_SECONDS,
  AMBIENT_DRY,
  AMBIENT_DUCK_SECONDS,
  AMBIENT_IR_SECONDS,
  AMBIENT_RISE_SECONDS,
  AMBIENT_WET,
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

type PresetRecipe = {
  subGain: number;
  padGain: number;
  noiseGain: number;
  /** Soft 8-bit/tape hiss gain — texture only, never melodic. */
  tapeGain: number;
  /** Filter LFO center bias 0–1 (higher = brighter). */
  brightBias: number;
  /** Chord roots as MIDI (C3=48 …). */
  chords: number[][];
};

const PRESETS: Record<Exclude<AmbientPadPackId, "off">, PresetRecipe> = {
  "obsidian-drift": {
    subGain: 0.032,
    padGain: 0.038,
    noiseGain: 0.0018,
    tapeGain: 0.0012,
    brightBias: 0.28,
    // Pad wash only (maj9/sus2 beds) — not a lead melody.
    chords: [
      [48, 52, 55, 59, 62], // C3 E3 G3 B3 D4
      [55, 57, 62], // G3 A3 D4 sus2
      [53, 57, 60, 64, 67], // F3 A3 C4 E4 G4
      [52, 54, 59], // E3 F#3 B3 sus2
    ],
  },
  "midnight-cartridge": {
    subGain: 0.026,
    padGain: 0.042,
    noiseGain: 0.0016,
    tapeGain: 0.002,
    brightBias: 0.4,
    // Slightly warmer cart tape; still pad wash only.
    chords: [
      [53, 57, 60, 64, 67], // F3 A3 C4 E4 G4
      [48, 50, 55], // C3 D3 G3 sus2
      [57, 61, 64, 68], // A3 C#4 E4 G#4
      [55, 59, 62, 66, 69], // G3 B3 D4 F#4 A4
    ],
  },
};

/** Longer envelopes → overlapping lush wash (Dreamy Loop direction). */
const PAD_ATTACK = 5.2;
const PAD_RELEASE = 7.0;
const FILTER_LFO_HZ = 0.07;
const FILTER_MIN = 220;
const FILTER_MAX = 620;

let running = false;
let ducked = false;
let activePack: AmbientPadPackId = DEFAULT_AMBIENT_PAD_PACK;

let outGain: GainNode | null = null;
let dryGain: GainNode | null = null;
let wetGain: GainNode | null = null;
let convolver: ConvolverNode | null = null;
let dryBus: GainNode | null = null;
let wetBus: GainNode | null = null;
let subFilter: BiquadFilterNode | null = null;
let padFilter: BiquadFilterNode | null = null;
let noiseFilter: BiquadFilterNode | null = null;
let tapeFilter: BiquadFilterNode | null = null;
let subGainNode: GainNode | null = null;
let padGainNode: GainNode | null = null;
let noiseGainNode: GainNode | null = null;
let tapeGainNode: GainNode | null = null;

const liveOsc: OscillatorNode[] = [];
const liveSources: AudioBufferSourceNode[] = [];
let padTimer: ReturnType<typeof setTimeout> | null = null;
let filterLfoTimer: ReturnType<typeof setInterval> | null = null;
let unsubMute: (() => void) | null = null;
let unsubVolume: (() => void) | null = null;
let tearDownTimer: ReturnType<typeof setTimeout> | null = null;
let cycleEpoch = 0;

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
  return Math.max(0.0001, getUiVolume());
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
  if (padTimer) {
    clearTimeout(padTimer);
    padTimer = null;
  }
  if (filterLfoTimer) {
    clearInterval(filterLfoTimer);
    filterLfoTimer = null;
  }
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
    wetBus,
    subFilter,
    padFilter,
    noiseFilter,
    tapeFilter,
    subGainNode,
    padGainNode,
    noiseGainNode,
    tapeGainNode,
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
  wetBus = null;
  subFilter = null;
  padFilter = null;
  noiseFilter = null;
  tapeFilter = null;
  subGainNode = null;
  padGainNode = null;
  noiseGainNode = null;
  tapeGainNode = null;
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
    g.gain.value = 0.16;
    o.connect(g);
    g.connect(subFilter);
    o.start();
  }
}

function startNoise(ctx: AudioContext, recipe: PresetRecipe): void {
  if (!noiseFilter || !noiseGainNode) return;
  noiseGainNode.gain.value = recipe.noiseGain;
  const buf = createPinkNoiseBuffer(ctx, 2.5);
  const src = trackSrc(ctx.createBufferSource());
  src.buffer = buf;
  src.loop = true;
  src.connect(noiseFilter);
  src.start();
}

/** Understated 8-bit/tape hiss — texture only, never melodic. */
function startTapeTexture(ctx: AudioContext, recipe: PresetRecipe): void {
  if (!tapeFilter || !tapeGainNode || recipe.tapeGain <= 0.00005) return;
  tapeGainNode.gain.value = recipe.tapeGain;
  const buf = createTapeHissBuffer(ctx, 1.6);
  const src = trackSrc(ctx.createBufferSource());
  src.buffer = buf;
  src.loop = true;
  src.connect(tapeFilter);
  src.start();
  // Gentle flutter so it reads as tape, not static.
  const flutter = trackOsc(ctx.createOscillator());
  flutter.type = "sine";
  flutter.frequency.value = 0.11;
  const flutterGain = ctx.createGain();
  flutterGain.gain.value = recipe.tapeGain * 0.35;
  flutter.connect(flutterGain);
  flutterGain.connect(tapeGainNode.gain);
  flutter.start();
}

function playPadChord(
  ctx: AudioContext,
  recipe: PresetRecipe,
  chord: number[],
  when: number,
): void {
  if (!padFilter || !padGainNode) return;
  // Capture locals — forEach callback does not narrow module-level nullables.
  const filter = padFilter;
  const n = Math.max(1, chord.length);
  chord.forEach((midi, i) => {
    const hz = midiToHz(midi);
    if (hz < midiToHz(48) - 1 || hz > midiToHz(71) + 1) return;
    const o = trackOsc(ctx.createOscillator());
    o.type = "sine";
    o.frequency.value = hz;
    // Soft 2nd partial for glass
    const o2 = trackOsc(ctx.createOscillator());
    o2.type = "sine";
    o2.frequency.value = hz * 2;

    const g = ctx.createGain();
    const pan = ctx.createStereoPanner();
    // Narrower pans — soft stereo bloom, not hard L/R.
    pan.pan.value = -0.32 + (i / Math.max(1, n - 1)) * 0.64;

    const peak = (0.42 / n) * (i === 0 ? 1.0 : 0.78);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(peak, when + PAD_ATTACK);
    // Long hold so chords overlap into a continuous lush bed.
    const hold = Math.max(
      3.5,
      AMBIENT_CYCLE_SECONDS / recipe.chords.length + 1.5,
    );
    g.gain.setValueAtTime(peak, when + PAD_ATTACK + hold);
    g.gain.exponentialRampToValueAtTime(
      0.0001,
      when + PAD_ATTACK + hold + PAD_RELEASE,
    );

    const g2 = ctx.createGain();
    g2.gain.value = 0.055; // quieter 2nd partial — glass, not chime

    o.connect(g);
    o2.connect(g2);
    g2.connect(g);
    g.connect(pan);
    pan.connect(filter);

    o.start(when);
    o2.start(when);
    const stopAt = when + PAD_ATTACK + hold + PAD_RELEASE + 0.05;
    o.stop(stopAt);
    o2.stop(stopAt);
  });
}

function schedulePadCycle(ctx: AudioContext, recipe: PresetRecipe, epoch: number): void {
  if (!running || activePack === "off" || epoch !== cycleEpoch) return;
  const t0 = ctx.currentTime + 0.05;
  const step = AMBIENT_CYCLE_SECONDS / recipe.chords.length;
  recipe.chords.forEach((chord, i) => {
    playPadChord(ctx, recipe, chord, t0 + i * step);
  });
  padTimer = setTimeout(
    () => schedulePadCycle(ctx, recipe, epoch),
    AMBIENT_CYCLE_SECONDS * 1000,
  );
}

function startFilterLfo(ctx: AudioContext, recipe: PresetRecipe): void {
  if (!padFilter) return;
  const tick = () => {
    if (!padFilter || !running) return;
    const t = ctx.currentTime;
    const phase = Math.sin(2 * Math.PI * FILTER_LFO_HZ * t);
    const skewed = phase * 0.5 + 0.5;
    const mix = skewed * (0.65 + 0.35 * recipe.brightBias);
    const hz = FILTER_MIN + (FILTER_MAX - FILTER_MIN) * mix;
    padFilter.frequency.setTargetAtTime(hz, t, 0.25);
  };
  tick();
  filterLfoTimer = setInterval(tick, 80);
}

function buildGraph(): void {
  const graph = getSoundGraph();
  if (!graph) return;
  const { ctx, master } = graph;
  resumeSoundEngine();
  tearDownGraph();
  cycleEpoch += 1;
  const epoch = cycleEpoch;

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
  wetBus = ctx.createGain();
  dryGain = ctx.createGain();
  wetGain = ctx.createGain();
  dryGain.gain.value = AMBIENT_DRY;
  wetGain.gain.value = AMBIENT_WET;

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
    FILTER_MIN + (FILTER_MAX - FILTER_MIN) * recipe.brightBias;
  padFilter.Q.value = 0.45;
  padGainNode = ctx.createGain();
  padGainNode.gain.value = recipe.padGain;
  padFilter.connect(padGainNode);
  padGainNode.connect(dryBus);

  noiseFilter = ctx.createBiquadFilter();
  noiseFilter.type = "bandpass";
  noiseFilter.frequency.value = 600;
  noiseFilter.Q.value = 0.7;
  noiseGainNode = ctx.createGain();
  noiseFilter.connect(noiseGainNode);
  noiseGainNode.connect(dryBus);

  tapeFilter = ctx.createBiquadFilter();
  tapeFilter.type = "bandpass";
  // Soft cart hiss band — audible as warmth, not grit.
  tapeFilter.frequency.value = activePack === "midnight-cartridge" ? 2800 : 2200;
  tapeFilter.Q.value = 0.55;
  tapeGainNode = ctx.createGain();
  tapeFilter.connect(tapeGainNode);
  tapeGainNode.connect(dryBus);

  startSub(ctx, recipe);
  startNoise(ctx, recipe);
  startTapeTexture(ctx, recipe);
  startFilterLfo(ctx, recipe);
  schedulePadCycle(ctx, recipe, epoch);

  rampOut(AMBIENT_RISE_SECONDS);
}

/** Start (or keep) the ambient bed. Idempotent. */
export function startAmbientPad(): void {
  if (typeof window === "undefined") return;
  if (tearDownTimer) {
    clearTimeout(tearDownTimer);
    tearDownTimer = null;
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
    // startAmbientPad may no-op rebuild if outGain null — force recipe
    void Promise.resolve().then(() => {
      if (activePack !== next) return;
      buildGraph();
    });
    return next;
  }
  if (changed && running) {
    void Promise.resolve().then(() => {
      if (!running || activePack !== next) return;
      buildGraph();
    });
  }
  return next;
}
