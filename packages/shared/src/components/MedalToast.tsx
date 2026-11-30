import { useEffect, useRef, type CSSProperties } from "react";
import type { MedalCatalogEntry, MedalTier } from "../types";
import { MEDAL_INDIGO, MEDAL_TIER_COLORS } from "../medals/catalog";
import { MedalBadge } from "./MedalBadge";

export type MedalToastProps = {
  medal: MedalCatalogEntry;
  vxScore?: number;
  syncLevel?: number;
  onDismiss: () => void;
  /** Auto-dismiss ms (default 4200). */
  durationMs?: number;
  /** Prefer muted chime when true. */
  muted?: boolean;
};

const TIER_LABEL: Record<MedalTier, string> = {
  standard: "Standard",
  enhanced: "Enhanced",
  elite: "Elite",
  apex: "Apex",
};

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function isAudioMuted(explicit?: boolean): boolean {
  if (explicit === true) return true;
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem("vexis.medals.mute") === "1";
  } catch {
    return false;
  }
}

/** Short ascending E5 → B5 chime via Web Audio (no asset files). */
function playUnlockChime(): void {
  if (typeof window === "undefined") return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return;

  const ctx = new AudioCtx();
  const now = ctx.currentTime;
  // E5 = 659.25 Hz, B5 = 987.77 Hz
  const notes = [659.25, 783.99, 987.77];
  notes.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    const t0 = now + i * 0.09;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.12, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.25);
  });
  window.setTimeout(() => {
    void ctx.close();
  }, 800);
}

/**
 * FIFO Medal unlock toast. Parent owns the queue via `useMedalUnlock`.
 * Respects mute (prop or localStorage `vexis.medals.mute`) and reduced motion.
 */
export function MedalToast({
  medal,
  vxScore,
  syncLevel,
  onDismiss,
  durationMs = 4200,
  muted,
}: MedalToastProps) {
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;
  const tierColor = MEDAL_TIER_COLORS[medal.tier] ?? MEDAL_INDIGO;
  const reduce = prefersReducedMotion();

  useEffect(() => {
    if (!isAudioMuted(muted) && !reduce) {
      try {
        playUnlockChime();
      } catch {
        // ignore autoplay blocks
      }
    }
    const id = window.setTimeout(() => onDismissRef.current(), durationMs);
    return () => window.clearTimeout(id);
  }, [medal.id, durationMs, muted, reduce]);

  return (
    <div
      className="medal-toast"
      role="status"
      aria-live="polite"
      data-tier={medal.tier}
      style={
        {
          "--medal-tier": tierColor,
          "--medal-indigo": MEDAL_INDIGO,
        } as CSSProperties
      }
    >
      <div className="medal-toast-glow" aria-hidden />
      <MedalBadge
        medalId={medal.id}
        iconName={medal.icon_name}
        tier={medal.tier}
        size={20}
        className={`medal-toast-icon${medal.tier === "apex" ? " is-apex" : ""}`}
      />
      <div className="medal-toast-body">
        <p className="medal-toast-kicker">Medal unlocked · {TIER_LABEL[medal.tier]}</p>
        <p className="medal-toast-title">{medal.title}</p>
        <p className="medal-toast-desc">{medal.description}</p>
        <p className="medal-toast-meta">
          +{medal.vx_value} VX
          {typeof vxScore === "number" ? ` · ${vxScore} VX` : ""}
          {typeof syncLevel === "number" ? ` · Sync ${syncLevel}` : ""}
        </p>
      </div>
      <button
        type="button"
        className="medal-toast-dismiss"
        onClick={onDismiss}
        aria-label="Dismiss"
      >
        ×
      </button>
    </div>
  );
}

export default MedalToast;
