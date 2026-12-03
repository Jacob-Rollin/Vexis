/**
 * Stealer-dismiss refocus target after a Guide edge.
 * In-game → overlay; shell → main window (never a stale hidden overlay —
 * that flashes the Windows taskbar and kills Chromium Gamepad on Guide Menu).
 */
export function resolveGuideStealerRefocusHwnd(opts: {
  emulating: boolean;
  overlayHwnd: string | null;
  shellHwnd: string | null;
}): string | null {
  if (opts.emulating) return opts.overlayHwnd;
  return opts.shellHwnd;
}
