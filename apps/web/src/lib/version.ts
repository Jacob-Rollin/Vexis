/**
 * Desktop release version — keep in sync with `apps/desktop/package.json`.
 * Used for eyebrow, download microcopy, and GitHub asset URLs.
 */
export const VEXIS_DESKTOP_VERSION = "0.2.7" as const;

/**
 * Windows download CTA target (shared by hero, SiteChrome, /updates, bottom CTA).
 *
 * Points at `/releases/latest` so CTAs always resolve to the newest **published**
 * GitHub Release (drafts are invisible). After `v0.2.7` is published, that URL
 * serves the current NSIS installer. Direct asset (optional one-click .exe):
 * `https://github.com/Jacob-Rollin/Vexis/releases/download/v${VEXIS_DESKTOP_VERSION}/Vexis-${VEXIS_DESKTOP_VERSION}-win-x64.exe`
 */
export const DESKTOP_DOWNLOAD_URL =
  "https://github.com/Jacob-Rollin/Vexis/releases/latest" as const;

/** Latest published release page (draft tags are not public). */
export const DESKTOP_RELEASE_NOTES_URL =
  "https://github.com/Jacob-Rollin/Vexis/releases/latest" as const;

/** Neon pool default when the signed-in user has no custom avatar (pool size 37). */
export const DEFAULT_POOL_AVATAR = "/avatars/avatar-37.png";
