import { useEffect, useState, type CSSProperties } from "react";
import {
  coverObjectFit,
  sampleCoverBleedColor,
  type CoverObjectFit,
} from "../lib/coverArtFit";

type Props = {
  src: string;
  /** Extra classes on the freeze-safe bleed wash (contain mode only). */
  bleedClassName?: string;
  /** Extra classes on the img (fit modifier is applied automatically). */
  imgClassName?: string;
  onError?: () => void;
};

/**
 * Single-decode cover for fixed 3:4 frames.
 * Tall art → object-cover (fills card). Wide/square → object-contain +
 * sampled-color letterbox bleed (no dual blur-xl).
 */
export default function CoverArtImage({
  src,
  bleedClassName = "cover-letterbox-bleed",
  imgClassName = "",
  onError,
}: Props) {
  const [fit, setFit] = useState<CoverObjectFit>("contain");
  const [bleed, setBleed] = useState<string | undefined>();

  useEffect(() => {
    setFit("contain");
    setBleed(undefined);
  }, [src]);

  const showBleed = fit === "contain";
  const bleedStyle = bleed
    ? ({ ["--cover-bleed"]: bleed } as CSSProperties)
    : undefined;

  return (
    <>
      {showBleed ? (
        <span className={bleedClassName} style={bleedStyle} aria-hidden />
      ) : null}
      <img
        key={src}
        className={`cover-art-img cover-art-img--${fit} ${imgClassName}`.trim()}
        src={src}
        alt=""
        decoding="async"
        onError={onError}
        onLoad={(e) => {
          const img = e.currentTarget;
          const next = coverObjectFit(img.naturalWidth, img.naturalHeight);
          setFit(next);
          if (next === "contain") {
            const color = sampleCoverBleedColor(img);
            setBleed(color ?? undefined);
          } else {
            setBleed(undefined);
          }
        }}
      />
    </>
  );
}
