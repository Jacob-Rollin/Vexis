/**
 * Keep in sync with `appwrite/constants.ts` — inlined so Node tests can import
 * this module without extensioned ESM resolution of the constants barrel.
 */
const APPWRITE_PROJECT_ID = "6b0cc6c7002339fafca8";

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

function clampPoolIndex(n: number): number {
  if (!Number.isFinite(n) || n < 1) return 1;
  if (n > AVATAR_POOL_SIZE) return AVATAR_POOL_SIZE;
  return Math.floor(n);
}

function poolSrc(n: number): string {
  return `/avatars/avatar-${String(clampPoolIndex(n)).padStart(2, "0")}.png`;
}

/**
 * Canonical static pool path to store on `profiles.avatar_url`.
 * Always use this when saving a neon-pool pick (never `assetUrl` / `file://`).
 */
export function canonicalPoolAvatarSrc(
  idOrIndex: string | number | null | undefined,
): string {
  if (idOrIndex == null || idOrIndex === "") return DEFAULT_AVATAR_SRC;
  const raw = String(idOrIndex).trim();
  const m = raw.match(/(\d{1,2})/);
  if (!m?.[1]) return DEFAULT_AVATAR_SRC;
  return poolSrc(Number(m[1]));
}

/**
 * Pool id from a legacy Storage upload filename (`vexis-avatar-06.png`).
 * Old desktop/web pool picks uploaded the PNG via `avatarFileFromPool`; custom
 * crop uploads are WebP with other names and must stay on Storage URLs.
 */
export function poolSrcFromLegacyUploadName(
  fileName: string | null | undefined,
): string | null {
  if (fileName == null) return null;
  const m = String(fileName)
    .trim()
    .match(/^vexis-avatar-(\d{1,2})\.png$/i);
  if (!m?.[1]) return null;
  return poolSrc(Number(m[1]));
}

/**
 * If `raw` clearly names a pool portrait (`avatar-22`, `./avatars/avatar-22.png`,
 * `file://…/avatar-22.png`), return the canonical public path.
 * Appwrite Storage URLs are never remapped here (need file metadata — see
 * `healLegacyPoolAvatarUpload` in auth).
 */
export function extractPoolAvatarSrc(
  raw: string | null | undefined,
): string | null {
  if (raw == null) return null;
  const s = String(raw).trim();
  if (!s) return null;
  if (/\/storage\/buckets\//i.test(s)) return null;
  const fromLegacyName = poolSrcFromLegacyUploadName(s);
  if (fromLegacyName) return fromLegacyName;
  const m = s.match(/avatar-?(\d{1,2})(?:\.png)?/i);
  if (!m?.[1]) {
    const digits = s.match(/^(\d{1,2})$/);
    if (digits?.[1]) return poolSrc(Number(digits[1]));
    return null;
  }
  return poolSrc(Number(m[1]));
}

function withAppwriteProject(url: string): string {
  if (!/[?&]project=/i.test(url)) {
    const sep = url.includes("?") ? "&" : "?";
    return `${url}${sep}project=${APPWRITE_PROJECT_ID}`;
  }
  return url;
}

/**
 * Normalize avatar references for web + Appwrite Storage + desktop Electron.
 * - Storage `http(s)` / path → ensure `?project=`
 * - pool ids / relative / `file://…avatar-NN` → `/avatars/avatar-NN.png`
 * - null / empty → {@link DEFAULT_AVATAR_SRC}
 *
 * Always returns a **canonical** path suitable for storing on `profiles.avatar_url`
 * (absolute `/avatars/…` for pool). For `<img src>` under packaged Electron
 * (`file://`), pass the result through {@link renderableAvatarSrc}.
 */
export function resolveAvatarSrc(raw: string | null | undefined): string {
  if (raw == null) return DEFAULT_AVATAR_SRC;
  let s = String(raw).trim();
  if (!s) return DEFAULT_AVATAR_SRC;

  if (s.startsWith("//")) {
    s = `https:${s}`;
  }

  // Custom Appwrite uploads — keep Storage URL, never collapse to pool.
  if (/\/storage\/buckets\//i.test(s)) {
    if (!/^(https?:|data:)/i.test(s) && !s.startsWith("/")) {
      s = `/${s.replace(/^\/+/, "")}`;
    }
    return withAppwriteProject(s);
  }

  // Neon pool — always the same public path on web, desktop, and friend lists.
  const pool = extractPoolAvatarSrc(s);
  if (pool) return pool;

  if (/^(https?:|data:)/i.test(s)) {
    return s;
  }

  // Absolute non-pool site paths
  s = s.replace(/^\.\//, "");
  if (s.startsWith("/")) return s;

  return DEFAULT_AVATAR_SRC;
}

/**
 * True when the renderer is packaged Electron (`file://…/dist/index.html`).
 * Absolute `/avatars/…` paths then hit the filesystem root and fail to load.
 */
export function isFileProtocolRenderer(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.location?.protocol === "string" &&
    window.location.protocol === "file:"
  );
}

/**
 * Canonical {@link resolveAvatarSrc} result made loadable in the current document.
 * Under `file://`, rewrites `/avatars/…` → `./avatars/…` (Vite `base: './'`).
 * Storage `https` URLs and data-URIs are unchanged.
 */
export function renderableAvatarSrc(raw: string | null | undefined): string {
  const resolved = resolveAvatarSrc(raw);
  if (isFileProtocolRenderer() && resolved.startsWith("/avatars/")) {
    return `.${resolved}`;
  }
  return resolved;
}
