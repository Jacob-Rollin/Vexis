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

/** Official boot/dark mark (recolor of source-locked.png) — never redraw; animate the PNG only. */
export const VEXIS_MARK_SRC = assetUrl("vexis-1-purple.png");
/** Boot splash lockup (mark + VEXIS wordmark). */
export const VEXIS_BOOT_LOCKUP_SRC = assetUrl("vexis-boot-lockup.png");
