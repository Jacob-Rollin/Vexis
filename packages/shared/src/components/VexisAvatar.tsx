import type { CSSProperties } from "react";
import type { ProfileStatus } from "../types";

const SIZE_PX = {
  xs: 28,
  sm: 36,
  md: 40,
  lg: 112,
  xl: 128,
} as const;

export type VexisAvatarSize = keyof typeof SIZE_PX | number;

export type VexisAvatarProps = {
  /** Remote or pool avatar URL. */
  src?: string | null;
  /** Used for initial fallback when no image. */
  name?: string | null;
  /** Optional brand/pool fallback image when `src` is empty. */
  fallbackSrc?: string | null;
  size?: VexisAvatarSize;
  /** Presence status — only rendered when `showStatus`. */
  status?: ProfileStatus | null;
  showStatus?: boolean;
  /**
   * Indigo glow for profile banner hero.
   * Single ring via box-shadow — do not nest inside another ring.
   */
  glow?: boolean;
  className?: string;
  style?: CSSProperties;
  alt?: string;
};

function resolveSize(size: VexisAvatarSize): number {
  if (typeof size === "number" && Number.isFinite(size)) {
    return Math.max(16, size);
  }
  if (size in SIZE_PX) {
    return SIZE_PX[size as keyof typeof SIZE_PX];
  }
  return SIZE_PX.md;
}

/**
 * Circular Vexis avatar — `#16161D` fill, object-cover image,
 * optional status dot, optional indigo banner glow (no double ring).
 */
export function VexisAvatar({
  src,
  name,
  fallbackSrc = null,
  size = "md",
  status = null,
  showStatus = false,
  glow = false,
  className = "",
  style,
  alt = "",
}: VexisAvatarProps) {
  const px = resolveSize(size);
  const imageSrc = (src && src.trim()) || (fallbackSrc && fallbackSrc.trim()) || null;
  const initial = (name || "?").trim().slice(0, 1).toUpperCase() || "?";

  return (
    <span
      className={`vexis-avatar${glow ? " is-glow" : ""} ${className}`.trim()}
      style={
        {
          width: px,
          height: px,
          "--vexis-avatar-size": `${px}px`,
          ...style,
        } as CSSProperties
      }
      data-status={status ?? undefined}
    >
      {imageSrc ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageSrc} alt={alt} className="vexis-avatar-img" />
      ) : (
        <span className="vexis-avatar-fallback" aria-hidden>
          {initial}
        </span>
      )}
      {showStatus && status ? (
        <span
          className={`vexis-avatar-status status-${status}`}
          title={status}
          aria-hidden
        />
      ) : null}
    </span>
  );
}

export default VexisAvatar;
