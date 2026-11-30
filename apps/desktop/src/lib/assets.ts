/**
 * Resolve a public/ asset URL for both Vite dev and Electron packaged builds.
 *
 * Packaged loads use file:// …/dist/index.html. Absolute paths like `/avatars/x`
 * resolve against the filesystem root and break. Vite `base: './'` + BASE_URL
 * keeps assets relative to the renderer bundle.
 */
export function assetUrl(path: string): string {
  const clean = path.replace(/^\/+/, "");
  const base = import.meta.env.BASE_URL || "./";
  if (base.endsWith("/")) return `${base}${clean}`;
  return `${base}/${clean}`;
}

/** Base path for sliced brand PNGs (`public/brand/` from vexis-sheet.png). */
export const VEXIS_BRAND_BASE = assetUrl("brand").replace(/\/$/, "");
