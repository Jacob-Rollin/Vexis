/**
 * Copy Convex Auth SPA tokens from the shell BrowserWindow into the Guide
 * overlay window. Needed when the windows do not share localStorage origin
 * (dev: localhost vs 127.0.0.1) so overlay Friends DMs stay signed-in.
 */

import type { BrowserWindow, WebContents } from "electron";

export type OverlayConvexAuthPayload = {
  accessToken: string;
  refreshToken: string;
  refreshTokenExpiresAt: number;
  userId: string;
};

const READ_TOKENS_JS = `(() => {
  try {
    let accessToken = null;
    let refreshToken = null;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (key.startsWith("__convexAuthJWT_")) {
        accessToken = localStorage.getItem(key);
      } else if (key.startsWith("__convexAuthRefreshToken_")) {
        refreshToken = localStorage.getItem(key);
      }
    }
    if (!accessToken || !refreshToken) return null;
    const parts = accessToken.split(".");
    if (parts.length < 2 || !parts[1]) return null;
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const pad = b64.length % 4 === 0 ? "" : "=".repeat(4 - (b64.length % 4));
    const payload = JSON.parse(atob(b64 + pad));
    const userId = typeof payload.sub === "string" ? payload.sub.trim() : "";
    if (!userId) return null;
    return {
      accessToken,
      refreshToken,
      refreshTokenExpiresAt: 0,
      userId,
    };
  } catch {
    return null;
  }
})()`;

/** Read Convex Auth tokens from a renderer (shell). */
export async function readConvexAuthFromWebContents(
  wc: WebContents,
): Promise<OverlayConvexAuthPayload | null> {
  if (wc.isDestroyed()) return null;
  try {
    const raw = (await wc.executeJavaScript(READ_TOKENS_JS, true)) as
      | OverlayConvexAuthPayload
      | null;
    if (
      !raw ||
      typeof raw.accessToken !== "string" ||
      typeof raw.refreshToken !== "string" ||
      typeof raw.userId !== "string" ||
      !raw.accessToken ||
      !raw.refreshToken ||
      !raw.userId
    ) {
      return null;
    }
    return {
      accessToken: raw.accessToken,
      refreshToken: raw.refreshToken,
      refreshTokenExpiresAt:
        typeof raw.refreshTokenExpiresAt === "number"
          ? raw.refreshTokenExpiresAt
          : 0,
      userId: raw.userId,
    };
  } catch {
    return null;
  }
}

/** Push shell Convex Auth into the Guide overlay renderer. */
export function sendConvexAuthToOverlay(
  overlay: BrowserWindow | null | undefined,
  tokens: OverlayConvexAuthPayload | null,
): boolean {
  if (!tokens || !overlay || overlay.isDestroyed()) return false;
  try {
    if (overlay.webContents.isDestroyed()) return false;
    overlay.webContents.send("overlay:convex-auth", tokens);
    return true;
  } catch {
    return false;
  }
}

/** Shell → overlay auth sync for Guide open / friends chat. */
export async function syncConvexAuthShellToOverlay(opts: {
  shell: BrowserWindow | null | undefined;
  overlay: BrowserWindow | null | undefined;
}): Promise<boolean> {
  const shell = opts.shell;
  if (!shell || shell.isDestroyed() || shell.webContents.isDestroyed()) {
    return false;
  }
  const tokens = await readConvexAuthFromWebContents(shell.webContents);
  return sendConvexAuthToOverlay(opts.overlay, tokens);
}
