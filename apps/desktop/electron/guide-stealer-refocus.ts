/**
 * Stealer-dismiss refocus target after a Guide edge.
 * In-game → overlay (preferred) or RetroArch HWND when overlay is still
 * prewarming — never leave FG null after closing Start (Explorer/desktop on
 * the second monitor steals the pad; Jacob 0.2.87 dogfood).
 * Shell → main window (never a stale hidden overlay — that flashes the
 * Windows taskbar and kills Chromium Gamepad on Guide Menu).
 */
export function resolveGuideStealerRefocusHwnd(opts: {
  emulating: boolean;
  overlayHwnd: string | null;
  shellHwnd: string | null;
  /** Fallback while overlay HWND is cold / prewarm race. */
  raHwnd?: string | null;
}): string | null {
  if (opts.emulating) return opts.overlayHwnd ?? opts.raHwnd ?? null;
  return opts.shellHwnd;
}
