import { useEffect, useRef, useState } from "react";
import { coverObjectFit, type CoverObjectFit } from "../lib/coverArtFit";
import {
  microCoverFromImage,
  peekMicroCoverWash,
  scheduleMicroCoverIdle,
} from "../lib/microCoverWash";

type Props = {
  src: string;
  /**
   * Wrapper for the freeze-safe fill layer (contain mode only).
   * Defaults to shared `.cover-letterbox-bleed`.
   */
  bleedClassName?: string;
  /** Extra classes on the sharp img (fit modifier is applied automatically). */
  imgClassName?: string;
  onError?: () => void;
  /** Fires after sharp cover decode + fit settle (fresh-tile placeholder clear). */
  onLoad?: () => void;
};

/**
 * Aspect-aware cover for fixed 3:4 frames (Home / Library / Profile /
 * Game Details / Store / Attract / Guide via this or StoreCoverArt).
 * Tall art → object-cover (fills card).
 * Wide/square → object-contain over a **~80px soft-downsampled micro-cover
 * stretch** (CSS scale + brightness/saturate melt, vertical vignette) +
 * sharp contain with stronger drop-shadow relief — drawn from the already-decoded
 * sharp `<img>` (no second network decode, never `filter:blur` /
 * backdrop-filter). Page hero banners stay on the local-banner path.
 *
 * Uncached micro-cover JPEG encode is deferred to idle so LB/RB remounts do
 * not sync-spam `toDataURL` on the same frame as focus harvest.
 */
export default function CoverArtImage({
  src,
  bleedClassName = "cover-letterbox-bleed",
  imgClassName = "",
  onError,
  onLoad,
}: Props) {
  const [fit, setFit] = useState<CoverObjectFit>("contain");
  const [fillSrc, setFillSrc] = useState<string | null>(null);
  const cancelIdleRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    setFit("contain");
    setFillSrc(null);
    cancelIdleRef.current?.();
    cancelIdleRef.current = null;
  }, [src]);

  useEffect(() => {
    return () => {
      cancelIdleRef.current?.();
      cancelIdleRef.current = null;
    };
  }, []);

  const showBleed = fit === "contain";

  return (
    <>
      {showBleed && fillSrc ? (
        <span className={bleedClassName} aria-hidden>
          <img
            className="cover-art-fill"
            src={fillSrc}
            alt=""
            decoding="async"
            draggable={false}
          />
          <span className="cover-art-fill-scrim" />
        </span>
      ) : null}
      <img
        key={src}
        className={`cover-art-img cover-art-img--${fit} ${imgClassName}`.trim()}
        src={src}
        alt=""
        decoding="async"
        draggable={false}
        onError={onError}
        onLoad={(e) => {
          const img = e.currentTarget;
          const next = coverObjectFit(img.naturalWidth, img.naturalHeight);
          setFit(next);
          // Sharp cover is paint-ready — clear fresh-tile placeholders now
          // (do not wait on idle micro-cover JPEG).
          onLoad?.();
          cancelIdleRef.current?.();
          cancelIdleRef.current = null;
          if (next !== "contain") {
            setFillSrc(null);
            return;
          }
          // Cache hit stays sync (cheap map lookup). Misses defer canvas+JPEG
          // so dozens of Library tiles cannot block paint / harvest together.
          const cached = peekMicroCoverWash(src);
          if (cached) {
            setFillSrc(cached);
            return;
          }
          cancelIdleRef.current = scheduleMicroCoverIdle(() => {
            cancelIdleRef.current = null;
            setFillSrc(microCoverFromImage(img, src) ?? null);
          });
        }}
      />
    </>
  );
}
