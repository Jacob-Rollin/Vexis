/**
 * Low-volume ambient menu pad for the console shell / library.
 * Shares mute + volume with UI SFX / boot via `uiSfx` bus.
 * Ducks to silence on game launch; fades back when returning to the shell.
 *
 * Loop hygiene: frequency automation is finite. After each cycle we stop the
 * oscillators, tear them down, and rebuild with a short gain crossfade so the
 * pad never sits on a stale ramp (which caused a constant buzz after loop 1).
 */

import {
  getUiAudioGraph,
  getUiSfxMuted,
  getUiVolume,
  onUiSfxMuteChange,
  onUiVolumeChange,
  resumeUiAudio,
} from "./uiSfx";

const PAD_GAIN = 0.045;
const DUCK_SECONDS = 0.45;
const RISE_SECONDS = 0.85;
/** One soft drift cycle before rebuild (must match frequency ramps below). */
const LOOP_SECONDS = 24;
const CROSSFADE_OUT = 0.35;

let running = false;
let ducked = false;
let padGain: GainNode | null = null;
let oscillators: OscillatorNode[] = [];
let unsubMute: (() => void) | null = null;
let unsubVolume: (() => void) | null = null;
let loopTimer: ReturnType<typeof setTimeout> | null = null;
let rebuilding = false;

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
  padGain.gain.cancelScheduledValues(t);
  padGain.gain.setValueAtTime(Math.max(0.0001, padGain.gain.value), t);
  padGain.gain.exponentialRampToValueAtTime(level, t + Math.max(0.05, seconds));
}

function clearLoopTimer(): void {
  if (loopTimer != null) {
    clearTimeout(loopTimer);
    loopTimer = null;
  }
}

function tearDownNodes(): void {
  clearLoopTimer();
  for (const o of oscillators) {
    try {
      o.stop();
      o.disconnect();
    } catch {
      /* already stopped */
    }
  }
  oscillators = [];
  if (padGain) {
    try {
      padGain.disconnect();
    } catch {
      /* ignore */
    }
  }
  padGain = null;
}

function scheduleLoopRestart(): void {
  clearLoopTimer();
  if (!running) return;
  loopTimer = setTimeout(() => {
    loopTimer = null;
    if (!running || rebuilding) return;
    void restartPadCycle();
  }, Math.ceil(LOOP_SECONDS * 1000));
}

async function restartPadCycle(): Promise<void> {
  if (!running || rebuilding) return;
  rebuilding = true;
  try {
    const graph = getUiAudioGraph();
    if (graph && padGain) {
      const t = graph.ctx.currentTime;
      padGain.gain.cancelScheduledValues(t);
      padGain.gain.setValueAtTime(Math.max(0.0001, padGain.gain.value), t);
      padGain.gain.exponentialRampToValueAtTime(0.0001, t + CROSSFADE_OUT);
      await new Promise((r) => setTimeout(r, Math.ceil(CROSSFADE_OUT * 1000) + 20));
    }
    if (!running) return;
    // Hard stop so oscillators never free-run past their automation window.
    for (const o of oscillators) {
      try {
        o.stop();
        o.disconnect();
      } catch {
        /* ignore */
      }
    }
    oscillators = [];
    if (padGain) {
      try {
        padGain.disconnect();
      } catch {
        /* ignore */
      }
      padGain = null;
    }
    buildPad();
  } finally {
    rebuilding = false;
  }
}

function buildPad(): void {
  const graph = getUiAudioGraph();
  if (!graph) return;
  const { ctx, master } = graph;
  resumeUiAudio();

  clearLoopTimer();

  padGain = ctx.createGain();
  padGain.gain.value = 0.0001;
  padGain.connect(master);

  // Soft two-note bed + slow detuned shimmer (no samples).
  const voices: { freq: number; type: OscillatorType; gain: number }[] = [
    { freq: 110, type: "sine", gain: 0.55 },
    { freq: 164.8, type: "sine", gain: 0.35 },
    { freq: 220.2, type: "triangle", gain: 0.18 },
  ];

  const t0 = ctx.currentTime + 0.01;
  for (const v of voices) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = v.type;
    o.frequency.setValueAtTime(v.freq, t0);
    // Gentle drift for one cycle only — restartPadCycle rebuilds before stale.
    o.frequency.linearRampToValueAtTime(v.freq * 1.008, t0 + 8);
    o.frequency.linearRampToValueAtTime(v.freq * 0.995, t0 + 16);
    o.frequency.linearRampToValueAtTime(v.freq, t0 + LOOP_SECONDS);
    g.gain.value = v.gain;
    o.connect(g);
    g.connect(padGain);
    o.start(t0);
    // Stop slightly after the scheduled restart so we never leave a free-run osc.
    try {
      o.stop(t0 + LOOP_SECONDS + 0.5);
    } catch {
      /* ignore */
    }
    oscillators.push(o);
  }

  rampPad(RISE_SECONDS);
  scheduleLoopRestart();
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
      rampPad(0.2);
    });
  }
}

/** Start (or keep) the ambient menu pad. Idempotent. */
export function startAmbientPad(): void {
  if (typeof window === "undefined") return;
  running = true;
  ensureSubscriptions();
  if (!padGain || oscillators.length === 0) {
    buildPad();
  } else {
    rampPad(RISE_SECONDS);
    if (loopTimer == null) scheduleLoopRestart();
  }
}

/** Stop and dispose the pad (shell unmount). */
export function stopAmbientPad(): void {
  running = false;
  ducked = false;
  rebuilding = false;
  clearLoopTimer();
  const graph = getUiAudioGraph();
  if (graph && padGain) {
    const t = graph.ctx.currentTime;
    padGain.gain.cancelScheduledValues(t);
    padGain.gain.setValueAtTime(Math.max(0.0001, padGain.gain.value), t);
    padGain.gain.exponentialRampToValueAtTime(0.0001, t + DUCK_SECONDS);
    window.setTimeout(() => {
      if (!running) tearDownNodes();
    }, Math.ceil(DUCK_SECONDS * 1000) + 40);
  } else {
    tearDownNodes();
  }
}

/**
 * Duck pad to silence (game launch) or restore (return to shell).
 * Does not stop the graph — keeps oscillators warm for a clean fade-in.
 */
export function setAmbientPadDucked(value: boolean): void {
  ducked = Boolean(value);
  if (!running) return;
  rampPad(ducked ? DUCK_SECONDS : RISE_SECONDS);
}

export function isAmbientPadRunning(): boolean {
  return running;
}
