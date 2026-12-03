import { useEffect, useRef, type CSSProperties } from "react";
import type { MedalCatalogEntry, MedalTier } from "../types";
import { MEDAL_INDIGO, MEDAL_TIER_COLORS } from "../medals/catalog";
import { playUiSfx } from "../audio/uiSfx";
import { MedalBadge } from "./MedalBadge";

export type MedalToastProps = {
  medal: MedalCatalogEntry;
  vxScore?: number;
  syncLevel?: number;
  onDismiss: () => void;
  /** Auto-dismiss ms (default 10000 — live notification dwell). */
  durationMs?: number;
  /** Prefer muted chime when true. */
  muted?: boolean;
  /**
   * Xbox/PS5-style kicker. Defaults to "Recently Earned".
   * Pass `"Medal unlocked"` for legacy copy if needed.
   */
  kicker?: string;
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

/**
 * FIFO Medal unlock toast. Parent owns the queue via `useMedalUnlock`.
 * Respects mute (prop or localStorage `vexis.medals.mute`) and reduced motion.
 * Chime routes through `uiSfx` pack (`medalUnlock`).
 */
export function MedalToast({
  medal,
  vxScore,
  syncLevel,
  onDismiss,
  durationMs = 10000,
  muted,
  kicker = "Recently Earned",
}: MedalToastProps) {
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;
  const tierColor = MEDAL_TIER_COLORS[medal.tier] ?? MEDAL_INDIGO;
  const reduce = prefersReducedMotion();

  useEffect(() => {
    if (!isAudioMuted(muted) && !reduce) {
      try {
        playUiSfx("medalUnlock");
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
        <p className="medal-toast-kicker">
          {kicker} · {TIER_LABEL[medal.tier]}
        </p>
        <p className="medal-toast-title">{medal.title}</p>
        <p className="medal-toast-desc">{medal.description}</p>
        <div className="medal-toast-meta-row">
          <span className="medal-toast-vx-pill">+{medal.vx_value} VX</span>
          {typeof vxScore === "number" ? (
            <span className="medal-toast-meta">{vxScore} VX total</span>
          ) : null}
          {typeof syncLevel === "number" ? (
            <span className="medal-toast-meta">Sync {syncLevel}</span>
          ) : null}
        </div>
      </div>
      <button
        type="button"
        className="medal-toast-dismiss console-focusable"
        data-console-focus="medal-toast-dismiss"
        onClick={onDismiss}
        aria-label="Dismiss"
      >
        ×
      </button>
    </div>
  );
}

export default MedalToast;
