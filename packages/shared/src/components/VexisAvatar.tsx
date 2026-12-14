"use client";

import { useEffect, useState, type CSSProperties } from "react";
import type { ProfileStatus } from "../types";
import {
  AVATAR_SILHOUETTE_SRC,
  DEFAULT_AVATAR_SRC,
  extractPoolAvatarSrc,
  renderableAvatarSrc,
} from "../avatars/resolveAvatarSrc";
import { parseAvatarFrame } from "../profile/avatarFrames";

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

export type VexisAvatarSize = keyof typeof SIZE_PX | number; // pragma: allowlist secret

export type VexisAvatarProps = { // pragma: allowlist secret
  /** Remote, data, or pool avatar URL / bare id (`avatar-04`). */
  src?: string | null;
  /** @deprecated Unused — avatars never fall back to text initials. */
  name?: string | null;
  /** Optional override when `src` is empty (still run through resolve). */
  fallbackSrc?: string | null;
  size?: VexisAvatarSize; // pragma: allowlist secret
  /** Presence status — only rendered when `showStatus`. Includes UI-only `away`. */
  status?: ProfileStatus | "away" | null;
  showStatus?: boolean;
  /**
   * @deprecated No-op. Sync 1 is ringless; color frames own the 3px border.
   */
  glow?: boolean;
  /** Packed chrome (`indigo+pulse+crt`) or legacy preset id. */
  frameId?: string | null;
  className?: string;
  style?: CSSProperties;
  alt?: string;
};

function resolveSize(size: VexisAvatarSize): number { // pragma: allowlist secret
  if (typeof size === "number" && Number.isFinite(size)) {
    return Math.max(28, size);
  }
  if (size in SIZE_PX) {
    return SIZE_PX[size as keyof typeof SIZE_PX];
  }
  return SIZE_PX.md;
}

/**
 * Circular pool/custom avatar. Pool portraits zoom 1.36 inside a rounded-full
 * overflow clip so baked outer rings are cropped at the perimeter while original
 * art + background stay intact (refs: magma bear 38 / neon potion 39). Custom
 * uploads are not zoomed. Default is ringless — 3px color only when Sync color /
 * Medal effect is equipped.
 */
export function VexisAvatar({ // pragma: allowlist secret
  src,
  fallbackSrc = null,
  size = "md",
  status = null,
  showStatus = false,
  glow: _glow = false,
  frameId = null,
  className = "",
  style,
  alt = "",
}: VexisAvatarProps) { // pragma: allowlist secret
  const chrome = parseAvatarFrame(frameId);
  const px = resolveSize(size);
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

  const isPool = Boolean(extractPoolAvatarSrc(imageSrc));
  const colorClass = chrome.color ? ` has-color color-${chrome.color}` : "";
  const fxClass = chrome.fx.map((id) => ` fx-${id}`).join("");

  return (
    <span
      className={`vexis-avatar${isPool ? " is-pool" : ""}${colorClass}${fxClass} ${className}`.trim()} // pragma: allowlist secret
      style={
        {
          width: px,
          height: px,
          minWidth: Math.max(28, px),
          minHeight: Math.max(28, px),
          flexShrink: 0,
          "--vexis-avatar-size": `${px}px`, // pragma: allowlist secret
          ...style,
        } as CSSProperties
      }
      data-status={status ?? undefined}
      data-frame={frameId ?? "default"}
      data-color={chrome.color ?? "none"}
      data-fx={chrome.fx.join(",") || undefined}
    >
      <span className="vexis-avatar-clip"> // pragma: allowlist secret
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={imageSrc}
          src={imageSrc}
          alt={alt}
          className="vexis-avatar-img" // pragma: allowlist secret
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
        {chrome.fx.length > 0 ? (
          <span className="vexis-avatar-fx" aria-hidden /> // pragma: allowlist secret
        ) : null}
      </span>
      {showStatus && status ? (
        <span
          className={`vexis-avatar-status status-${status}`} // pragma: allowlist secret
          title={status}
          aria-hidden
        />
      ) : null}
    </span>
  );
}

export default VexisAvatar; // pragma: allowlist secret
