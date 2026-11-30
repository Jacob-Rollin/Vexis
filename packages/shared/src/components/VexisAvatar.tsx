"use client";

import { useEffect, useState, type CSSProperties } from "react";
import type { ProfileStatus } from "../types";

const SIZE_PX = {
  xs: 28,
  sm: 36,
  md: 40,
  lg: 112,
  xl: 128,
} as const;

/** Neon pool size shipped under `/avatars/avatar-01.png` … `avatar-37.png`. */
export const AVATAR_POOL_SIZE = 37 as const;

/** Default pool portrait when src is null / broken (never a `?` glyph). */
export const DEFAULT_AVATAR_SRC = "/avatars/avatar-01.png" as const;

/**
 * Soft silhouette data-URI used only when the default pool asset also fails.
 * Keeps circular avatars readable without text initials.
 */
export const AVATAR_SILHOUETTE_SRC =
  "data:image/svg+xml," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">
      <rect width="64" height="64" rx="32" fill="#16161D"/>
      <circle cx="32" cy="24" r="12" fill="#334155"/>
      <path d="M10 56c2.5-12 12-18 22-18s19.5 6 22 18" fill="#334155"/>
    </svg>`,
  );

export type VexisAvatarSize = keyof typeof SIZE_PX | number;

export type VexisAvatarProps = {
  /** Remote, data, or pool avatar URL / bare id (`avatar-04`). */
  src?: string | null;
  /** @deprecated Unused — avatars never fall back to text initials. */
  name?: string | null;
  /** Optional override when `src` is empty (still run through resolve). */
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
    return Math.max(28, size);
  }
  if (size in SIZE_PX) {
    return SIZE_PX[size as keyof typeof SIZE_PX];
  }
  return SIZE_PX.md;
}

function clampPoolIndex(n: number): number {
  if (!Number.isFinite(n) || n < 1) return 1;
  if (n > AVATAR_POOL_SIZE) return AVATAR_POOL_SIZE;
  return Math.floor(n);
}

function poolSrc(n: number): string {
  return `/avatars/avatar-${String(clampPoolIndex(n)).padStart(2, "0")}.png`;
}

/**
 * Normalize avatar references for web + Appwrite Storage.
 * - `http(s):` / `data:` → unchanged
 * - bare `avatar-04` / `04` / `avatar-04.png` → `/avatars/avatar-04.png`
 * - absolute `/avatars/…` paths → unchanged
 * - null / empty → {@link DEFAULT_AVATAR_SRC}
 */
export function resolveAvatarSrc(raw: string | null | undefined): string {
  if (raw == null) return DEFAULT_AVATAR_SRC;
  let s = String(raw).trim();
  if (!s) return DEFAULT_AVATAR_SRC;

  // Protocol-relative CDN / Appwrite view URLs
  if (s.startsWith("//")) {
    s = `https:${s}`;
  }

  if (/^(https?:|data:)/i.test(s)) return s;

  // Desktop Vite `assetUrl` / relative pool paths (`./avatars/avatar-04.png`)
  s = s.replace(/^\.\//, "");

  const bare = s.match(
    /^(?:\/?avatars\/)?avatar-?(\d{1,2})(?:\.png)?$/i,
  );
  if (bare?.[1]) return poolSrc(Number(bare[1]));

  const digits = s.match(/^(\d{1,2})$/);
  if (digits?.[1]) return poolSrc(Number(digits[1]));

  // Absolute site paths (pool or other public assets)
  if (s.startsWith("/")) return s;

  // Relative pool filename (`avatar-04.png`) → absolute public path
  if (/^avatar-\d{1,2}(?:\.png)?$/i.test(s)) {
    const n = Number(s.match(/(\d{1,2})/)?.[1] ?? 1);
    return poolSrc(n);
  }

  // Relative Appwrite storage / pool path — force a root-absolute URL so
  // mobile never resolves against `/profile/...` as the base.
  if (s.includes("/storage/buckets/") || s.includes("avatars/")) {
    return s.startsWith("/") ? s : `/${s.replace(/^\/+/, "")}`;
  }

  return DEFAULT_AVATAR_SRC;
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
  className = "",
  style,
  alt = "",
}: VexisAvatarProps) {
  const px = resolveSize(size);
  // Prefer explicit src; only use fallback when src is empty so Appwrite /
  // pool URLs are not shadowed by a stale DEFAULT_POOL path on mobile.
  const primary = resolveAvatarSrc(src?.trim() ? src : fallbackSrc);
  const [failedPrimary, setFailedPrimary] = useState(false);
  const [failedFallback, setFailedFallback] = useState(false);

  useEffect(() => {
    setFailedPrimary(false);
    setFailedFallback(false);
  }, [primary]);

  let imageSrc = primary;
  if (failedPrimary) {
    const resolvedFallback = resolveAvatarSrc(fallbackSrc);
    imageSrc =
      resolvedFallback && resolvedFallback !== primary
        ? resolvedFallback
        : primary === DEFAULT_AVATAR_SRC
          ? AVATAR_SILHOUETTE_SRC
          : DEFAULT_AVATAR_SRC;
  }
  if (failedPrimary && failedFallback) {
    imageSrc = AVATAR_SILHOUETTE_SRC;
  }

  return (
    <span
      className={`vexis-avatar${glow ? " is-glow" : ""} ${className}`.trim()}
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
