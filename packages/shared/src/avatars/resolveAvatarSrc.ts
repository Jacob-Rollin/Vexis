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
 * Normalize avatar references for web + Appwrite Storage.
 * - `http(s):` / `data:` → unchanged (Storage URLs get `?project=` if missing)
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

  if (/^(https?:|data:)/i.test(s)) {
    // Anonymous <img> loads need ?project= on Appwrite Storage URLs.
    if (s.includes("/storage/buckets/") && !/[?&]project=/i.test(s)) {
      const sep = s.includes("?") ? "&" : "?";
      return `${s}${sep}project=${APPWRITE_PROJECT_ID}`;
    }
    return s;
  }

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
    const abs = s.startsWith("/") ? s : `/${s.replace(/^\/+/, "")}`;
    if (abs.includes("/storage/buckets/") && !/[?&]project=/i.test(abs)) {
      const sep = abs.includes("?") ? "&" : "?";
      return `${abs}${sep}project=${APPWRITE_PROJECT_ID}`;
    }
    return abs;
  }

  return DEFAULT_AVATAR_SRC;
}
