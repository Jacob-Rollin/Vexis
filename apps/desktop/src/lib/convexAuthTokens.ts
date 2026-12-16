/**
 * Convex Auth SPA tokens in localStorage (`__convexAuthJWT_*` /
 * `__convexAuthRefreshToken_*`). Used to bridge shell → Guide overlay when
 * the two BrowserWindows do not share an origin (e.g. localhost vs 127.0.0.1
 * in dev) so overlay DMs are authenticated.
 */

export type ConvexAuthTokenBundle = {
  accessToken: string;
  refreshToken: string;
  refreshTokenExpiresAt: number;
  userId: string;
};

const JWT_PREFIX = "__convexAuthJWT_";
const REFRESH_PREFIX = "__convexAuthRefreshToken_";

/** Decode Convex access JWT `sub` (user id). */
export function userIdFromAccessToken(accessToken: string): string | null {
  try {
    const parts = accessToken.split(".");
    if (parts.length < 2 || !parts[1]) return null;
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const pad = b64.length % 4 === 0 ? "" : "=".repeat(4 - (b64.length % 4));
    const json = atob(b64 + pad);
    const payload = JSON.parse(json) as { sub?: unknown };
    return typeof payload.sub === "string" && payload.sub.trim()
      ? payload.sub.trim()
      : null;
  } catch {
    return null;
  }
}

/** Read the first Convex Auth SPA pair from localStorage (same origin). */
export function readConvexAuthBundleFromLocalStorage(
  storage: Storage = window.localStorage,
): ConvexAuthTokenBundle | null {
  let accessToken: string | null = null;
  let refreshToken: string | null = null;
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key) continue;
      if (key.startsWith(JWT_PREFIX)) {
        accessToken = storage.getItem(key);
      } else if (key.startsWith(REFRESH_PREFIX)) {
        refreshToken = storage.getItem(key);
      }
    }
  } catch {
    return null;
  }
  if (!accessToken?.trim() || !refreshToken?.trim()) return null;
  const userId = userIdFromAccessToken(accessToken);
  if (!userId) return null;
  return {
    accessToken,
    refreshToken,
    refreshTokenExpiresAt: 0,
    userId,
  };
}
