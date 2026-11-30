import { useEffect, useRef, useState } from "react";
import { VexisLogo } from "@retro-gaming/shared";
import { VEXIS_BRAND_BASE } from "../lib/assets";
import { playBootSfx, preloadBootSfx, stopBootSfx } from "../lib/bootSfx";

/** Full CRT settle duration (Anim D). Reduced-motion uses SHORT_MS. */
export const BOOT_SPLASH_MS = 5200;
const SHORT_MS = 700;

type Props = {
  /** When true, skip Sound A. */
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
  const reduced = prefersReducedMotion();

  useEffect(() => {
    let cancelled = false;
    let timer = 0;

    void (async () => {
      if (!muted) await preloadBootSfx();
      if (cancelled) return;

      // Double rAF so CSS can catch .playing from a clean frame
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (cancelled) return;
          setPhase("playing");
          void playBootSfx(muted || reduced);

          const dur = reduced ? SHORT_MS : BOOT_SPLASH_MS;
          timer = window.setTimeout(() => {
            if (cancelled) return;
            setPhase("held");
            if (!doneRef.current) {
              doneRef.current = true;
              onComplete?.();
            }
          }, dur);
        });
      });
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      stopBootSfx();
    };
  }, [muted, reduced, onComplete]);

  return (
    <div
      className={`vexis-boot-stage ${phase} ${reduced ? "is-reduced" : ""} ${className}`}
      role="img"
      aria-label="Vexis"
    >
      <div className="vexis-boot-letterbox">
        <div className="vexis-boot-lockup">
          <div className="vexis-boot-mark">
            <VexisLogo
              variant="dark"
              layout="full"
              size="hero"
              basePath={VEXIS_BRAND_BASE}
              alt=""
            />
          </div>
          <div className="vexis-boot-scanlines" aria-hidden />
          <div className="vexis-boot-roll" aria-hidden />
          <div className="vexis-boot-noise" aria-hidden />
          <div className="vexis-boot-vignette" aria-hidden />
        </div>
      </div>
    </div>
  );
}
