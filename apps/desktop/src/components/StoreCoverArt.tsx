import { useEffect, useState } from "react";

type Props = {
  title: string;
  consoleId: string;
  consoleLabel: string;
  coverUrl: string | null;
  /** Extra class on the outer art frame (already sized by parent). */
  className?: string;
  blurClassName?: string;
  imgClassName?: string;
  fallbackClassName?: string;
};

/** Stylized 3:4 box-art when cover is missing or fails to load. */
export function StoreCoverFallback({
  title,
  consoleLabel,
  className = "",
}: {
  title: string;
  consoleLabel: string;
  className?: string;
}) {
  return (
    <span className={`store-cover-fallback ${className}`.trim()}>
      <span className="store-cover-fallback-pill">{consoleLabel}</span>
      <span className="store-cover-fallback-icon" aria-hidden>
        <svg viewBox="0 0 48 48" width="36" height="36" fill="none">
          <rect
            x="8"
            y="14"
            width="32"
            height="22"
            rx="4"
            stroke="currentColor"
            strokeWidth="2.2"
          />
          <circle cx="18" cy="25" r="3.2" fill="currentColor" />
          <circle cx="30" cy="22" r="2" fill="currentColor" />
          <circle cx="34" cy="27" r="2" fill="currentColor" />
          <path
            d="M16 10h16"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </svg>
      </span>
      <span className="store-cover-fallback-title">{title}</span>
    </span>
  );
}

/**
 * Landscape-safe 3:4 cover: soft letterbox tint + single object-contain image.
 * Falls back to stylized console box-art on missing/broken art.
 * Never dual-decode the cover (backgroundImage + img) or CSS filter:blur —
 * that hung Store→Details after art painted (~1s black freeze).
 */
export default function StoreCoverArt({
  title,
  consoleId: _consoleId,
  consoleLabel,
  coverUrl,
  className = "",
  blurClassName = "store-card-art-blur cover-letterbox-bleed",
  imgClassName = "",
  fallbackClassName = "",
}: Props) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [coverUrl]);

  const showImg = Boolean(coverUrl) && !failed;

  return (
    <span className={className || undefined}>
      {showImg ? (
        <>
          <span className={blurClassName} aria-hidden />
          <img
            className={imgClassName || undefined}
            src={coverUrl!}
            alt=""
            decoding="async"
            onError={() => setFailed(true)}
          />
        </>
      ) : (
        <StoreCoverFallback
          title={title}
          consoleLabel={consoleLabel}
          className={fallbackClassName}
        />
      )}
    </span>
  );
}
