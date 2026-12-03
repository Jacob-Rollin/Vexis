"use client";

import { useEffect, useState, type CSSProperties } from "react";
import type { ProfileStatus } from "../types";
import {
  AVATAR_SILHOUETTE_SRC,
  DEFAULT_AVATAR_SRC,
  renderableAvatarSrc,
} from "../avatars/resolveAvatarSrc";

export {
  AVATAR_POOL_SIZE,
  AVATAR_SILHOUETTE_SRC,
  DEFAULT_AVATAR_SRC,
  canonicalPoolAvatarSrc,
  extractPoolAvatarSrc,
  renderableAvatarSrc,
  resolveAvatarSrc,
} from "../avatars/resolveAvatarSrc";

const SIZE_PX = {
  xs: 28,
  sm: 36,
  md: 40,
  lg: 112,
  xl: 128,
} as const;

export type VexisAvatarSize = keyof typeof SIZE_PX | number;

export type VexisAvatarProps = {
  /** Remote, data, or pool avatar URL / bare id (`avatar-04`). */
  src?: string | null;
  /** @deprecated Unused — avatars never fall back to text initials. */
  name?: string | null;
  /** Optional override when `src` is empty (still run through resolve). */
  fallbackSrc?: string | null;
  size?: VexisAvatarSize;
  /** Presence status — only rendered when `showStatus`. Includes UI-only `away`. */
  status?: ProfileStatus | "away" | null;
  showStatus?: boolean;
  /**
   * Indigo glow for profile banner hero.
   * Single ring via box-shadow — do not nest inside another ring.
   */
  glow?: boolean;
  /** Decorative frame id (`default`, `indigo-pulse`, …). */
  frameId?: string | null;
  className?: string;
  style?: CSSProperties;
  alt?: string;
};

function resolveSize(size: VexisAvatarSize): number {
  if (typeof size === "number" && Number.isFinite(size)) {
    return Math.max(28, size);
  }
  if (size in SIZE_PX) {
    return SIZE_PX[size as keyof typeof SIZE_PX];
  }
  return SIZE_PX.md;
}

/**
 * Circular Vexis avatar — `#16161D` fill, object-cover image,
 * optional status dot, optional indigo banner glow (no double ring).
 * Never renders `?` / initials — broken images fall back to pool or silhouette.
 */
export function VexisAvatar({
  src,
  fallbackSrc = null,
  size = "md",
  status = null,
  showStatus = false,
  glow = false,
  frameId = null,
  className = "",
  style,
  alt = "",
}: VexisAvatarProps) {
  const frame =
    typeof frameId === "string" && frameId.trim() && frameId !== "default"
      ? frameId.trim()
      : null;
  const px = resolveSize(size);
  // Prefer explicit src; only use fallback when src is empty so Appwrite /
  // pool URLs are not shadowed by a stale DEFAULT_POOL path on mobile.
  // renderableAvatarSrc keeps packaged Electron (`file://`) from breaking on
  // absolute `/avatars/…` (FriendProfileScreen / VxProfileHeader).
  const primary = renderableAvatarSrc(src?.trim() ? src : fallbackSrc);
  const defaultRenderable = renderableAvatarSrc(DEFAULT_AVATAR_SRC);
  const [failedPrimary, setFailedPrimary] = useState(false);
  const [failedFallback, setFailedFallback] = useState(false);

  useEffect(() => {
    setFailedPrimary(false);
    setFailedFallback(false);
  }, [primary]);

  let imageSrc = primary;
  if (failedPrimary) {
    const resolvedFallback = renderableAvatarSrc(fallbackSrc);
    imageSrc =
      resolvedFallback && resolvedFallback !== primary
        ? resolvedFallback
        : primary === defaultRenderable
          ? AVATAR_SILHOUETTE_SRC
          : defaultRenderable;
  }
  if (failedPrimary && failedFallback) {
    imageSrc = AVATAR_SILHOUETTE_SRC;
  }

  return (
    <span
      className={`vexis-avatar${glow ? " is-glow" : ""}${frame ? ` has-frame frame-${frame}` : ""} ${className}`.trim()}
      style={
        {
          width: px,
          height: px,
          minWidth: Math.max(28, px),
          minHeight: Math.max(28, px),
          flexShrink: 0,
          "--vexis-avatar-size": `${px}px`,
          ...style,
        } as CSSProperties
      }
      data-status={status ?? undefined}
      data-frame={frame ?? "default"}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        key={imageSrc}
        src={imageSrc}
        alt={alt}
        className="vexis-avatar-img"
        loading="eager"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => {
          if (!failedPrimary) {
            setFailedPrimary(true);
          } else if (!failedFallback) {
            setFailedFallback(true);
          }
        }}
      />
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
