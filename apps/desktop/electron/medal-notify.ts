/**
 * In-game medal / RA unlock notifications.
 * RetroArch cheevos placards are hidden in seamless cfg — the shell shows
 * Guide-overlay MedalToast (when open) + OS Notification (when Guide closed).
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
      payload.title?.trim() || "Medal unlocked",
      typeof payload.vxValue === "number" ? `+${payload.vxValue} VX` : null,
    ].filter(Boolean);
    const note = new Notification({
      title: "Recently Earned",
      body: bodyParts.join(" · "),
      silent: false,
    });
    note.show();
    return true;
  } catch {
    return false;
  }
}
