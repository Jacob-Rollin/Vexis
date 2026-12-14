/**
 * Desktop release version — keep in sync with `apps/desktop/package.json`.
 * Used for eyebrow, download microcopy, and GitHub asset URLs.
 */
export const VEXIS_DESKTOP_VERSION = "0.2.108" as const; // pragma: allowlist secret

/**
 * Windows download CTA target (shared by hero, SiteChrome, /updates, bottom CTA).
 * Direct NSIS `.exe` — CTAs must start the install download, not open the releases page.
 */
export const DESKTOP_DOWNLOAD_URL =
  `https://github.com/Jacob-Rollin/Vexis/releases/download/v${VEXIS_DESKTOP_VERSION}/Vexis-${VEXIS_DESKTOP_VERSION}-win-x64.exe` as const;

/** Latest published release page (notes / changelog — not used by download CTAs). */
export const DESKTOP_RELEASE_NOTES_URL =
  "https://github.com/Jacob-Rollin/Vexis/releases/latest" as const;

/** Neon pool default when the signed-in user has no custom avatar (pool size 40). */
export const DEFAULT_POOL_AVATAR = "/avatars/avatar-01.png";
