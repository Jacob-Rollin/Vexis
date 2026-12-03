/**
 * Couch-mode cursor: hide the OS pointer while the gamepad is driving UI,
 * restore it on real mouse/pen movement so mouse users are never stuck.
 *
 * Desktop CSS: `html.pad-active, html.pad-active * { cursor: none !important; }`
 */

export const PAD_ACTIVE_CLASS = "pad-active";

let listenersInstalled = false;

function clearPadActive(): void {
  if (typeof document === "undefined") return;
  document.documentElement.classList.remove(PAD_ACTIVE_CLASS);
}

function onPointerMove(e: PointerEvent): void {
  if (e.pointerType === "mouse" || e.pointerType === "pen") {
    clearPadActive();
  }
}

function ensureListeners(): void {
  if (listenersInstalled || typeof window === "undefined") return;
  listenersInstalled = true;
  // pointermove covers mouse + pen; mousemove is a belt for older Chromium paths.
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("mousemove", clearPadActive, { passive: true });
}

/** Mark the shell as pad-driven (call from gamepad focus manager on input). */
export function markPadDrivingUi(): void {
  if (typeof document === "undefined") return;
  ensureListeners();
  document.documentElement.classList.add(PAD_ACTIVE_CLASS);
}

/** Test / teardown helper. */
export function resetPadCursorForTests(): void {
  clearPadActive();
  if (!listenersInstalled || typeof window === "undefined") return;
  window.removeEventListener("pointermove", onPointerMove);
  window.removeEventListener("mousemove", clearPadActive);
  listenersInstalled = false;
}
