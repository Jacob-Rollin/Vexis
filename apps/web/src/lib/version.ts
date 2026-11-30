/**
 * Desktop release version — keep in sync with `apps/desktop/package.json`.
 * Used for eyebrow, download microcopy, and GitHub asset URLs.
 */
export const VEXIS_DESKTOP_VERSION = "0.2.6" as const;

/** NSIS installer on GitHub Release (electron-updater feed). Publish — not draft. */
export const DESKTOP_DOWNLOAD_URL =
  `https://github.com/Jacob-Rollin/vexis/releases/download/v${VEXIS_DESKTOP_VERSION}/Vexis-${VEXIS_DESKTOP_VERSION}-win-x64.exe` as const;

export const DESKTOP_RELEASE_NOTES_URL =
  `https://github.com/Jacob-Rollin/vexis/releases/tag/v${VEXIS_DESKTOP_VERSION}` as const;

/** Neon pool default when the signed-in user has no custom avatar (pool size 37). */
export const DEFAULT_POOL_AVATAR = "/avatars/avatar-37.png";
