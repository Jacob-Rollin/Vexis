import { useEffect, useState } from "react";
import { coverObjectFit, type CoverObjectFit } from "../lib/coverArtFit";
import { microCoverFromImage } from "../lib/microCoverWash";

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
 */
export default function CoverArtImage({
  src,
  bleedClassName = "cover-letterbox-bleed",
  imgClassName = "",
  onError,
}: Props) {
  const [fit, setFit] = useState<CoverObjectFit>("contain");
  const [fillSrc, setFillSrc] = useState<string | null>(null);

  useEffect(() => {
    setFit("contain");
    setFillSrc(null);
  }, [src]);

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
          if (next === "contain") {
            setFillSrc(microCoverFromImage(img, src) ?? null);
          } else {
            setFillSrc(null);
          }
        }}
      />
    </>
  );
}
