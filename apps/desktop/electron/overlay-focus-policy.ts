/**
 * Pure policy: when Guide overlay loses OS focus, should we reclaim FG or
 * honor an intentional second-monitor / other-app focus (Jacob 0.2.109)?
 *
 * Stealers (Game Bar / Steam / Win11 Start) and RetroArch still reclaim so
 * Guide stays usable on the game display. Cursor / browsers / chat yield.
 */

const STEALER_PROCESS_NAMES = new Set(
  [
    "gamebar",
    "xboxgamebar",
    "xboxgamingoverlay",
    "gamebarftserver",
    "xboxapp",
    "xboxpcapp",
    "xboxpcappft",
    "xboxappx",
    "startmenuexperiencehost",
    "searchhost",
    "shellexperiencehost",
    "steam",
    "steamwebhelper",
  ].map((s) => s.toLowerCase()),
);

const RETROARCH_PROCESS_PREFIXES = ["retroarch"] as const;

export function normalizeProcessName(name: string | null | undefined): string {
  return String(name ?? "")
    .trim()
    .replace(/\.exe$/i, "")
    .toLowerCase();
}

export function isGuideFocusStealerProcess(
  name: string | null | undefined,
): boolean {
  const n = normalizeProcessName(name);
  return Boolean(n) && STEALER_PROCESS_NAMES.has(n);
}

export function isRetroArchLikeProcess(
  name: string | null | undefined,
): boolean {
  const n = normalizeProcessName(name);
  if (!n) return false;
  return RETROARCH_PROCESS_PREFIXES.some(
    (p) => n === p || n.startsWith(`${p}_`) || n.startsWith(p),
  );
}

export type OverlayBlurFocusDecision = "reclaim" | "yield";

/**
 * Classify foreground after Guide overlay blur.
 *
 * - `reclaim` — Game Bar / Steam / Start / RA / same Electron PID / unknown
 * - `yield` — intentional other app (Cursor, browser, chat, explorer desktop)
 */
export function classifyOverlayBlurFocus(opts: {
  fgProcessName: string | null | undefined;
  fgPid: number | null | undefined;
  /** Electron PID that owns the overlay BrowserWindow. */
  overlayPid: number;
}): OverlayBlurFocusDecision {
  const fgPid =
    typeof opts.fgPid === "number" && Number.isFinite(opts.fgPid)
      ? Math.floor(opts.fgPid)
      : null;
  const name = normalizeProcessName(opts.fgProcessName);

  // Same process still owns FG (focus flap within Electron) — keep Guide.
  if (fgPid != null && fgPid > 0 && fgPid === opts.overlayPid) {
    return "reclaim";
  }

  if (isGuideFocusStealerProcess(name) || isRetroArchLikeProcess(name)) {
    return "reclaim";
  }

  // Known other app → honor intentional yield.
  if (name) return "yield";

  // Foreign PID with empty process name (probe flake) — still yield so typing
  // on a second-monitor app is not yanked back to Guide.
  if (fgPid != null && fgPid > 0 && fgPid !== opts.overlayPid) {
    return "yield";
  }

  // Unknown / empty FG probe — fail closed toward Guide usability.
  return "reclaim";
}

/** Whether stealer dismiss should SetForeground the overlay HWND. */
export function shouldRefocusOverlayAfterStealerDismiss(opts: {
  userYieldedFocus: boolean;
}): boolean {
  return !opts.userYieldedFocus;
}

/**
 * Already-visible Guide overlay: skip Electron `BrowserWindow.show()`.
 * Re-show / AOT flaps on a transparent always-on-top window briefly yield FG
 * to the desktop — dual-mon Win11 Start opens on the other display, and the
 * blade visually blinks during pad navigation / light ensure / blur reclaim
 * (Jacob dogfood 2026-12-16).
 */
export function shouldSkipElectronShowForOverlayReassert(opts: {
  alreadyVisible: boolean;
}): boolean {
  return Boolean(opts.alreadyVisible);
}

/**
 * Already-visible Guide: use quiet FG reclaim (no AOT / moveTop / BringWindowToTop).
 * 0.2.128 still leaked Start on Friends / OSK / Guide open because skip-show
 * alone left those Z-order flaps in forceForegroundWindow.
 *
 * First open (alreadyVisible=false) must NOT be quiet — 0.2.129 always-quiet
 * left the blade behind RetroArch until a click on the game monitor.
 */
export function shouldUseQuietOverlayForeground(opts: {
  alreadyVisible: boolean;
}): boolean {
  return Boolean(opts.alreadyVisible);
}

/**
 * Same-PID / already-focused blur flaps must not reclaim at all — React focus
 * moves (Friends row / compose / OSK) fire BrowserWindow blur briefly while FG
 * stays on the Guide process; thrashing Z-order opens Start on mon2
 * (0.2.128 dogfood).
 */
export function shouldSkipOverlayBlurReclaim(opts: {
  overlayIsFocused: boolean;
  decision: OverlayBlurFocusDecision;
  samePid: boolean;
}): boolean {
  if (opts.overlayIsFocused) return true;
  if (opts.samePid && opts.decision === "reclaim") return true;
  return false;
}
