import { useEffect, useState } from "react";
import { coverObjectFit, type CoverObjectFit } from "../lib/coverArtFit";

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
 * Aspect-aware cover for fixed 3:4 frames.
 * Tall art → object-cover (fills card).
 * Wide/square → object-contain over a **scaled cover fill** (same URL,
 * object-fit:cover, slightly zoomed) + soft darken scrim — never
 * `filter:blur` / backdrop-filter (Electron GPU freeze).
 */
export default function CoverArtImage({
  src,
  bleedClassName = "cover-letterbox-bleed",
  imgClassName = "",
  onError,
}: Props) {
  const [fit, setFit] = useState<CoverObjectFit>("contain");

  useEffect(() => {
    setFit("contain");
  }, [src]);

  const showBleed = fit === "contain";

  return (
    <>
      {showBleed ? (
        <span className={bleedClassName} aria-hidden>
          {/* Same decoded URL as sharp layer — browser cache; no filter:blur. */}
          <img
            className="cover-art-fill"
            src={src}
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
          setFit(coverObjectFit(img.naturalWidth, img.naturalHeight));
        }}
      />
    </>
  );
}
