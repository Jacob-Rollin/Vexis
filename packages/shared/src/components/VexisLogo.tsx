import type { CSSProperties, ImgHTMLAttributes } from "react";

/**
 * LOCKED — Vexis logo is raster-only from `scripts/raw/vexis-sheet.png`
 * (sliced by `scripts/build-brand-assets.mjs`).
 * NEVER draw SVG paths/polygons, CSS shapes, or canvas geometry for this mark.
 * Animate with opacity / transform scale only — no color filters that recolor the lock.
 */

export type VexisLogoVariant = "dark" | "light" | "mono";
export type VexisLogoLayout = "full" | "mark";
export type VexisLogoSize = "sm" | "md" | "lg" | "hero";

const SIZE_PX: Record<VexisLogoSize, number> = {
  sm: 28,
  md: 40,
  lg: 64,
  hero: 220,
};

export type VexisLogoProps = {
  variant?: VexisLogoVariant;
  layout?: VexisLogoLayout;
  size?: VexisLogoSize;
  /** Directory containing vexis-*-{full|mark}.png (default `/brand`). */
  basePath?: string;
  alt?: string;
  className?: string;
  style?: CSSProperties;
} & Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "alt" | "width" | "height">;

function resolveSrc(
  variant: VexisLogoVariant,
  layout: VexisLogoLayout,
  basePath: string,
): string {
  const file = `vexis-${variant}-${layout === "full" ? "full" : "mark"}.png`;
  const base = basePath.replace(/\/+$/, "");
  return `${base}/${file}`;
}

export function VexisLogo({
  variant = "dark",
  layout = "mark",
  size = "md",
  basePath = "/brand",
  alt = "Vexis",
  className,
  style,
  ...rest
}: VexisLogoProps) {
  const px = SIZE_PX[size];
  const src = resolveSrc(variant, layout, basePath);
  const isFull = layout === "full";

  return (
    <img
      src={src}
      alt={alt}
      width={px}
      height={isFull ? undefined : px}
      className={className}
      style={{
        width: px,
        height: isFull ? "auto" : px,
        objectFit: "contain",
        display: "block",
        ...style,
      }}
      draggable={false}
      {...rest}
    />
  );
}
