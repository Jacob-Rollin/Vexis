import { useEffect, useRef, type CSSProperties } from "react";
import type { MedalCatalogEntry } from "../types";
import { MEDAL_INDIGO, MEDAL_TIER_COLORS } from "../medals/catalog";
import { playUiSfx } from "../audio/uiSfx";
import { MedalBadge } from "./MedalBadge";

export type MedalToastProps = {
  medal: MedalCatalogEntry;
  /** @deprecated Totals/Sync removed from toast chrome — kept for call-site compat. */
  vxScore?: number;
  /** @deprecated Totals/Sync removed from toast chrome — kept for call-site compat. */
  syncLevel?: number;
  onDismiss: () => void;
  /** Auto-dismiss ms (default 10000 — live notification dwell). */
  durationMs?: number;
  /** Prefer muted chime when true. */
  muted?: boolean;
  /**
   * Xbox/PS5-style kicker. Defaults to "MEDAL UNLOCKED".
   */
  kicker?: string;
  /**
   * Optional RA / game name for tertiary line (`Title · Game`).
   */
  gameTitle?: string | null;
};

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function isAudioMuted(explicit?: boolean): boolean {
  if (explicit === true) return true;
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem("[REDACTED].medals.mute") === "1";
  } catch {
    return false;
  }
}

/**
 * FIFO Medal unlock toast. Parent owns the queue via `useMedalUnlock`.
 * Hierarchy: MEDAL UNLOCKED → large +N VX → muted title (optional · game).
 * Respects mute (prop or localStorage) and reduced motion.
 * Chime routes through `uiSfx` pack (`medalUnlock`).
 */
export function MedalToast({
  medal,
  onDismiss,
  durationMs = 10000,
  muted,
  kicker = "MEDAL UNLOCKED",
  gameTitle,
}: MedalToastProps) {
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;
  const tierColor = MEDAL_TIER_COLORS[medal.tier] ?? MEDAL_INDIGO;
  const reduce = prefersReducedMotion();
  const tertiary = (() => {
    const title = (medal.title || "").trim();
    const game = (gameTitle || "").trim();
    if (title && game) return `${title} · ${game}`;
    return title || game || null;
  })();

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
        <p className="medal-toast-kicker">{kicker}</p>
        <p className="medal-toast-vx">+{medal.vx_value} VX</p>
        {tertiary ? <p className="medal-toast-title">{tertiary}</p> : null}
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
