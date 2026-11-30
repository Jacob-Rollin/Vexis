/**
 * Sound A — soft power hum + chime mix (skins 1+2).
 * Prefers bundled WAV; falls back to Web Audio synth.
 */

import { assetUrl } from "./assets";

let sharedCtx: AudioContext | null = null;
let sharedMaster: GainNode | null = null;
let sfxBuffer: AudioBuffer | null = null;
let sfxLoad: Promise<AudioBuffer | null> | null = null;
let activeSrc: AudioBufferSourceNode | null = null;

function getCtx(): AudioContext | null {
  const AC =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AC) return null;
  if (!sharedCtx) {
    sharedCtx = new AC();
    sharedMaster = sharedCtx.createGain();
    sharedMaster.gain.value = 0.62;
    sharedMaster.connect(sharedCtx.destination);
  }
  return sharedCtx;
}

async function resumeCtx(ctx: AudioContext): Promise<void> {
  if (ctx.state === "suspended") {
    try {
      await ctx.resume();
    } catch {
      /* autoplay policy — ignore */
    }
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
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g);
  g.connect(master);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

function playSynth(ctx: AudioContext, master: GainNode): void {
  const t = ctx.currentTime + 0.04;
  tone(ctx, master, 55, t, 1.9, "sine", 0.08);
  tone(ctx, master, 110, t + 0.05, 1.7, "sine", 0.05);
  tone(ctx, master, 660, t + 0.35, 0.35, "triangle", 0.07);
  tone(ctx, master, 990, t + 0.55, 0.28, "sine", 0.05);
  tone(ctx, master, 1800, t + 0.9, 0.04, "square", 0.03);
  tone(ctx, master, 2200, t + 1.35, 0.04, "square", 0.025);
  tone(ctx, master, 880, t + 2.1, 0.45, "sine", 0.09);
  tone(ctx, master, 1320, t + 2.25, 0.35, "triangle", 0.05);
}

export async function preloadBootSfx(): Promise<void> {
  const ctx = getCtx();
  if (!ctx || !sharedMaster) return;
  await resumeCtx(ctx);
  if (sfxBuffer || sfxLoad) {
    await sfxLoad;
    return;
  }
  sfxLoad = fetch(assetUrl("sfx/boot-hum-chime.wav"))
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error("sfx"))))
    .then((ab) => ctx.decodeAudioData(ab))
    .then((buf) => {
      sfxBuffer = buf;
      return buf;
    })
    .catch(() => null);
  await sfxLoad;
}

export async function playBootSfx(muted: boolean): Promise<void> {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx || !sharedMaster) return;
  await resumeCtx(ctx);
  await preloadBootSfx();

  if (activeSrc) {
    try {
      activeSrc.stop();
    } catch {
      /* already stopped */
    }
    activeSrc = null;
  }

  if (sfxBuffer) {
    const src = ctx.createBufferSource();
    src.buffer = sfxBuffer;
    src.connect(sharedMaster);
    src.start(0);
    activeSrc = src;
    return;
  }
  playSynth(ctx, sharedMaster);
}

export function stopBootSfx(): void {
  if (activeSrc) {
    try {
      activeSrc.stop();
    } catch {
      /* ignore */
    }
    activeSrc = null;
  }
}
