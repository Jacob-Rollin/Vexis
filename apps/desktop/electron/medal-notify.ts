/**
 * In-game medal / RA unlock notifications.
 * RetroArch cheevos placards are hidden in seamless cfg — the shell shows
 * Guide-overlay MedalToast (when open). When Guide is closed mid-play:
 * click-through toast-only peek (no RA pause, no Guide chrome). OS
 * Notification is shell/non-emulating only — it steals FG under FS.
 */

import { Notification } from "electron";
import type { BrowserWindow } from "electron";

export type OverlayMedalToastPayload = {
  medalId: string;
  title: string;
  description?: string;
  vxValue: number;
  tier?: string;
  vxScore?: number;
  syncLevel?: number;
  /** Optional RA / library game name for tertiary toast line. */
  gameTitle?: string;
  iconName?: string;
};

export function forwardOverlayMedalToast(
  win: BrowserWindow | null | undefined,
  payload: OverlayMedalToastPayload,
): boolean {
  if (!win || win.isDestroyed()) return false;
  try {
    if (!win.webContents.isDestroyed()) {
      win.webContents.send("overlay:medal-toast", payload);
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}

export function showOsMedalNotification(
  payload: OverlayMedalToastPayload,
): boolean {
  if (!Notification.isSupported()) return false;
  try {
    const bodyParts = [
      typeof payload.vxValue === "number" ? `+${payload.vxValue} VX` : null,
      payload.title?.trim() || null,
      payload.gameTitle?.trim() || null,
    ].filter(Boolean);
    const note = new Notification({
      title: "MEDAL UNLOCKED",
      body: bodyParts.join(" · ") || "Medal unlocked",
      silent: false,
    });
    note.show();
    return true;
  } catch {
    return false;
  }
}
