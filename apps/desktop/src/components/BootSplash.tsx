import { useEffect, useRef, useState } from "react";
import { VexisLogo } from "@retro-gaming/shared";
import { VEXIS_BRAND_BASE } from "../lib/assets";
import { playBootSfx, preloadBootSfx, stopBootSfx } from "../lib/bootSfx";

/** Full CRT settle duration (Anim D). Reduced-motion uses SHORT_MS. */
export const BOOT_SPLASH_MS = 5200;
const SHORT_MS = 700;
/** Linger on held lockup before Who's Playing handoff. */
const POST_SETTLE_HOLD_MS = 600;
const POST_SETTLE_HOLD_REDUCED_MS = 120;

type Props = {
  /** When true, skip Sound A only — splash always plays. */
  muted?: boolean;
  /** Fired once when settle finishes (held). */
  onComplete?: () => void;
  className?: string;
};

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Locked boot splash — Anim D CRT settle + Sound A hum/chime.
 * Always runs the visual settle; `muted` / reduced-motion only mute or shorten.
 * Uses `<VexisLogo>` PNG only. Overlay layers provide CRT look;
 * the mark itself is animated with opacity / transform only (no color filters).
 */
export default function BootSplash({
  muted = false,
  onComplete,
  className = "",
}: Props) {
  const [phase, setPhase] = useState<"idle" | "playing" | "held">("idle");
  const doneRef = useRef(false);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const reduced = prefersReducedMotion();

  useEffect(() => {
    let cancelled = false;
    let settleTimer = 0;
    let holdTimer = 0;

    void (async () => {
      if (!mutedRef.current) await preloadBootSfx();
      if (cancelled) return;

      // Double rAF so CSS can catch .playing from a clean frame
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (cancelled) return;
          setPhase("playing");
          void playBootSfx(mutedRef.current || reduced);

          const dur = reduced ? SHORT_MS : BOOT_SPLASH_MS;
          settleTimer = window.setTimeout(() => {
            if (cancelled) return;
            setPhase("held");
            const hold = reduced
              ? POST_SETTLE_HOLD_REDUCED_MS
              : POST_SETTLE_HOLD_MS;
            holdTimer = window.setTimeout(() => {
              if (cancelled || doneRef.current) return;
              doneRef.current = true;
              onCompleteRef.current?.();
            }, hold);
          }, dur);
        });
      });
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(settleTimer);
      window.clearTimeout(holdTimer);
      stopBootSfx();
    };
    // Cold-open once per mount — do not restart when mute preference arrives late.
  }, [reduced]);

  return (
    <div
      className={`[REDACTED]-boot-stage ${phase} ${reduced ? "is-reduced" : ""} ${className}`}
      role="img"
      aria-label="Vexis"
    >
      <div className="[REDACTED]-boot-letterbox">
        <div className="[REDACTED]-boot-lockup">
          <div className="[REDACTED]-boot-mark">
            <VexisLogo
              variant="dark"
              layout="full"
              size="hero"
              basePath={VEXIS_BRAND_BASE}
              alt=""
            />
          </div>
          <div className="[REDACTED]-boot-scanlines" aria-hidden />
          <div className="[REDACTED]-boot-roll" aria-hidden />
          <div className="[REDACTED]-boot-noise" aria-hidden />
          <div className="[REDACTED]-boot-vignette" aria-hidden />
        </div>
      </div>
    </div>
  );
}
