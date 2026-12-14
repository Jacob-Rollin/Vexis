/**
 * Disk banner probe for Refresh heal (RGU-473).
 * Soft-rejected Named_Titles (e.g. KI 256×224) look like valid local *-art://
 * URLs — needsPublicBanner treated them as done when an SGDB remote existed.
 * Keep free of Electron so unit tests run under --experimental-strip-types.
 */

/** Match apps/desktop/src/lib/heroBannerFit.ts — keep in sync. */
export const HERO_BANNER_MIN_WIDTH = 640;
export const HERO_BANNER_MIN_ASPECT = 1.55;

export function isHeroBannerWorthyDims(
  width: number,
  height: number,
): boolean {
  if (!(width > 0) || !(height > 0)) return false;
  if (width < HERO_BANNER_MIN_WIDTH) return false;
  return width / height >= HERO_BANNER_MIN_ASPECT;
}

/** Read PNG IHDR or JPEG SOF dimensions from a file buffer prefix. */
export function readRasterImageSize(
  buf: Buffer,
): { width: number; height: number } | null {
  if (!buf || buf.length < 24) return null;
  // PNG: 8-byte sig + IHDR length/type + width/height
  if (
    buf.length >= 24 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    if (width > 0 && height > 0) return { width, height };
    return null;
  }
  // JPEG: scan for SOF0/SOF2
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) {
        i += 1;
        continue;
      }
      const marker = buf[i + 1]!;
      if (marker === 0xd9 || marker === 0xda) break;
      const len = buf.readUInt16BE(i + 2);
      if (len < 2) break;
      // Baseline / progressive DCT
      if (
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf)
      ) {
        const height = buf.readUInt16BE(i + 5);
        const width = buf.readUInt16BE(i + 7);
        if (width > 0 && height > 0) return { width, height };
        return null;
      }
      i += 2 + len;
    }
  }
  return null;
}
