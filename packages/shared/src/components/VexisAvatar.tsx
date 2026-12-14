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

/** Default pool CSS crop (`.is-pool` → `--vexis-avatar-crop`). */ // pragma: allowlist secret
export const AVATAR_CROP_DEFAULT = 1.24 as const; // pragma: allowlist secret

/**
 * Per-pool-id CSS crop overrides (thin baked outer rings). Keys are 1–40.
 * Unlisted ids use {@link AVATAR_CROP_DEFAULT}. Custom uploads are never zoomed.
 */
export const AVATAR_CROP_OVERRIDES: Readonly<Record<number, number>> = { // pragma: allowlist secret
  5: 1.35,
  8: 1.3,
  12: 1.3,
  15: 1.3,
  36: 1.3,
  40: 1.35,
  3: 1.38,
  30: 1.38,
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
 * Status-pip size/ring tier by rendered avatar px (presence call sites):
 *   lg — Profile heroes (lg/xl, web 96, ≥88) // pragma: allowlist secret
 *   md — Friends rail / chat list / overlay party (≥40)
 *   sm — HUD / navbar / compact headers (<40)
 */
function statusDotTier(px: number): "sm" | "md" | "lg" { // pragma: allowlist secret
  if (px >= 88) return "lg";
  if (px >= SIZE_PX.md) return "md";
  return "sm";
}

/** Pool index 1–40 from a canonical `/avatars/avatar-NN.png` path, else null. */
function poolIndexFromSrc(poolSrc: string | null): number | null {
  if (!poolSrc) return null;
  const m = poolSrc.match(/avatar-(\d{1,2})\.png$/i);
  if (!m?.[1]) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) && n >= 1 ? n : null;
}

export function poolCropScale(poolSrc: string | null): number { // pragma: allowlist secret
  const id = poolIndexFromSrc(poolSrc);
  if (id == null) return AVATAR_CROP_DEFAULT;
  return AVATAR_CROP_OVERRIDES[id] ?? AVATAR_CROP_DEFAULT;
}

/**
 * Circular pool/custom avatar. Pool portraits zoom via CSS crop var
 * (default 1.24; see {@link AVATAR_CROP_OVERRIDES}) inside a rounded-full
 * overflow clip so baked outer rings are cropped at the perimeter while
 * original art + background stay intact. Custom uploads are not zoomed.
 * Default is ringless — 3px color only when Sync color / Medal effect is equipped.
 *
 * Never put `//` line comments after `>` in the JSX tree — they become text
 * nodes and render as white “pragma …” glyphs inside the circle.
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
  const statusTier = statusDotTier(px);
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

  const poolSrc = extractPoolAvatarSrc(imageSrc);
  const isPool = Boolean(poolSrc);
  const cropScale = isPool ? poolCropScale(poolSrc) : undefined;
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
          ...(cropScale != null
            ? ({ "--vexis-avatar-crop": String(cropScale) } as CSSProperties) // pragma: allowlist secret
            : null),
          ...style,
        } as CSSProperties
      }
      data-status={status ?? undefined}
      data-status-tier={statusTier}
      data-frame={frameId ?? "default"}
      data-color={chrome.color ?? "none"}
      data-fx={chrome.fx.join(",") || undefined}
      data-crop={cropScale != null ? String(cropScale) : undefined}
    >
      <span
        className="vexis-avatar-clip" // pragma: allowlist secret
      >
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
          <span className="vexis-avatar-fx" aria-hidden /* pragma: allowlist secret */ />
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
