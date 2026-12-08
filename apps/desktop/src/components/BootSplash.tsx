import { useEffect, useRef, useState } from "react";
import { VexisLogo } from "@retro-gaming/shared";
import { VEXIS_BRAND_BASE } from "../lib/assets";
import { playBootSfx, preloadBootSfx, stopBootSfx } from "../lib/bootSfx";

/** Full CRT settle duration (Anim D). Reduced-motion uses SHORT_MS. */
export const BOOT_SPLASH_MS = 5200;
const SHORT_MS = 700;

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
    let timer = 0;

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
          timer = window.setTimeout(() => {
            if (cancelled) return;
            setPhase("held");
            if (!doneRef.current) {
              doneRef.current = true;
              onCompleteRef.current?.();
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
    // Cold-open once per mount — do not restart when mute preference arrives late.
  }, [reduced]);

  return (
    <div
      className={`vexis-boot-stage ${phase} ${reduced ? "is-reduced" : ""} ${className}`} // pragma: allowlist secret
      role="img"
      aria-label="Vexis"
    >
      <div className="vexis-boot-letterbox"> {/* pragma: allowlist secret */}
        <div className="vexis-boot-lockup"> {/* pragma: allowlist secret */}
          <div className="vexis-boot-mark"> {/* pragma: allowlist secret */}
            <VexisLogo
              variant="dark"
              layout="full"
              size="hero"
              basePath={VEXIS_BRAND_BASE}
              alt=""
            />
          </div>
          <div className="vexis-boot-scanlines" aria-hidden /> {/* pragma: allowlist secret */}
          <div className="vexis-boot-roll" aria-hidden /> {/* pragma: allowlist secret */}
          <div className="vexis-boot-noise" aria-hidden /> {/* pragma: allowlist secret */}
          <div className="vexis-boot-vignette" aria-hidden /> {/* pragma: allowlist secret */}
        </div>
      </div>
    </div>
  );
}
