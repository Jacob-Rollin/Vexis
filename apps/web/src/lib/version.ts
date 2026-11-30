/**
 * Desktop release version — keep in sync with `apps/desktop/package.json`.
 * Used for eyebrow, download microcopy, and GitHub asset URLs.
 */
export const VEXIS_DESKTOP_VERSION = "0.2.6" as const;

/**
 * Windows download CTA target (shared by hero, SiteChrome, /updates, bottom CTA).
 *
 * v0.2.6 exists only as a **draft** release right now, so the direct asset URL
 * `.../releases/download/v0.2.6/Vexis-0.2.6-win-x64.exe` 404s for the public.
 * Until Jacob publishes that draft, CTAs use `/releases/latest` (currently
 * resolves to published v0.2.2). After publish, switch back to the direct
 * NSIS asset URL if you want one-click .exe download:
 * `https://github.com/Jacob-Rollin/Vexis/releases/download/v${VEXIS_DESKTOP_VERSION}/Vexis-${VEXIS_DESKTOP_VERSION}-win-x64.exe`
 */
export const DESKTOP_DOWNLOAD_URL =
  "https://github.com/Jacob-Rollin/Vexis/releases/latest" as const;

/** Latest published release page (draft tags are not public). */
export const DESKTOP_RELEASE_NOTES_URL =
  "https://github.com/Jacob-Rollin/Vexis/releases/latest" as const;

/** Neon pool default when the signed-in user has no custom avatar (pool size 37). */
export const DEFAULT_POOL_AVATAR = "/avatars/avatar-37.png";
